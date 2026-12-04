import Foundation
import CryptoKit
import Security

struct UpdateFailure:LocalizedError {let message:String;var errorDescription:String?{message}}
struct ReleaseInfo:Codable {
    let version:String
    let build:Int
    let minOS:String
    let schema:Int
    let bundleID:String
    let url:String
    let sha256:String
    let bytes:Int
    let notes:String
}
struct SignedRelease:Codable {let payload:String;let signature:String}
enum UpdateInstallPrep {
    /// A fullscreen window does not finish AppKit sheets, so the cloud lock can stay set and install never starts.
    static func deferUntilWindowed(isFullscreen: Bool) -> Bool { isFullscreen }
}
enum UpdateRules {
    static let bundleID="local.workplatform.mac.v1"
    static let certificate="02A732CBC8B367F28B9D92AB8C0B2C915ACCD2B1"
    static let feed="https://work-space-c0455.web.app/updates/stable.json"
    static let hosts:Set<String>=["work-space-c0455.web.app","work-space-c0455.firebaseapp.com"]
    static func allowed(_ url:URL)->Bool {url.scheme=="https"&&hosts.contains(url.host ?? "")&&url.user==nil&&url.password==nil&&(url.port==nil||url.port==443)}
    static func version(_ text:String)throws->[Int] {
        guard text.range(of:"^[0-9]{1,5}\\.[0-9]{1,5}\\.[0-9]{1,5}$",options:.regularExpression) != nil else {throw UpdateFailure(message:"Некорректный номер версии.")}
        return text.split(separator:".").map{Int($0)!}
    }
    static func newer(_ a:String,than b:String)throws->Bool {try version(b).lexicographicallyPrecedes(version(a))}
    static func manifest(_ bytes:Data,publicKey:Data)throws->ReleaseInfo {
        guard bytes.count<=64*1024 else {throw UpdateFailure(message:"Сведения об обновлении слишком велики.")}
        let signed=try JSONDecoder().decode(SignedRelease.self,from:bytes)
        guard let payload=Data(base64Encoded:signed.payload),let signature=Data(base64Encoded:signed.signature),
              try Curve25519.Signing.PublicKey(rawRepresentation:publicKey).isValidSignature(signature,for:payload) else {throw UpdateFailure(message:"Подпись сведений об обновлении не подтверждена.")}
        let info=try JSONDecoder().decode(ReleaseInfo.self,from:payload)
        _ = try version(info.version)
        guard info.build>0,info.schema==1,info.bundleID==bundleID,info.bytes>0,info.bytes<=80*1024*1024,
              info.notes.count<=8000,info.sha256.range(of:"^[a-f0-9]{64}$",options:.regularExpression) != nil,
              let url=URL(string:info.url),allowed(url),url.pathExtension=="zip" else {throw UpdateFailure(message:"Обновление не подходит для Work Space.")}
        let system=ProcessInfo.processInfo.operatingSystemVersion
        let minimum=info.minOS.split(separator:".").compactMap{Int($0)}
        guard (2...3).contains(minimum.count),minimum.allSatisfy({$0>=0}),info.minOS.range(of:"^[0-9]{1,3}\\.[0-9]{1,3}(\\.[0-9]{1,3})?$",options:.regularExpression) != nil else {throw UpdateFailure(message:"Некорректная версия macOS в обновлении.")}
        guard [system.majorVersion,system.minorVersion,system.patchVersion].lexicographicallyPrecedes(minimum+[Int](repeating:0,count:3-minimum.count))==false else {throw UpdateFailure(message:"Обновление требует более новой macOS.")}
        return info
    }
    static func validateArchive(_ data:Data)throws {
        guard data.count>=22,data.count<=80*1024*1024 else {throw UpdateFailure(message:"Некорректный ZIP обновления.")}
        func u16(_ i:Int)->Int {Int(data[i])|Int(data[i+1])<<8}
        func u32(_ i:Int)->Int {u16(i)|u16(i+2)<<16}
        var end:Int?
        for i in stride(from:data.count-22,through:max(0,data.count-65557),by:-1) {if u32(i)==0x06054b50 && i+22+u16(i+20)==data.count {end=i;break}}
        guard let e=end,u16(e+4)==0,u16(e+6)==0,u16(e+8)==u16(e+10),u16(e+10)>0,u16(e+10)<=3000 else {throw UpdateFailure(message:"Формат ZIP не поддерживается.")}
        let size=u32(e+12),start=u32(e+16)
        guard start>=0,start+size==e else {throw UpdateFailure(message:"Повреждён каталог ZIP.")}
        var offset=start,total=0,paths=Set<String>()
        for _ in 0..<u16(e+10) {
            guard offset+46<=e,u32(offset)==0x02014b50 else {throw UpdateFailure(message:"Повреждён ZIP.")}
            let nameLength=u16(offset+28),extra=u16(offset+30),comment=u16(offset+32),next=offset+46+nameLength+extra+comment
            guard next<=e,let name=String(data:data.subdata(in:offset+46..<offset+46+nameLength),encoding:.utf8),!name.isEmpty,!name.hasPrefix("/"),!name.contains("\\"),!name.contains("\0"),!name.contains(":"),name.split(separator:"/").allSatisfy({$0 != "." && $0 != ".."}),!paths.contains(name),[0,8].contains(u16(offset+10)),u16(offset+8)&1==0 else {throw UpdateFailure(message:"Небезопасный путь или формат в ZIP.")}
            let mode=(u32(offset+38)>>16)&0xf000
            guard [0,0x8000,0x4000].contains(mode) else {throw UpdateFailure(message:"Ссылки и специальные файлы в обновлении запрещены.")}
            total+=u32(offset+24);guard total<=250*1024*1024 else {throw UpdateFailure(message:"Распакованное обновление слишком велико.")}
            paths.insert(name);offset=next
        }
        guard offset==e else {throw UpdateFailure(message:"Каталог ZIP не совпадает с содержимым.")}
    }
    static func verifyApp(_ url:URL,expected:ReleaseInfo?=nil)throws->(String,Int) {
        let fm=FileManager.default
        guard url.isFileURL,url.pathExtension=="app",url.standardizedFileURL.path==url.resolvingSymlinksInPath().standardizedFileURL.path,
              let bytes=try? Data(contentsOf:url.appendingPathComponent("Contents/Info.plist")),let info=try PropertyListSerialization.propertyList(from:bytes,format:nil) as? [String:Any],
              info["CFBundleIdentifier"] as? String==bundleID,let version=info["CFBundleShortVersionString"] as? String,let buildString=info["CFBundleVersion"] as? String,let build=Int(buildString),
              let executable=info["CFBundleExecutable"] as? String,!executable.contains("/"),executable=="WorkPlatform",fm.isExecutableFile(atPath:url.appendingPathComponent("Contents/MacOS/"+executable).path) else {throw UpdateFailure(message:"Пакет не является подходящим Work Space.")}
        _ = try self.version(version)
        let system=ProcessInfo.processInfo.operatingSystemVersion
        let minimum=(info["LSMinimumSystemVersion"] as? String ?? "14.0").split(separator:".").compactMap{Int($0)}
        guard (2...3).contains(minimum.count),![system.majorVersion,system.minorVersion,system.patchVersion].lexicographicallyPrecedes(minimum+[Int](repeating:0,count:3-minimum.count)) else {throw UpdateFailure(message:"Пакет требует более новой macOS.")}

        var code:SecStaticCode?,requirement:SecRequirement?
        let rule="identifier \""+bundleID+"\" and anchor H\""+certificate+"\""
        guard SecStaticCodeCreateWithPath(url as CFURL,[],&code)==errSecSuccess,
              SecRequirementCreateWithString(rule as CFString,[],&requirement)==errSecSuccess,let code=code,let requirement=requirement,
              SecStaticCodeCheckValidity(code,SecCSFlags(rawValue:kSecCSCheckAllArchitectures|kSecCSCheckNestedCode|kSecCSStrictValidate),requirement)==errSecSuccess else {throw UpdateFailure(message:"Подпись приложения повреждена или принадлежит другому издателю.")}
        // Only this arm64 product is supported. Validate the actual Mach-O CPU, not just metadata.
        let header=try Data(contentsOf:url.appendingPathComponent("Contents/MacOS/"+executable),options:.mappedIfSafe)
        guard header.count>=8,Array(header.prefix(4))==[0xcf,0xfa,0xed,0xfe],Array(header[4..<8])==[0x0c,0,0,1] else {throw UpdateFailure(message:"Обновление должно быть для Apple Silicon (arm64).")}
        if let expected=expected {guard expected.version==version,expected.build==build else {throw UpdateFailure(message:"Версия пакета не совпадает с подписанными сведениями.")}}
        return (version,build)
    }
}
