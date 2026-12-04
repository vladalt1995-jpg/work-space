import Foundation
import CryptoKit
import UniformTypeIdentifiers
import AppKit

// Originals are encrypted in bounded blocks; neither JSON nor the WebKit heap holds a video.
final class FileStore {
    static let block=256*1024, maxBytes=512*1024*1024
    let vault:Vault
    let directory:URL
    let exports:URL
    struct Job {let url:URL;let handle:FileHandle;let name:String;let expected:Int;var count=0;var digest=SHA256()}
    private var jobs=[String:Job]()
    private let lock=NSRecursiveLock()
    static let images=Set(["jpg","jpeg","png","heic","heif","gif","webp","tif","tiff"])
    static let videos=Set(["mp4","mov","m4v","avi","mkv","webm"])
    static let docs=Set(["pdf","doc","docx","xls","xlsx","ppt","pptx","odt","ods","txt","rtf","csv"])
    init(vault:Vault,exportsDirectory:URL?=nil)throws {
        self.vault=vault;directory=vault.directory.appendingPathComponent("files",isDirectory:true)
        exports=exportsDirectory ?? FileManager.default.temporaryDirectory.appendingPathComponent("WorkSpaceExports",isDirectory:true)
        for url in [directory,exports]{try FileManager.default.createDirectory(at:url,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])}
        // Only stale exports are removed. No original or promised in-flight file is removed.
        for url in (try? FileManager.default.contentsOfDirectory(at:exports,includingPropertiesForKeys:[.contentModificationDateKey])) ?? [] {
            if let date=try? url.resourceValues(forKeys:[.contentModificationDateKey]).contentModificationDate,Date().timeIntervalSince(date)>86400 {try? FileManager.default.removeItem(at:url)}
        }
        for url in (try? FileManager.default.contentsOfDirectory(at:directory,includingPropertiesForKeys:nil)) ?? [] where url.pathExtension=="partial" {try? FileManager.default.removeItem(at:url)}
    }
    static func validHash(_ value:String)->Bool{value.range(of:"^[a-f0-9]{64}$",options:.regularExpression) != nil}
    static func digest(_ bytes:Data)->String{SHA256.hash(data:bytes).map{String(format:"%02x",$0)}.joined()}
    func location(_ hash:String)throws->URL {guard Self.validHash(hash) else {throw CloudFailure(message:"Некорректный идентификатор файла.")};return directory.appendingPathComponent(hash+".wpf")}
    func has(_ hash:String)->Bool{guard let url=try? location(hash) else{return false};return FileManager.default.fileExists(atPath:url.path)}
    func begin(name:String,bytes:Int,validateName:Bool=true)throws->String {
        lock.lock();defer{lock.unlock()}
        let ext=(name as NSString).pathExtension.lowercased()
        guard bytes>=0,bytes<=Self.maxBytes,(!validateName || bytes>0), !validateName || Self.images.union(Self.videos).union(Self.docs).contains(ext) else {throw CloudFailure(message:"Поддерживаются фото, документы и видео до 512 МБ. Папки и исполняемые файлы не принимаются.")}
        let free=(try? directory.resourceValues(forKeys:[.volumeAvailableCapacityKey]).volumeAvailableCapacity) ?? Int.max
        guard free>bytes+32*1024*1024 else{throw CloudFailure(message:"Недостаточно свободного места для оригинала файла.")}
        guard jobs.count<20 else {throw CloudFailure(message:"Дождитесь завершения импорта.")}
        let id=UUID().uuidString,url=directory.appendingPathComponent(id+".partial")
        FileManager.default.createFile(atPath:url.path,contents:Data("WPF1".utf8),attributes:[.posixPermissions:0o600])
        jobs[id]=Job(url:url,handle:try FileHandle(forWritingTo:url),name:name,expected:bytes)
        try jobs[id]!.handle.seekToEnd();return id
    }
    func append(_ id:String,bytes:Data)throws {
        lock.lock();defer{lock.unlock()}
        guard var job=jobs[id],!bytes.isEmpty,bytes.count<=Self.block,job.count+bytes.count<=job.expected else {throw CloudFailure(message:"Нарушена последовательность передачи файла.")}
        let sealed=try vault.seal(bytes);var size=UInt32(sealed.count).bigEndian
        try job.handle.write(contentsOf:withUnsafeBytes(of:&size){Data($0)});try job.handle.write(contentsOf:sealed)
        job.digest.update(data:bytes);job.count+=bytes.count;jobs[id]=job
    }
    func cancel(_ id:String){lock.lock();defer{lock.unlock()};if let job=jobs.removeValue(forKey:id){try? job.handle.close();try? FileManager.default.removeItem(at:job.url)}}
    func finish(_ id:String,expectedHash:String?=nil,validate:Bool=true)throws->[String:Any] {
        lock.lock();defer{lock.unlock()}
        guard let job=jobs.removeValue(forKey:id) else {throw CloudFailure(message:"Передача файла не найдена.")}
        defer {try? job.handle.close();try? FileManager.default.removeItem(at:job.url)}
        guard job.count==job.expected else {throw CloudFailure(message:"Файл получен не полностью.")}
        try job.handle.synchronize();try job.handle.close()
        let hash=job.digest.finalize().map{String(format:"%02x",$0)}.joined()
        guard expectedHash==nil || hash==expectedHash else {throw CloudFailure(message:"Контрольная сумма файла не совпала.")}
        let target=try location(hash)
        let existed=FileManager.default.fileExists(atPath:target.path)
        if !existed {try FileManager.default.moveItem(at:job.url,to:target)}else{_ = try FileManager.default.replaceItemAt(target,withItemAt:job.url)}
        do {
            var result:[String:Any]=["sha256":hash,"name":job.name,"bytes":job.count,"originalBytes":job.count]
            let ext=(job.name as NSString).pathExtension.lowercased()
            result["mime"]=UTType(filenameExtension:ext)?.preferredMIMEType ?? "application/octet-stream";result["originalMime"]=result["mime"]
            result["kind"]=Self.images.contains(ext) ? "image":Self.videos.contains(ext) ? "video":"document"
            if validate {
                let sample=try read(hash,offset:0,length:min(Self.block,job.count))
                if ext=="pdf" && sample.range(of:Data("%PDF-".utf8))==nil {throw CloudFailure(message:"Файл не является PDF.")}
                if Self.images.contains(ext) {
                    guard job.count<=MediaImporter.maxFileBytes else {throw CloudFailure(message:"Изображение должно быть до 20 МБ.")}
                    let preview=try MediaImporter.decode(try data(hash,limit:MediaImporter.maxFileBytes),name:job.name,maxPixels:640,quality:0.7)
                    for (key,value) in preview {result[key]=value}
                } else {
                    if ["docx","xlsx","pptx","odt","ods"].contains(ext) && !sample.starts(with:[0x50,0x4b]) {throw CloudFailure(message:"Повреждён документ Office.")}
                    if Self.videos.contains(ext) {
                        let valid=sample.count>=12 && (sample.subdata(in:4..<8)==Data("ftyp".utf8) || sample.subdata(in:4..<8)==Data("moov".utf8) || sample.subdata(in:4..<8)==Data("mdat".utf8) || sample.starts(with:Data("RIFF".utf8)) || sample.starts(with:[0x1a,0x45,0xdf,0xa3]))
                        guard valid else {throw CloudFailure(message:"Не удалось распознать видео.")}
                    }
                    let label=Self.videos.contains(ext) ? "VIDEO":"FILE"
                    let svg="<svg xmlns='http://www.w3.org/2000/svg' width='320' height='180'><rect width='320' height='180' rx='18' fill='#34445b'/><text x='160' y='100' text-anchor='middle' font-family='sans-serif' font-size='28' fill='white'>\(label)</text></svg>"
                    result["data"]="data:image/svg+xml;base64,"+Data(svg.utf8).base64EncodedString();result["w"]=320;result["h"]=180
                }
            }
            return result
        }catch {if !existed {try? FileManager.default.removeItem(at:target)};throw error}
    }
    func importURL(_ url:URL)throws->[String:Any] {
        let values=try url.resourceValues(forKeys:[.isRegularFileKey,.isSymbolicLinkKey,.fileSizeKey])
        guard values.isRegularFile==true,values.isSymbolicLink != true,let count=values.fileSize else {throw CloudFailure(message:"Перетащите обычный файл, а не папку или ссылку.")}
        let job=try begin(name:url.lastPathComponent,bytes:count)
        do {let handle=try FileHandle(forReadingFrom:url);defer{try? handle.close()};while try autoreleasepool(invoking: { () throws -> Bool in guard let bytes=try handle.read(upToCount:Self.block),!bytes.isEmpty else{return false};try append(job,bytes:bytes);return true }) {};return try finish(job)}catch{cancel(job);throw error}
    }
    func put(_ bytes:Data)throws->String {
        let hash=Self.digest(bytes);if has(hash){return hash}
        let job=try begin(name:"relay.payload",bytes:bytes.count,validateName:false)
        do {for offset in stride(from:0,to:bytes.count,by:Self.block){try append(job,bytes:bytes.subdata(in:offset..<min(bytes.count,offset+Self.block)))};_ = try finish(job,expectedHash:hash,validate:false);return hash}catch{cancel(job);throw error}
    }
    final class Reader {
        let handle:FileHandle,vault:Vault,hash:String
        var digest=SHA256(),ended=false
        init(url:URL,vault:Vault,hash:String)throws{self.vault=vault;self.hash=hash;handle=try FileHandle(forReadingFrom:url);guard try handle.read(upToCount:4)==Data("WPF1".utf8) else{throw CloudFailure(message:"Повреждён файл.")}}
        deinit{try? handle.close()}
        func next()throws->Data?{
            if ended{return nil};guard let header=try handle.read(upToCount:4),!header.isEmpty else{ended=true;guard digest.finalize().map({String(format:"%02x",$0)}).joined()==hash else{throw CloudFailure(message:"Контрольная сумма локального файла не совпала.")};return nil}
            guard header.count==4 else{throw CloudFailure(message:"Повреждён блок.")};let n=header.reduce(0){($0<<8)|Int($1)}
            guard n>0,n<=FileStore.block+1024,let sealed=try handle.read(upToCount:n),sealed.count==n else{throw CloudFailure(message:"Повреждён блок.")}
            let plain=try vault.unsealFileBlock(sealed);digest.update(data:plain);return plain
        }
    }
    func reader(_ hash:String)throws->Reader{try Reader(url:location(hash),vault:vault,hash:hash)}
    func each(_ hash:String,_ consume:(Data)throws->Void)throws {let stream=try reader(hash);while try autoreleasepool(invoking: { () throws -> Bool in guard let part=try stream.next() else{return false};try consume(part);return true }) {}}
    func size(_ hash:String)throws->Int{var count=0;try each(hash){count+=$0.count};return count}
    func data(_ hash:String,limit:Int)throws->Data {var bytes=Data();try each(hash){part in guard bytes.count+part.count<=limit else {throw CloudFailure(message:"Файл слишком велик для предпросмотра.")};bytes.append(part)};return bytes}
    func read(_ hash:String,offset:Int,length:Int)throws->Data {var position=0,result=Data();let stream=try reader(hash);while position<offset+length,let part=try stream.next(){let end=position+part.count;if end>offset{result.append(part.subdata(in:max(0,offset-position)..<min(part.count,offset+length-position)))};position=end};return result}
    func export(_ hash:String,name:String,to destination:URL?=nil)throws->URL {
        guard has(hash) else{throw CloudFailure(message:"Оригинал отсутствует на этом Mac. Откройте приложение на втором Mac и синхронизируйте файлы либо добавьте оригинал здесь.")}
        let folder=exports.appendingPathComponent(UUID().uuidString,isDirectory:true)
        if destination==nil{try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])}
        let url=destination ?? folder.appendingPathComponent(Self.safeName(name))
        guard !FileManager.default.fileExists(atPath:url.path) else {throw CloudFailure(message:"Файл с таким именем уже существует.")}
        FileManager.default.createFile(atPath:url.path,contents:nil,attributes:[.posixPermissions:0o600]);let handle=try FileHandle(forWritingTo:url)
        do {try each(hash){try handle.write(contentsOf:$0)};try handle.synchronize();try handle.close();return url}catch{try? handle.close();try? FileManager.default.removeItem(at:url);throw error}
    }
    static func safeName(_ name:String)->String {let parts=name.components(separatedBy:CharacterSet(charactersIn:"/\\:\0\r\n"));let clean=parts.joined(separator:"_").trimmingCharacters(in:.whitespacesAndNewlines);return String((clean.isEmpty ? "Файл":clean).prefix(180))}
}
