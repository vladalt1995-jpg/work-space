import AppKit
import WebKit
import UniformTypeIdentifiers

struct MessengerFileDescriptor {
 let url:URL,name:String
 static func safeName(_ value:String)->String {
  let cleaned=value.replacingOccurrences(of:"\\",with:"/").components(separatedBy:"/").last ?? ""
  let name=String(cleaned.unicodeScalars.filter{!CharacterSet.controlCharacters.contains($0)}.map(String.init).joined().prefix(180))
  return name.isEmpty || name.hasPrefix(".") ? "Вложение.bin":name
 }
 static func allowed(_ url:URL,host:String)->Bool {
  if url.scheme=="blob" {return URL(string:String(url.absoluteString.dropFirst(5)))?.host==host && url.absoluteString.hasPrefix("blob:https://")}
  guard url.scheme=="https",url.user==nil,url.password==nil,url.port==nil,let target=url.host else{return false}
  let suffixes:[String]
  switch host {case "web.telegram.org":suffixes=["telegram.org","telesco.pe"];case "web.max.ru":suffixes=["max.ru","okcdn.ru"];case "web.whatsapp.com":suffixes=["whatsapp.com","whatsapp.net"];default:return false}
  return target==host || suffixes.contains{target==$0 || target.hasSuffix("."+$0)}
 }
 init?(_ row:[String:String],host:String){
  guard let raw=row["url"],raw.count<=8192,let url=URL(string:raw),Self.allowed(url,host:host),let name=row["name"],name.count<=1000 else{return nil}
  self.url=url;self.name=Self.safeName(name)
 }
}

final class MessengerFilePromise:NSObject,NSFilePromiseProviderDelegate,NSDraggingSource,WKDownloadDelegate {
 let id=UUID(),file:MessengerFileDescriptor,host:String
 weak var web:WKWebView?
 var completed:((UUID)->Void)?
 var failure:((String)->Void)?
 private var download:WKDownload?,destination:URL?,completion:((Error?)->Void)?,timer:Timer?
 private var ended=false,writing=false,created=false,finished=false
 init(file:MessengerFileDescriptor,web:WKWebView,host:String){self.file=file;self.web=web;self.host=host}
 func filePromiseProvider(_ provider:NSFilePromiseProvider,fileNameForType type:String)->String{file.name}
 func operationQueue(for provider:NSFilePromiseProvider)->OperationQueue{.main}
 func filePromiseProvider(_ provider:NSFilePromiseProvider,writePromiseTo url:URL,completionHandler:@escaping(Error?)->Void){
  guard !writing,!FileManager.default.fileExists(atPath:url.path),let web=web,web.url?.host==host else{completionHandler(CloudFailure(message:"Файл уже существует или вкладка изменилась. Повторите перенос."));return}
  writing=true;destination=url;completion=completionHandler
  let started=Date()
  timer=Timer.scheduledTimer(withTimeInterval:0.5,repeats:true){[weak self] _ in guard let self=self else{return};if Date().timeIntervalSince(started)>120 || (self.download?.progress.completedUnitCount ?? 0)>512*1024*1024 {self.download?.cancel{_ in};self.finish(CloudFailure(message:"Превышен лимит загрузки: две минуты или 512 МБ. Используйте «Скачать» в мессенджере."))}}
  web.startDownload(using:URLRequest(url:file.url)){[weak self] download in guard let self=self,self.completion != nil else{download.cancel{_ in};return};self.download=download;download.delegate=self}
 }
 func download(_ download:WKDownload,decideDestinationUsing response:URLResponse,suggestedFilename:String,completionHandler:@escaping(URL?)->Void){
  guard let destination=destination,!FileManager.default.fileExists(atPath:destination.path),response.expectedContentLength<=512*1024*1024,!(response.mimeType ?? "").lowercased().contains("text/html"),!(response is HTTPURLResponse) || (200...299).contains((response as! HTTPURLResponse).statusCode) else{completionHandler(nil);finish(CloudFailure(message:"Вместо вложения получена ошибка, страница входа или слишком большой файл. Используйте «Скачать» в мессенджере."));return}
  created=true;completionHandler(destination)
 }
 func download(_ download:WKDownload,willPerformHTTPRedirection response:HTTPURLResponse,newRequest request:URLRequest,decisionHandler:@escaping(WKDownload.RedirectPolicy)->Void){
  if let url=request.url,MessengerFileDescriptor.allowed(url,host:host){decisionHandler(.allow)}else{decisionHandler(.cancel);finish(CloudFailure(message:"Мессенджер перенаправил загрузку на другой источник. Сохраните файл штатной кнопкой."))}
 }
 func downloadDidFinish(_ download:WKDownload){finish(nil)}
 func download(_ download:WKDownload,didFailWithError error:Error,resumeData:Data?){finish(error)}
 private func finish(_ error:Error?){
  guard let callback=completion else{return};completion=nil;timer?.invalidate();timer=nil
  if error != nil,created,let destination=destination{try? FileManager.default.removeItem(at:destination)}
  download=nil;writing=false;finished=true;callback(error);if let error=error{failure?(error.localizedDescription)};if ended{completed?(id)}
 }
 func draggingSession(_ session:NSDraggingSession,sourceOperationMaskFor context:NSDraggingContext)->NSDragOperation{.copy}
 func draggingSession(_ session:NSDraggingSession,endedAt screenPoint:NSPoint,operation:NSDragOperation){ended=true;if finished || operation.isEmpty {completed?(id)}else if !writing {DispatchQueue.main.asyncAfter(deadline:.now()+30){if !self.writing{self.completed?(self.id)}}}}
}

