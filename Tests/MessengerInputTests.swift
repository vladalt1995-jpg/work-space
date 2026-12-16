import AppKit
import WebKit
final class InputRunner:NSObject,WKNavigationDelegate {
 var web:WKWebView!,window:NSWindow!
 var service=0
 let hosts=["web.telegram.org","web.max.ru","web.whatsapp.com"]
 let source:String
 init(source:String){self.source=source}
 func start(){
  let host=hosts[service],config=WKWebViewConfiguration();config.websiteDataStore = .nonPersistent()
  config.userContentController.addUserScript(WKUserScript(source:source,injectionTime:.atDocumentStart,forMainFrameOnly:true,in:.defaultClient))
  web=WKWebView(frame:NSRect(x:0,y:0,width:800,height:600),configuration:config);web.navigationDelegate=self
  if window==nil{window=NSWindow(contentRect:NSRect(x:0,y:0,width:800,height:600),styleMask:[.titled],backing:.buffered,defer:false)}
  window.contentView=web
  let attributes = service == 0 ? "id='editable-message-text-modal' class='ProseMirror'" : "id='editor' class='input-message-input'"
  web.loadHTMLString("<footer><div \(attributes) role='textbox' data-lexical-editor='true' contenteditable='true' style='white-space:pre-wrap'>ab</div></footer><script>window.editor=document.querySelector('[contenteditable]');window.sends=0;window.trusted=false;document.addEventListener('keydown',e=>{if(e.metaKey&&e.key==='Enter')sends++});document.addEventListener('input',e=>window.trusted=e.isTrusted)</script>",baseURL:URL(string:"https://"+host+"/"))
 }
 func key(_ text:String,flags:NSEvent.ModifierFlags=[],code:UInt16){
  let event=NSEvent.keyEvent(with:.keyDown,location:.zero,modifierFlags:flags,timestamp:ProcessInfo.processInfo.systemUptime,windowNumber:window.windowNumber,context:nil,characters:text,charactersIgnoringModifiers:text,isARepeat:false,keyCode:code)!
  web.keyDown(with:event)
 }
 func fail(_ text:String){fputs("FAIL: \(text)\n",stderr);exit(1)}
 func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!){
  window.makeFirstResponder(web)
  web.evaluateJavaScript("editor.focus();let range=document.createRange();range.setStart(editor.firstChild,1);range.collapse(true);getSelection().removeAllRanges();getSelection().addRange(range)"){_,error in
   if let error=error{self.fail(error.localizedDescription);return}
   self.key("\r",flags:.command,code:36)
   DispatchQueue.main.asyncAfter(deadline:.now()+0.3){
    self.web.evaluateJavaScript("JSON.stringify({text:editor.innerText,sends,trusted})"){value,error in
     guard error==nil,let json=value as? String,let data=json.data(using:.utf8),let row=try? JSONSerialization.jsonObject(with:data) as? [String:Any],row["text"] as? String=="a\nb",row["sends"] as? Int==0,row["trusted"] as? Bool==true else{self.fail("\(self.hosts[self.service]): \(value ?? "no result") \(String(describing:error))");return}
     self.key("Z",code:6)
     DispatchQueue.main.asyncAfter(deadline:.now()+0.2){self.web.evaluateJavaScript("editor.innerText"){value,error in
      guard value as? String=="a\nZb" else{self.fail("Caret not preserved: \(value ?? "nil")");return}
      self.service+=1
      if self.service<self.hosts.count{self.start()}else{print("PASS: actual trusted Command+Enter in Telegram/MAX/WhatsApp fixture editors, no page send handler, exactly one newline and continued typing at caret");exit(0)}
     }}
    }
   }
  }
 }
}
@main struct Tests {static func main()throws{let app=NSApplication.shared;app.setActivationPolicy(.prohibited);let runner=InputRunner(source:try String(contentsOfFile:CommandLine.arguments[1],encoding:.utf8));runner.start();DispatchQueue.main.asyncAfter(deadline:.now()+25){runner.fail("Keyboard timeout")};app.run();withExtendedLifetime(runner){}}}
