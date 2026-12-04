import Foundation
import CryptoKit

final class UpdateTransfer:NSObject,URLSessionDownloadDelegate {
    let destination:URL,expected:Int
    let progress:(Int)->Void
    var continuation:CheckedContinuation<URL,Error>?
    var problem:Error?
    var activeSession:URLSession?
    init(destination:URL,expected:Int,progress:@escaping(Int)->Void){self.destination=destination;self.expected=expected;self.progress=progress}
    func start(_ url:URL)async throws->URL {
        try await withCheckedThrowingContinuation { continuation in
            self.continuation=continuation
            let config=URLSessionConfiguration.ephemeral;config.urlCache=nil;config.httpCookieStorage=nil;config.timeoutIntervalForRequest=30;config.timeoutIntervalForResource=300
            let session=URLSession(configuration:config,delegate:self,delegateQueue:.main);activeSession=session
            session.downloadTask(with:url).resume()
        }
    }
    func cancel(){activeSession?.invalidateAndCancel()}
    func urlSession(_ session:URLSession,task:URLSessionTask,willPerformHTTPRedirection response:HTTPURLResponse,newRequest request:URLRequest,completionHandler:@escaping(URLRequest?)->Void){completionHandler(nil)}
    func urlSession(_ session:URLSession,downloadTask:URLSessionDownloadTask,didWriteData bytesWritten:Int64,totalBytesWritten:Int64,totalBytesExpectedToWrite:Int64){
        if totalBytesWritten>expected||totalBytesExpectedToWrite>expected {problem=UpdateFailure(message:"Размер загрузки превысил подписанный размер.");downloadTask.cancel();return}
        progress(Int(min(100,totalBytesWritten*100/Int64(max(1,expected)))))
    }
    func urlSession(_ session:URLSession,downloadTask:URLSessionDownloadTask,didFinishDownloadingTo location:URL){
        do {
            guard (downloadTask.response as? HTTPURLResponse)?.statusCode==200 else {throw UpdateFailure(message:"Сервер не отдал пакет обновления.")}
            let size=(try location.resourceValues(forKeys:[.fileSizeKey])).fileSize
            guard size==expected else {throw UpdateFailure(message:"Размер пакета не совпадает с подписанными сведениями.")}
            try FileManager.default.moveItem(at:location,to:destination)
        }catch {problem=error}
    }
    func urlSession(_ session:URLSession,task:URLSessionTask,didCompleteWithError error:Error?){
        defer{continuation=nil;activeSession=nil;session.finishTasksAndInvalidate()}
        if let error=problem ?? error {try? FileManager.default.removeItem(at:destination);continuation?.resume(throwing:error)}
        else {continuation?.resume(returning:destination)}
    }
}
final class UpdateManager {
    let root:URL
    private(set) var release:ReleaseInfo?
    private(set) var staged:URL?
    private(set) var stagedVersion:String?
    private(set) var stagedBuild:Int?
    private(set) var message="Проверьте наличие новой версии."
    private(set) var busy=false
    private(set) var percent=0
    private var transfer:UpdateTransfer?
    init(directory:URL){
        root=directory.appendingPathComponent("Updates",isDirectory:true)
        if let bytes=try? Data(contentsOf:root.appendingPathComponent("last-install-result.json")),let report=(try? JSONSerialization.jsonObject(with:bytes)) as? [String:Any],report["ok"] as? Bool==false,let text=report["message"] as? String {message="Предыдущая установка не завершена: "+String(text.prefix(1000))}
    }
    var state:[String:Any]{
        var value:[String:Any]=["current":Bundle.main.object(forInfoDictionaryKey:"CFBundleShortVersionString") as? String ?? "1.3.6","busy":busy,"message":message,"percent":percent,"ready":staged != nil,"feed":UpdateRules.feed]
        if let release=release {value["available"]=release.version;value["notes"]=release.notes}
        if let version=stagedVersion {value["stagedVersion"]=version}
        return value
    }
    func check()async throws->[String:Any] {
        guard !busy else {throw UpdateFailure(message:"Дождитесь завершения операции обновления.")}
        busy=true;defer{busy=false};message="Проверяем обновления…"
        do {
            guard let keyURL=Bundle.main.url(forResource:"update-public-key",withExtension:"txt"),let key=Data(base64Encoded:try String(contentsOf:keyURL).trimmingCharacters(in:.whitespacesAndNewlines)) else {throw UpdateFailure(message:"Не найден ключ проверки обновлений.")}
            let config=URLSessionConfiguration.ephemeral;config.urlCache=nil;config.timeoutIntervalForRequest=20
            let session=URLSession(configuration:config,delegate:NoCloudRedirects(),delegateQueue:nil);defer{session.invalidateAndCancel()}
            var request=URLRequest(url:URL(string:UpdateRules.feed)!);request.setValue("no-cache",forHTTPHeaderField:"Cache-Control")
            let (bytes,response)=try await session.data(for:request)
            guard (response as? HTTPURLResponse)?.statusCode==200 else {throw UpdateFailure(message:"Канал обновлений ещё не опубликован или временно недоступен. Можно установить подписанный ZIP из файла.")}
            let next=try UpdateRules.manifest(bytes,publicKey:key)
            let current=Bundle.main.object(forInfoDictionaryKey:"CFBundleShortVersionString") as? String ?? "1.3.6",build=Int(Bundle.main.object(forInfoDictionaryKey:"CFBundleVersion") as? String ?? "136") ?? 136
            if try UpdateRules.newer(next.version,than:current),next.build>build {release=next;message="Доступна версия "+next.version}
            else {release=nil;message="Установлена актуальная версия "+current}
            return state
        }catch {message=error.localizedDescription;throw error}
    }
    func download()async throws->[String:Any] {
        guard !busy,let release=release,let url=URL(string:release.url),UpdateRules.allowed(url) else {throw UpdateFailure(message:"Сначала проверьте наличие обновлений.")}
        busy=true;percent=0;message="Загрузка обновления…";defer{busy=false;transfer=nil}
        do {
            try FileManager.default.createDirectory(at:root,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
            let folder=root.appendingPathComponent(UUID().uuidString);try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:true)
            let destination=folder.appendingPathComponent("release.zip"),transfer=UpdateTransfer(destination:destination,expected:release.bytes){[weak self] in self?.percent=$0}
            self.transfer=transfer
            let archive=try await transfer.start(url)
            let bytes=try Data(contentsOf:archive,options:.mappedIfSafe)
            guard SHA256.hash(data:bytes).map({String(format:"%02x",$0)}).joined()==release.sha256 else {throw UpdateFailure(message:"Контрольная сумма пакета не совпала. Установка заблокирована.")}
            try prepare(archive:archive,expected:release);return state
        }catch {message=(error as NSError).code==NSURLErrorCancelled ? "Загрузка отменена.":error.localizedDescription;throw error}
    }
    func cancel(){transfer?.cancel()}
    func importArchive(_ archive:URL)throws->[String:Any] {
        guard !busy else {throw UpdateFailure(message:"Дождитесь завершения загрузки.")}
        busy=true;defer{busy=false}
        do {try prepare(archive:archive);return state}catch{message=error.localizedDescription;throw error}
    }
    private func prepare(archive:URL,expected:ReleaseInfo?=nil)throws {
        let size=(try archive.resourceValues(forKeys:[.fileSizeKey])).fileSize ?? Int.max
        guard size<=80*1024*1024 else {throw UpdateFailure(message:"Пакет обновления должен быть размером до 80 МБ.")}
        let bytes=try Data(contentsOf:archive,options:.mappedIfSafe);try UpdateRules.validateArchive(bytes)
        try FileManager.default.createDirectory(at:root,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
        let directory=root.appendingPathComponent("unpack-"+UUID().uuidString);try FileManager.default.createDirectory(at:directory,withIntermediateDirectories:true)
        do {
            let process=Process();process.executableURL=URL(fileURLWithPath:"/usr/bin/ditto");process.arguments=["-x","-k",archive.path,directory.path];process.standardOutput=FileHandle.nullDevice;process.standardError=FileHandle.nullDevice
            try process.run();process.waitUntilExit();guard process.terminationStatus==0 else {throw UpdateFailure(message:"Не удалось распаковать обновление.")}
            guard let iterator=FileManager.default.enumerator(at:directory,includingPropertiesForKeys:[.isDirectoryKey],options:[.skipsHiddenFiles]) else {throw UpdateFailure(message:"Пакет пуст.")}
            var applications=[URL]()
            while let item=iterator.nextObject() as? URL {if item.pathExtension=="app" {applications.append(item);iterator.skipDescendants()}}
            guard applications.count==1,let candidate=applications.first else {throw UpdateFailure(message:"В пакете должно быть одно приложение Work Space.")}
            let (version,build)=try UpdateRules.verifyApp(candidate,expected:expected)
            let current=Bundle.main.object(forInfoDictionaryKey:"CFBundleShortVersionString") as? String ?? "1.3.6",currentBuild=Int(Bundle.main.object(forInfoDictionaryKey:"CFBundleVersion") as? String ?? "136") ?? 136
            guard try UpdateRules.newer(version,than:current),build>currentBuild else {throw UpdateFailure(message:"Этот пакет не новее установленного приложения.")}
            staged=candidate;stagedVersion=version;stagedBuild=build;message="Версия "+version+" проверена и готова к установке.";percent=100
        }catch {try? FileManager.default.removeItem(at:directory);throw error}
    }
    func installerProcess(target:URL,pid:Int32)throws->Process {
        guard !busy,let staged=staged,let build=stagedBuild else {throw UpdateFailure(message:"Сначала загрузите и проверьте обновление.")}
        _ = try UpdateRules.verifyApp(staged)
        guard FileManager.default.isWritableFile(atPath:target.path),FileManager.default.isWritableFile(atPath:target.deletingLastPathComponent().path) else {throw UpdateFailure(message:"Нет прав на замену приложения. Переместите Work Space в папку «Программы» вашего пользователя и повторите.")}
        let helper=Bundle.main.bundleURL.appendingPathComponent("Contents/Helpers/WorkSpaceUpdater"),copy=root.appendingPathComponent("installer-"+UUID().uuidString)
        try FileManager.default.copyItem(at:helper,to:copy);try FileManager.default.setAttributes([.posixPermissions:0o700],ofItemAtPath:copy.path)
        let process=Process();process.executableURL=copy;process.arguments=[String(pid),target.path,staged.path,root.appendingPathComponent("last-install-result.json").path,String(build)]
        let log=root.appendingPathComponent("last-install.log");FileManager.default.createFile(atPath:log.path,contents:nil,attributes:[.posixPermissions:0o600]);let output=try FileHandle(forWritingTo:log);process.standardError=output;process.standardOutput=output
        return process
    }
}
