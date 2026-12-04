import AppKit
import WebKit
import UniformTypeIdentifiers

final class MessengerFileReceiver:NSObject,WKScriptMessageHandler {
 weak var owner:AppDelegate?
 init(_ owner:AppDelegate){self.owner=owner}
 func userContentController(_ c:WKUserContentController,didReceive message:WKScriptMessage){owner?.receiveMessengerFile(message)}
}

extension AppDelegate {
 func installMessengerFiles(_ config:WKWebViewConfiguration,index:Int){
  config.userContentController.add(MessengerFileReceiver(self),contentWorld:.defaultClient,name:"messengerFiles")
  if let url=Bundle.main.url(forResource:"messenger-files",withExtension:"js"),let source=try? String(contentsOf:url,encoding:.utf8){config.userContentController.addUserScript(WKUserScript(source:source,injectionTime:.atDocumentStart,forMainFrameOnly:true,in:.defaultClient))}
 }
 func receiveMessengerFile(_ message:WKScriptMessage){
  guard message.frameInfo.isMainFrame,let web=message.webView,current===web,let index=portals.first(where:{$0.value===web})?.key,let host=PortalCapabilities.hosts[index],web.url?.host==host,message.frameInfo.securityOrigin.protocol=="https",message.frameInfo.securityOrigin.host==host,let body=message.body as? [String:Any],let kind=body["kind"] as? String else{return}
  if kind=="unsupported"{showMessengerFileError("Для переноса оригинала откройте фото полностью или используйте «Скачать» в мессенджере. Скачанный файл можно перенести из выбранной папки Finder.");return}
  guard kind=="drag",let rows=body["items"] as? [[String:String]],!rows.isEmpty,rows.count<=20,let event=dragEvent,NSEvent.pressedMouseButtons & 1 == 1,ProcessInfo.processInfo.systemUptime-event.timestamp<3 else{return}
  let files=rows.compactMap{MessengerFileDescriptor($0,host:host)}
  guard files.count==rows.count,messengerFilePromises.count+files.count<=20 else{showMessengerFileError("Не удалось получить прямую ссылку на оригинал. Используйте «Скачать» в мессенджере.");return}
  var items=[NSDraggingItem]();var sources=[MessengerFilePromise]()
  for file in files {
   let source=MessengerFilePromise(file:file,web:web,host:host);sources.append(source);messengerFilePromises[source.id]=source
   source.completed={ [weak self] id in self?.messengerFilePromises.removeValue(forKey:id) };source.failure={ [weak self] text in self?.showMessengerFileError(text) }
   let type=UTType(filenameExtension:(file.name as NSString).pathExtension) ?? .data
   let provider=NSFilePromiseProvider(fileType:type.identifier,delegate:source),item=NSDraggingItem(pasteboardWriter:provider)
   let point=web.convert(event.locationInWindow,from:nil);item.setDraggingFrame(NSRect(x:point.x,y:point.y,width:48,height:48),contents:NSWorkspace.shared.icon(for:type));items.append(item)
  }
  // All promises need the end notification, not just the final item.
  let group=MessengerDragGroup(sources:sources);messengerDragGroups.append(group)
  group.ended={ [weak self,weak group] in self?.messengerDragGroups.removeAll{$0===group} }
  web.beginDraggingSession(with:items,event:event,source:group)
 }
 func showMessengerFileError(_ text:String){
  guard !messengerFileErrorVisible else{return};messengerFileErrorVisible=true
  let alert=NSAlert();alert.messageText="Сохранение вложения";alert.informativeText=text
  alert.beginSheetModal(for:window){_ in self.messengerFileErrorVisible=false}
 }
}
