import Foundation
import AppKit
import CryptoKit
import ImageIO

final class DocumentStore {
    private let configURL: URL
    private var roots: [String: Data] = [:]
    private var folders: [String: [String: String]] = [:]
    private var active: String?
    private let fm=FileManager.default
    static let kinds=Set(["bank","patent","green","red","migration","signature","snils","inn","translation","passport","insurance","amina","receipt","residence"])
    static let extensions=Set(["pdf","jpg","jpeg","png","heic","heif","tif","tiff","webp","gif"])
    init(directory:URL) throws {
        configURL=directory.appendingPathComponent("document-storage.plist")
        if fm.fileExists(atPath:configURL.path) {
            let object=try PropertyListSerialization.propertyList(from:Data(contentsOf:configURL),format:nil) as? [String:Any]
            guard object?["version"] as? Int == 1,let values=object?["roots"] as? [String:Data] else { throw PlatformError.invalidData("повреждены настройки папок документов") }
            roots=values;active=object?["active"] as? String;folders=object?["folders"] as? [String:[String:String]] ?? [:]
        }
    }
    private func persist() throws {
        var object:[String:Any]=["version":1,"roots":roots,"folders":folders]
        if let active=active { object["active"]=active }
        let data=try PropertyListSerialization.data(fromPropertyList:object,format:.binary,options:0)
        try data.write(to:configURL,options:.atomic)
        try fm.setAttributes([.posixPermissions:0o600],ofItemAtPath:configURL.path)
    }
    @discardableResult func select(_ url:URL) throws -> [String:Any] {
        let resolved=url.resolvingSymlinksInPath().standardizedFileURL
        guard (try resolved.resourceValues(forKeys:[.isDirectoryKey])).isDirectory == true else {throw PlatformError.invalidData("выберите папку")}
        let bookmark=try resolved.bookmarkData(options:[],includingResourceValuesForKeys:nil,relativeTo:nil)
        // Reuse the same root identity when the user selects a previously configured folder.
        let id=roots.keys.first { (try? root($0).path)==resolved.path } ?? UUID().uuidString
        let oldRoots=roots,oldActive=active
        roots[id]=bookmark;active=id
        do {try persist()} catch {roots=oldRoots;active=oldActive;throw error}
        return try status()
    }
    private func root(_ id:String) throws -> URL {
        guard let data=roots[id] else {throw PlatformError.invalidData("папка документов не настроена на этом Mac")}
        var stale=false
        let url=try URL(resolvingBookmarkData:data,options:[.withoutUI,.withoutMounting],relativeTo:nil,bookmarkDataIsStale:&stale).resolvingSymlinksInPath().standardizedFileURL
        guard (try url.resourceValues(forKeys:[.isDirectoryKey])).isDirectory == true else {throw PlatformError.invalidData("папка недоступна; подключите диск или выберите папку в настройках")}
        return url
    }
    func status() throws -> [String:Any] {
        guard let id=active else {return ["configured":false]}
        do {return ["configured":true,"rootId":id,"path":try root(id).path]}
        catch {return ["configured":true,"rootId":id,"unavailable":true,"message":error.localizedDescription]}
    }
    static func component(_ value:String) -> String {
        let allowed=CharacterSet.alphanumerics.union(CharacterSet(charactersIn:" -_."))
        let filtered=String(value.unicodeScalars.map{allowed.contains($0) ? Character(String($0)) : "_"})
        let clean=filtered.split(whereSeparator:{$0.isWhitespace}).joined(separator:" ").trimmingCharacters(in:CharacterSet(charactersIn:" ."))
        var result=clean.isEmpty ? "Без имени" : clean
        while result.utf8.count>100 {result.removeLast()}
        return result
    }
    private func validID(_ id:String) -> Bool { !id.isEmpty && id.utf8.count<=128 && id.range(of:"^[A-Za-z0-9_.:-]+$",options:.regularExpression) != nil && id != "." && id != ".." }
    private func safe(_ relative:String,in base:URL) throws -> URL {
        let parts=relative.split(separator:"/",omittingEmptySubsequences:false)
        guard !relative.isEmpty,!relative.hasPrefix("/"),parts.allSatisfy({!$0.isEmpty && $0 != "." && $0 != ".." && !$0.contains("\\")}) else {throw PlatformError.invalidData("некорректный путь документа")}
        let file=base.appendingPathComponent(relative).standardizedFileURL
        let actual=file.resolvingSymlinksInPath().standardizedFileURL
        guard actual.path.hasPrefix(base.path+"/"),actual.path==file.path else {throw PlatformError.invalidData("ссылки за пределы папки документов запрещены")}
        return actual
    }
    private func candidateFolder(rootId:String,id:String,name:String,create:Bool) throws -> URL {
        guard validID(id) else {throw PlatformError.invalidData("некорректный кандидат")}
        let base=try root(rootId)
        let folder=folders[rootId]?[id] ?? (Self.component(name)+" — "+id)
        let url=try safe(folder,in:base)
        if create {
            try fm.createDirectory(at:url,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
            if folders[rootId]?[id] == nil {
                let old=folders
                folders[rootId,default:[:]][id]=folder
                do {try persist()} catch {folders=old;throw error}
            }
        }
        return url
    }
    static func hash(_ url:URL) throws -> String {
        let handle=try FileHandle(forReadingFrom:url);defer{try? handle.close()}
        var digest=SHA256()
        while let data=try handle.read(upToCount:1024*1024),!data.isEmpty {digest.update(data:data)}
        return digest.finalize().map{String(format:"%02x",$0)}.joined()
    }
    private func validateSource(_ url:URL) throws -> Int {
        let values=try url.resourceValues(forKeys:[.isRegularFileKey,.isSymbolicLinkKey,.fileSizeKey])
        guard values.isRegularFile==true,values.isSymbolicLink != true,Self.extensions.contains(url.pathExtension.lowercased()),let size=values.fileSize,size>0,size<=50*1024*1024 else {throw PlatformError.invalidData("допустимы PDF и изображения до 50 МБ каждый")}
        if url.pathExtension.lowercased()=="pdf" {
            let handle=try FileHandle(forReadingFrom:url);defer{try? handle.close()}
            let head=try handle.read(upToCount:1024) ?? Data()
            guard head.range(of:Data("%PDF-".utf8)) != nil else {throw PlatformError.invalidData("файл не является PDF")}
        } else {
            guard let source=CGImageSourceCreateWithURL(url as CFURL,nil),CGImageSourceGetCount(source)>0 else {throw PlatformError.invalidData("файл не является изображением")}
        }
        return size
    }
    func importFiles(_ urls:[URL],candidate:String,name:String,kind:String) throws -> [[String:Any]] {
        guard let rootId=active else {throw PlatformError.invalidData("сначала выберите папку документов в настройках")}
        guard Self.kinds.contains(kind),!urls.isEmpty,urls.count<=20 else {throw PlatformError.invalidData("выберите от 1 до 20 файлов")}
        if kind=="bank" && !urls.allSatisfy({$0.pathExtension.lowercased()=="pdf"}) {throw PlatformError.invalidData("банковские реквизиты нужно приложить в PDF из приложения банка")}
        let sizes=try urls.map(validateSource)
        guard sizes.reduce(0,+)<=100*1024*1024 else {throw PlatformError.invalidData("за один раз можно добавить не больше 100 МБ")}
        let base=try root(rootId),candidateDir=try candidateFolder(rootId:rootId,id:candidate,name:name,create:true)
        let itemDir=try safe(candidateDir.lastPathComponent+"/"+kind,in:base)
        try fm.createDirectory(at:itemDir,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
        var created=[URL](),records=[[String:Any]]()
        do {
            for (i,url) in urls.enumerated() {
                let id=UUID().uuidString
                let filename=id+"_"+Self.component(url.deletingPathExtension().lastPathComponent)+"."+url.pathExtension.lowercased()
                let destination=try safe(candidateDir.lastPathComponent+"/"+kind+"/"+filename,in:base)
                try fm.copyItem(at:url,to:destination);created.append(destination)
                try fm.setAttributes([.posixPermissions:0o600],ofItemAtPath:destination.path)
                guard try destination.resourceValues(forKeys:[.fileSizeKey]).fileSize == sizes[i] else {throw PlatformError.invalidData("размер файла изменился во время копирования")}
                let expected=try Self.hash(url),actual=try Self.hash(destination)
                guard expected==actual else {throw PlatformError.invalidData("файл изменился во время копирования")}
                records.append(["id":id,"rootId":rootId,"relativePath":candidateDir.lastPathComponent+"/"+kind+"/"+filename,"name":url.lastPathComponent,"bytes":sizes[i],"sha256":actual,"addedAt":ISO8601DateFormatter().string(from:Date())])
            }
            return records
        } catch {for file in created {try? fm.removeItem(at:file)};throw error}
    }
    func fileURL(_ record:[String:Any]) throws -> URL {
        guard let id=record["rootId"] as? String,let path=record["relativePath"] as? String else {throw PlatformError.invalidData("неполная ссылка документа")}
        let file=try safe(path,in:root(id))
        guard (try file.resourceValues(forKeys:[.isRegularFileKey])).isRegularFile==true else {throw PlatformError.invalidData("файл не найден")}
        return file
    }
    func inspect(_ records:[[String:Any]]) -> [[String:Any]] {
        records.map{record in
            let id=record["id"] as? String ?? ""
            do {
                let url=try fileURL(record)
                let same=try Self.hash(url)==record["sha256"] as? String
                return ["id":id,"state":same ? "ok" : "changed"]
            } catch {return ["id":id,"state":"unavailable","message":error.localizedDescription]}
        }
    }
    func folder(candidate:String,name:String) throws -> URL {
        guard let id=active else {throw PlatformError.invalidData("выберите папку документов в настройках")}
        return try candidateFolder(rootId:id,id:candidate,name:name,create:true)
    }
}
