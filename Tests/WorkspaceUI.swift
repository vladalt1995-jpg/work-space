import AppKit
import WebKit
import CryptoKit
final class WorkspaceRunner:NSObject,WKScriptMessageHandlerWithReply,WKNavigationDelegate,WKUIDelegate {
 let web:WKWebView
 let root:URL
 let fixtureRoot=FileManager.default.temporaryDirectory.appendingPathComponent("work-space-ui-files-"+UUID().uuidString)
 lazy var fixtureVault:Vault = try! Vault(directory:fixtureRoot,testKey:SymmetricKey(size:.bits256))
 lazy var fixtureFiles:FileStore = try! FileStore(vault:fixtureVault,exportsDirectory:fixtureRoot.appendingPathComponent("exports"))
 var lastFileAction:[String:Any]=[:]
 deinit{try? FileManager.default.removeItem(at:fixtureRoot)}
 init(root:URL){self.root=root;let config=WKWebViewConfiguration();config.websiteDataStore = .nonPersistent();web=WKWebView(frame:NSRect(x:0,y:0,width:1280,height:900),configuration:config);super.init();config.userContentController.addScriptMessageHandler(self,contentWorld:.page,name:"platform");web.navigationDelegate=self;web.uiDelegate=self}
 func webView(_ webView:WKWebView,runJavaScriptAlertPanelWithMessage message:String,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping()->Void){print("TEST ALERT",message);fflush(stdout);completionHandler()}
 func webView(_ webView:WKWebView,didFailProvisionalNavigation navigation:WKNavigation!,withError error:Error){fputs("LOAD FAIL: \(error)\n",stderr);exit(1)}
 func start(){let url=root.appendingPathComponent("Resources/workspace.html");web.loadFileURL(url,allowingReadAccessTo:url.deletingLastPathComponent())}
 func userContentController(_ c:WKUserContentController,didReceive message:WKScriptMessage,replyHandler:@escaping(Any?,String?)->Void){
  guard let body=message.body as? [String:Any],let action=body["action"] as? String else {replyHandler(nil,"bad request");return}
  do {
   switch action {
   case "load":
    let fixture:[String:Any]=["cands":[["id":"c-test","name":"Тест","date":"2026-10-31","status":"В процессе","inn":"123456789012","snils":"123-456-789 00"]],"staff":[["id":"s-test","name":"Тест штат","start":"2026-10-31","inn":"123456789012","snils":"123-456-789 00"]],"fot":[],"sheets":[],"media":[],"scripts":[["id":"script-test","title":"Тест","text":"Текст","photos":[]]],"cfg":[:],"unknown":["must":"remain"]]
    let bytes=try JSONSerialization.data(withJSONObject:fixture);replyHandler(["text":String(decoding:bytes,as:UTF8.self)],nil)
   case "fileBegin":replyHandler(["job":try fixtureFiles.begin(name:body["name"] as! String,bytes:body["bytes"] as! Int)],nil)
   case "fileAppend":try fixtureFiles.append(body["job"] as! String,bytes:Data(base64Encoded:body["base64"] as! String)!);replyHandler(["ok":true],nil)
   case "fileFinish":replyHandler(try fixtureFiles.finish(body["job"] as! String),nil)
   case "fileAvailability":replyHandler(["available":(body["hashes"] as? [String] ?? []).filter{fixtureFiles.has($0)}],nil)
   case "fileCancel":fixtureFiles.cancel(body["job"] as! String);replyHandler(["ok":true],nil)
   case "fileDrag", "fileClipboard", "fileOpen", "fileDownload":lastFileAction=body;replyHandler(["ok":true,"copied":true,"records":body["records"] ?? []],nil)
   case "fileTestLastAction":replyHandler(lastFileAction,nil)
   case "mediaDecode":guard let text=body["base64"] as? String,let bytes=Data(base64Encoded:text) else {replyHandler(nil,"bad image");return};replyHandler(try MediaImporter.decode(bytes,name:"test.png"),nil)
   case "save":guard let text=body["text"] as? String else {replyHandler(nil,"no data");return};_ = try DataCheck.validate(Data(text.utf8));replyHandler(["saved":true],nil)
   case "cloudStatus":replyHandler(["configured":false,"signedIn":false],nil)
   case "cloudState":replyHandler([:],nil)
   case "updateStatus":replyHandler(["current":"1.3.6","busy":false,"message":"Проверка","ready":false],nil)
   case "fileLegacy":
    guard let raw=body["data"] as? String,let encoded=raw.split(separator:",",maxSplits:1).last,let bytes=Data(base64Encoded:String(encoded)) else{throw NSError(domain:"fixture",code:1)}
    replyHandler(["sha256":try fixtureFiles.put(bytes),"name":body["name"] as? String ?? "Фото.png","bytes":bytes.count],nil)
   case "messengerSettings":replyHandler(["permission":"Не запрошены","enabled":true,"audio":["sounds":[["id":"silent","label":"Без звука"]],"sound":"silent","volume":70]],nil)
   case "documentsStatus":replyHandler(["configured":false],nil)
   default:replyHandler(["ok":true],nil)
   }
  }catch {replyHandler(nil,error.localizedDescription)}
 }
 func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!){
  do {let script=try String(contentsOf:root.appendingPathComponent("Tests/workspace_ui.js"),encoding:.utf8)
   let reference=try String(contentsOf:root.deletingLastPathComponent().appendingPathComponent("sources/work-platform-v1.7.html"),encoding:.utf8)
   let referenceCSS=reference.components(separatedBy:"<style>")[1].components(separatedBy:"</style>")[0]
   web.callAsyncJavaScript(script,arguments:["referenceMotionCSS":referenceCSS],in:nil,in:.page){result in switch result {case .success(let value):print(value);exit(0);case .failure(let error):fputs("FAIL: \(error)\n",stderr);exit(1)}}
  }catch {fputs("FAIL: \(error)\n",stderr);exit(1)}
 }
}
@main struct WorkspaceUITests {
 static func main(){let app=NSApplication.shared;app.setActivationPolicy(.prohibited);let runner=WorkspaceRunner(root:URL(fileURLWithPath:CommandLine.arguments[1]));runner.start();DispatchQueue.main.asyncAfter(deadline:.now()+45){fputs("FAIL: headless workspace timed out\n",stderr);exit(1)};app.run();withExtendedLifetime(runner){}}
}
