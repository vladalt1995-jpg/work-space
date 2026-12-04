import AppKit
import WebKit
final class Runner:NSObject,WKNavigationDelegate {
 let web=WKWebView(frame:NSRect(x:0,y:0,width:1000,height:700))
 func start(){web.navigationDelegate=self;web.loadHTMLString("<!doctype html><title>Telegram</title><body></body>",baseURL:nil)}
 func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!) {
  let root=URL(fileURLWithPath:CommandLine.arguments[1])
  let names=["Resources/messenger-metadata.js","Resources/telegram-unread.js","Resources/max-unread.js",CommandLine.arguments.count>2 ? CommandLine.arguments[2] : "Tests/telegram_unread.js"]
  do {
   let source=try names.map {try String(contentsOf:root.appendingPathComponent($0),encoding:.utf8)}.joined(separator:"\n")
   let observer=try String(contentsOf:root.appendingPathComponent("Resources/messenger-observer.js"),encoding:.utf8)
   web.callAsyncJavaScript(source,arguments:["observerSource":observer,"messengerFilesSource":try String(contentsOf:root.appendingPathComponent("Resources/messenger-files.js"),encoding:.utf8)],in:nil,in:.page) { result in
    switch result {case .success(let value):print(value);exit(0);case .failure(let error):fputs("FAIL: \(error)\n",stderr);exit(1)}
   }
  } catch {fputs("FAIL: \(error)\n",stderr);exit(1)}
 }
}
@main struct Tests {
 static func main(){let app=NSApplication.shared;app.setActivationPolicy(.prohibited);let runner=Runner();runner.start();DispatchQueue.main.asyncAfter(deadline:.now()+20){fputs("FAIL: Telegram tests timed out\n",stderr);exit(1)};app.run();withExtendedLifetime(runner){}}
}
