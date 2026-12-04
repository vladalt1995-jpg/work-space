import Foundation
import AppKit
import Darwin

// Runs outside the app being replaced. Never touches Application Support, Keychain or WebKit data.
@main struct Installer {
 static func main(){
  do {
   let args=CommandLine.arguments
   guard args.count==6||(args.count==7 && args[6]=="--no-launch"),let pid=Int32(args[1]),pid>1 else {throw UpdateFailure(message:"Неверные параметры установки.")}
   let target=URL(fileURLWithPath:args[2]).standardizedFileURL,candidate=URL(fileURLWithPath:args[3]).standardizedFileURL,report=URL(fileURLWithPath:args[4]),expectedBuild=Int(args[5])
   let fm=FileManager.default
   guard target.pathExtension=="app",candidate.pathExtension=="app",target != candidate,
         target.path==target.resolvingSymlinksInPath().path,candidate.path==candidate.resolvingSymlinksInPath().path else {throw UpdateFailure(message:"Небезопасный путь установки.")}
   let (oldVersion,oldBuild)=try UpdateRules.verifyApp(target),(newVersion,newBuild)=try UpdateRules.verifyApp(candidate)
   guard let expectedBuild=expectedBuild,newBuild==expectedBuild,newBuild>oldBuild,try UpdateRules.newer(newVersion,than:oldVersion) else {throw UpdateFailure(message:"Версия обновления устарела.")}
   let parent=target.deletingLastPathComponent()
   guard fm.isWritableFile(atPath:parent.path),fm.isWritableFile(atPath:target.path) else {throw UpdateFailure(message:"Нет прав на замену приложения. Переместите его в папку «Программы» вашего пользователя.")}
   var waits=0
   while kill(pid,0)==0 {usleep(100000);waits+=1;if waits>=600 {throw UpdateFailure(message:"Приложение не завершило работу; установка отменена.")}}
   let temporary=parent.appendingPathComponent(".WorkSpace-install-"+UUID().uuidString+".app"),backup=parent.appendingPathComponent(".WorkSpace-previous-"+UUID().uuidString+".app")
   do {
    try fm.copyItem(at:candidate,to:temporary);_ = try UpdateRules.verifyApp(temporary)
    try fm.moveItem(at:target,to:backup)
    do {try fm.moveItem(at:temporary,to:target)}catch {try fm.moveItem(at:backup,to:target);throw error}
   }catch {try? fm.removeItem(at:temporary);throw error}
   let result:[String:Any]=["ok":true,"build":newBuild,"backup":backup.path,"installedAt":ISO8601DateFormatter().string(from:Date())]
   try JSONSerialization.data(withJSONObject:result).write(to:report,options:.atomic)
   if args.count==6 {
    let semaphore=DispatchSemaphore(value:0)
    NSWorkspace.shared.openApplication(at:target,configuration:NSWorkspace.OpenConfiguration()){_,_ in semaphore.signal()}
    let deadline=Date().addingTimeInterval(10)
    while semaphore.wait(timeout:.now()) != .success && Date()<deadline {RunLoop.current.run(until:Date().addingTimeInterval(0.1))}
   }
  }catch {
   if CommandLine.arguments.count>4 {let url=URL(fileURLWithPath:CommandLine.arguments[4]);let result:[String:Any]=["ok":false,"message":error.localizedDescription,"at":ISO8601DateFormatter().string(from:Date())];if let data=try? JSONSerialization.data(withJSONObject:result){try? data.write(to:url,options:.atomic)}}
   fputs("Установка не выполнена: \(error.localizedDescription)\n",stderr);exit(1)}
 }
}
