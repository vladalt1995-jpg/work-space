import AppKit
import WebKit
import UniformTypeIdentifiers
import Foundation
final class Runner:NSObject,WKNavigationDelegate {
 var service=0
 let hosts=["web.telegram.org","web.max.ru","web.whatsapp.com"]
 var host:String{hosts[service]}
 var web:WKWebView!
 var promise:MessengerFilePromise?
 let root=FileManager.default.temporaryDirectory.appendingPathComponent("messenger-export-test-"+UUID().uuidString)
 func checkTelegramNavigation() {
  typealias Policy = TelegramWebPolicy
  func route(_ text:String, _ target:Policy.Target, main:Bool=true, trusted:Bool=true,
             link:Bool=false, download:Bool=false) -> Policy.Action {
   Policy.action(for:URL(string:text)!,target:target,mainSource:main,trustedSource:trusted,link:link,download:download)
  }
  let web="https://web.telegram.org/a/#123", mini="https://mini.example/app"
  precondition(route(web,.main,trusted:false) == .allow)
  precondition(route("https://web.telegram.org/k/",.popup) == .allow)
  precondition(route(web,.main,main:false,trusted:false) == .cancel)
  precondition(route(mini,.frame) == .allow)
  precondition(route(mini,.frame,main:false,trusted:false,link:true) == .allow)
  precondition(route("about:blank",.frame) == .allow)
  precondition(route("http://mini.example/",.frame) == .cancel)
  precondition(route("https://t.me/example",.main,link:true) == .external)
  precondition(route(mini,.popup) == .external)
  precondition(route(mini,.popup,main:false,trusted:false) == .cancel)
  precondition(route(mini,.popup,main:false,trusted:false,link:true) == .external)
  precondition(route(mini,.main,main:false,trusted:false,link:true) == .cancel)
  precondition(route(mini,.main,main:false,trusted:false) == .cancel)
  precondition(route(mini,.frame,download:true) == .cancel)
  precondition(route("blob:https://web.telegram.org/file",.popup) == .download)
  precondition(route("https://cdn.telegram.org/file",.main,download:true) == .download)
  precondition(route(mini,.main,main:false,trusted:false,download:true) == .cancel)
  for bad in ["blob:https://web.telegram.org:8443/id","blob:https://mini.example/id",
              "https://user@web.telegram.org/a/","file:///tmp/x","tg://resolve?domain=example","javascript:void(0)"] {
   precondition(route(bad,.main,link:true) == .cancel)
   precondition(route(bad,.popup,download:true) == .cancel)
  }
  precondition(!Policy.trusted(URL(string:"https://web.telegram.org:8443/a/")))
  precondition(Policy.trustedOrigin(scheme:"https",host:"web.telegram.org",port:0))
  precondition(!Policy.trustedOrigin(scheme:"https",host:"web.telegram.org",port:8443))
  precondition(!Policy.trustedOrigin(scheme:"https",host:"mini.example",port:443))
 }
 func start()throws{
  if service == 0 { checkTelegramNavigation() }
  for (index,host) in PortalCapabilities.hosts {
   precondition(PortalCapabilities.mediaAllowed(service:index,page:URL(string:"https://"+host),originProtocol:"https",originHost:host,frameProtocol:"https",frameHost:host))
   precondition(!PortalCapabilities.mediaAllowed(service:index,page:URL(string:"https://evil.test"),originProtocol:"https",originHost:host,frameProtocol:"https",frameHost:host))
   precondition(!PortalCapabilities.mediaAllowed(service:index,page:URL(string:"https://"+host),originProtocol:"https",originHost:host,frameProtocol:"https",frameHost:"evil.test"))
   precondition(MessengerFileDescriptor.allowed(URL(string:"blob:https://"+host+"/123")!,host:host))
   precondition(!MessengerFileDescriptor.allowed(URL(string:"blob:https://evil.test/123")!,host:host))
   precondition(!MessengerFileDescriptor.allowed(URL(string:"https://"+host+".evil.test/file")!,host:host))
   precondition(!MessengerFileDescriptor.allowed(URL(string:"file:///etc/passwd")!,host:host))
  }
  precondition(MessengerFileDescriptor.safeName("../../secret.pdf")=="secret.pdf")
  precondition(PortalCapabilities.opensOutsideMessenger(pageHost:"web.telegram.org", url:URL(string:"https://example.com/a")!))
  precondition(!PortalCapabilities.opensOutsideMessenger(pageHost:"web.telegram.org", url:URL(string:"https://web.telegram.org/a/#1")!))
  precondition(PortalCapabilities.opensOutsideMessenger(pageHost:"web.max.ru", url:URL(string:"http://example.com")!))
  precondition(!PortalCapabilities.opensOutsideMessenger(pageHost:"web.whatsapp.com", url:URL(string:"https://web.whatsapp.com/send?phone=1")!))
  precondition(!PortalCapabilities.opensOutsideMessenger(pageHost:"web.telegram.org", url:URL(string:"file:///tmp/x")!))
  precondition(MessengerSplit.panes(enabled:true)==[1,2])
  precondition(MessengerSplit.panes(enabled:false).isEmpty)
  precondition(!MessengerSplit.panes(enabled:true).contains(3))
  precondition(MessengerSplit.clearsOnTab(0)&&MessengerSplit.clearsOnTab(3))
  precondition(!MessengerSplit.clearsOnTab(1) && !MessengerSplit.clearsOnTab(2))
  precondition(MessengerSplit.minimumPane>=380 && MessengerSplit.minimumPane<=420)
  precondition(TabShortcut.titles==["Work Space","Telegram","MAX","WhatsApp"])
  precondition((0...3).map{TabShortcut.keyEquivalent(tab:$0)}==["1","2","3","4"])
  precondition(TabShortcut.keyEquivalent(tab:4).isEmpty && TabShortcut.keyEquivalent(tab:-1).isEmpty)
  precondition(TabShortcut.hint(tab:0)=="⌘1" && TabShortcut.hint(tab:3)=="⌘4" && TabShortcut.hint(tab:9).isEmpty)
  precondition(MessengerSplit.panes(enabled:true).allSatisfy{!TabShortcut.keyEquivalent(tab:$0).isEmpty})
  precondition(ShellChoice.clean(nil).isEmpty && ShellChoice.clean(["design":"neon","scheme":7]).isEmpty)
  precondition(ShellChoice.clean(["design":"stripe","scheme":"dark","extra":"x"])==["design":"stripe","scheme":"dark"])
  precondition(ShellChoice.merged(stored:["design":"stripe"],request:["action":"designSave","scheme":"dark"])==["design":"stripe","scheme":"dark"])
  precondition(ShellChoice.merged(stored:["design":"stripe","scheme":"dark"],request:["design":"classic"])==["design":"classic","scheme":"dark"])
  precondition(ShellChoice.merged(stored:nil,request:["design":"neon"])==nil && ShellChoice.merged(stored:nil,request:["scheme":true])==nil)
  precondition(ShellChoice.chromePalette(nil)==nil && ShellChoice.chromePalette(["design":"classic","scheme":"dark"])==nil)
  precondition(ShellChoice.chromePalette(["design":"stripe"])=="stripe-light" && ShellChoice.chromePalette(["design":"stripe","scheme":"dark"])=="stripe-dark")
  precondition(ShellChoice.chromePalettes.contains("stripe-light") && ShellChoice.chromePalettes.contains("stripe-dark") && ShellChoice.chromePalettes.contains("graphite") && !ShellChoice.chromePalettes.contains("neon"))
  precondition(ShellChoice.startScript(nil)==nil && ShellChoice.startScript(["design":"');alert(1);('"])==nil)
  precondition(ShellChoice.startScript(["design":"stripe","scheme":"dark"])=="try{if(!localStorage.getItem('workspace.designSystem'))localStorage.setItem('workspace.designSystem','stripe');if(!localStorage.getItem('workspace.colorScheme'))localStorage.setItem('workspace.colorScheme','dark');}catch(e){}")
  if case .pair(let left)=MessengerSplit.layout(width:1280,fraction:MessengerSplit.defaultFraction) {
    precondition(left>=MessengerSplit.minimumPane)
    precondition(1280-left-MessengerSplit.divider>=MessengerSplit.minimumPane)
    precondition(left>1280/2)
  } else { preconditionFailure("a laptop window should keep both messengers") }
  if case .single=MessengerSplit.layout(width:700,fraction:MessengerSplit.defaultFraction) {} else { preconditionFailure("a narrow window should keep one messenger") }
  if case .pair(let left)=MessengerSplit.layout(width:900,fraction:0.1) {
    precondition(left>=MessengerSplit.minimumPane)
    precondition(900-left>=MessengerSplit.minimumPane)
  } else { preconditionFailure("900px still fits both minimum panes") }
  let identity=URL(fileURLWithPath:#filePath).deletingLastPathComponent().deletingLastPathComponent()
  let shell=try String(contentsOf:identity.appendingPathComponent("Sources/main.swift"),encoding:.utf8)
  let context=try String(contentsOf:identity.appendingPathComponent("Sources/PortalIdentity.swift"),encoding:.utf8)
  let chats=try String(contentsOf:identity.appendingPathComponent("Resources/chats.js"),encoding:.utf8)
  precondition(!shell.contains("contextColumn") && !shell.contains("contextLabel") && !shell.contains("portalContext") && !shell.contains("MessengerContext"))
  precondition(!context.contains("MessengerContext") && !context.contains("func column") && !context.contains("func line"))
  precondition(!chats.contains("stage:ctx.stage") && !chats.contains("project:ctx.project") && !chats.contains("task:ctx.task"))
  for name in ["Telegram","MAX","WhatsApp"] { precondition(chats.contains(name)) }
  let maxFile=URL(string:"https://fd.oneme.ru/getfile?id=1")!
  precondition(MessengerDownloadPolicy.shouldDownload(portal:true,pageHost:"web.max.ru",shouldPerformDownload:true,url:maxFile))
  precondition(MessengerDownloadPolicy.shouldDownload(portal:true,pageHost:"web.max.ru",shouldPerformDownload:false,url:URL(string:"blob:https://web.max.ru/abc")!))
  precondition(!MessengerDownloadPolicy.shouldDownload(portal:true,pageHost:"web.max.ru",shouldPerformDownload:false,url:URL(string:"blob:https://evil.test/abc")!))
  precondition(!MessengerDownloadPolicy.shouldDownload(portal:true,pageHost:"web.max.ru",shouldPerformDownload:false,url:URL(string:"https://web.max.ru/")!))
  precondition(MessengerDownloadPolicy.shouldDownload(portal:true,pageHost:nil,shouldPerformDownload:false,url:URL(string:"blob:https://web.max.ru/abc")!))
  precondition(!MessengerDownloadPolicy.shouldDownload(portal:true,pageHost:"evil.test",shouldPerformDownload:false,url:URL(string:"blob:https://evil.test/abc")!))
  precondition(!MessengerDownloadPolicy.shouldDownload(portal:true,pageHost:"evil.test",shouldPerformDownload:false,url:URL(string:"blob:https://web.max.ru/abc")!))
  precondition(!MessengerDownloadPolicy.shouldDownload(portal:false,pageHost:nil,shouldPerformDownload:false,url:URL(string:"blob:https://web.max.ru/abc")!))
  precondition(MessengerDownloadPolicy.allowRedirect(maxFile))
  precondition(MessengerDownloadPolicy.allowRedirect(URL(string:"https://i.oneme.ru/file.bin")!))
  precondition(!MessengerDownloadPolicy.allowRedirect(URL(string:"http://fd.oneme.ru/file")!))
  precondition(MessengerDownloadPolicy.saveResponse(portal:true,mimeType:"application/pdf",disposition:nil,canShow:true))
  precondition(MessengerDownloadPolicy.saveResponse(portal:true,mimeType:"application/pdf; charset=binary",disposition:"inline",canShow:true))
  precondition(!MessengerDownloadPolicy.saveResponse(portal:true,mimeType:"text/html",disposition:nil,canShow:true))
  precondition(!MessengerDownloadPolicy.saveResponse(portal:false,mimeType:"application/pdf",disposition:nil,canShow:true))
  precondition(MessengerDownloadPolicy.saveResponse(portal:true,mimeType:"application/octet-stream",disposition:nil,canShow:false))
  precondition(MessengerDownloadPolicy.filename(suggested:"WhatsApp Scan 12",mimeType:"application/pdf")=="WhatsApp Scan 12.pdf")
  precondition(MessengerDownloadPolicy.filename(suggested:"WhatsApp Scan 12.pdf",mimeType:"application/pdf")=="WhatsApp Scan 12.pdf")
  precondition(!MessengerDownloadPolicy.allowRedirect(URL(string:"https://user:pass@fd.oneme.ru/file")!))
  precondition(!MessengerDownloadPolicy.allowRedirect(URL(string:"file:///tmp/x")!))
  try FileManager.default.createDirectory(at:root,withIntermediateDirectories:true)
  let destinations = MessengerDownloadDestinations(), first = NSObject(), second = NSObject(), third = NSObject()
  let firstURL = destinations.reserve(first, name: "../../photo.jpg", directory: root)
  precondition(firstURL.lastPathComponent == "photo.jpg" && firstURL.deletingLastPathComponent().path == root.path)
  precondition(destinations.reserve(second, name: "photo.jpg", directory: root).lastPathComponent == "photo (1).jpg")
  try Data("existing".utf8).write(to: firstURL)
  destinations.release(first)
  precondition(destinations.reserve(third, name: "photo.jpg", directory: root).lastPathComponent == "photo (2).jpg")
  let unchanged = try String(contentsOf: firstURL, encoding: .utf8); precondition(unchanged == "existing")
  let config=WKWebViewConfiguration();config.websiteDataStore = .nonPersistent();config.preferences.inactiveSchedulingPolicy = .none
  web=WKWebView(frame:NSRect(x:0,y:0,width:1000,height:800),configuration:config);web.navigationDelegate=self
  web.loadHTMLString("<script>window.ticks=0;setInterval(()=>ticks++,100);window.fileURL=URL.createObjectURL(new Blob(['%PDF-1.4\\nSynthetic original'],{type:'application/pdf'}))</script>",baseURL:URL(string:"https://"+host+"/"))
 }
 func fail(_ error:Error){fputs("FAIL: \(error)\n",stderr);try? FileManager.default.removeItem(at:root);exit(1)}
 func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!){
  web.evaluateJavaScript("fileURL"){raw,error in
   guard error==nil,let url=raw as? String,let file=MessengerFileDescriptor(["url":url,"name":"Synthetic.pdf"],host:self.host) else{self.fail(error ?? NSError(domain:"fixture-url",code:1));return}
   let promise=MessengerFilePromise(file:file,web:self.web,host:self.host);self.promise=promise
   let provider=NSFilePromiseProvider(fileType:UTType.pdf.identifier,delegate:promise),destination=self.root.appendingPathComponent(file.name)
   promise.filePromiseProvider(provider,writePromiseTo:destination){error in
    if let error=error{self.fail(error);return}
    do{let actual=try String(contentsOf:destination,encoding:.utf8);precondition(actual=="%PDF-1.4\nSynthetic original")}catch{self.fail(error);return}
    let collision=MessengerFilePromise(file:file,web:self.web,host:self.host)
    collision.filePromiseProvider(provider,writePromiseTo:destination){error in precondition(error != nil)}
    DispatchQueue.main.asyncAfter(deadline:.now()+2){
     self.web.evaluateJavaScript("ticks"){value,error in
      precondition(error==nil && (value as? Int ?? 0)>2,"Detached background execution stopped")
      try? FileManager.default.removeItem(at:self.root)
      self.service+=1
      if self.service<self.hosts.count{do{try self.start()}catch{self.fail(error)};return}
      print("PASS: three-service media origin boundaries; blob/CDN/path policy; actual WKDownload file-promise original bytes and collision rejection; detached WebKit background timers")
      exit(0)
     }
    }
   }
  }
 }
}
@main struct Tests {static func main(){let app=NSApplication.shared;app.setActivationPolicy(.prohibited);let runner=Runner();do{try runner.start()}catch{runner.fail(error)};DispatchQueue.main.asyncAfter(deadline:.now()+25){runner.fail(NSError(domain:"timeout",code:1))};app.run();withExtendedLifetime(runner){}}}