final class MessengerDragGroup:NSObject,NSDraggingSource {
 let sources:[MessengerFilePromise];var ended:(()->Void)?
 init(sources:[MessengerFilePromise]){self.sources=sources}
 func draggingSession(_ session:NSDraggingSession,sourceOperationMaskFor context:NSDraggingContext)->NSDragOperation{.copy}
 func draggingSession(_ session:NSDraggingSession,endedAt point:NSPoint,operation:NSDragOperation){sources.forEach{$0.draggingSession(session,endedAt:point,operation:operation)};ended?()}
}

// Reserve names while downloads are in flight, as well as checking existing files.
final class MessengerDownloadDestinations {
 private var pending = [ObjectIdentifier: URL]()
 func reserve(_ owner: AnyObject, name: String, directory: URL) -> URL {
  let safe = MessengerFileDescriptor.safeName(name)
  let original = directory.appendingPathComponent(safe)
  let ext = original.pathExtension
  let stem = original.deletingPathExtension().lastPathComponent
  var result = original, number = 1
  while FileManager.default.fileExists(atPath: result.path) || pending.values.contains(result) {
   result = directory.appendingPathComponent(stem + " (\(number))" + (ext.isEmpty ? "" : "." + ext))
   number += 1
  }
  pending[ObjectIdentifier(owner)] = result
  return result
 }
 func release(_ owner: AnyObject) { pending.removeValue(forKey: ObjectIdentifier(owner)) }
}

// MAX clicks a file URL with the download attribute. WKDownload then follows the CDN redirect.
// Without an explicit allow, WebKit cancels that redirect and the file never reaches Downloads.
// A standalone MAX session instead clicks a blob URL, which the portal scheme check used to cancel.
enum MessengerDownloadPolicy {
 private static let portalHosts:Set<String>=["web.telegram.org","web.max.ru","web.whatsapp.com"]
 static func shouldDownload(portal:Bool,pageHost:String?,shouldPerformDownload:Bool,url:URL?)->Bool {
  if shouldPerformDownload {return true}
  guard portal,let url,url.scheme=="blob",url.absoluteString.hasPrefix("blob:https://"),let embedded=URL(string:String(url.absoluteString.dropFirst(5)))?.host,portalHosts.contains(embedded) else {return false}
  return pageHost==nil || pageHost==embedded
 }
 static func allowRedirect(_ url:URL?)->Bool {
  guard let url,url.scheme=="https",url.user==nil,url.password==nil,url.host != nil else {return false}
  return true
 }
 /// A MAX file card opens the signed file URL. WKWebView can display application/pdf, so that response used to replace the chat instead of saving the file.
 static func saveResponse(portal:Bool,mimeType:String?,disposition:String?,canShow:Bool)->Bool {
  guard portal else {return false}
  if disposition?.lowercased().hasPrefix("attachment")==true {return true}
  let mime=mimeType?.split(separator:";").first.map{String($0).trimmingCharacters(in:.whitespacesAndNewlines).lowercased()} ?? ""
  if mime=="application/pdf" || mime=="application/x-pdf" {return true}
  return !canShow
 }
 static func filename(suggested:String,mimeType:String?)->String {
  let mime=mimeType?.split(separator:";").first.map{String($0).trimmingCharacters(in:.whitespacesAndNewlines).lowercased()} ?? ""
  let base=suggested.trimmingCharacters(in:.whitespacesAndNewlines)
  let name=base.isEmpty ? "Вложение" : base
  if (mime=="application/pdf" || mime=="application/x-pdf") && (name as NSString).pathExtension.isEmpty {
   return name+".pdf"
  }
  return name
 }
}
