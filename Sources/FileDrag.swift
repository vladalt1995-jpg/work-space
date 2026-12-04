import AppKit
import WebKit
import UniformTypeIdentifiers

// Public AppKit destination for file URLs, image representations and file promises.
final class FileDropWell:NSView {
    var prepare:((@escaping(Bool)->Void)->Void)?
    var dropped:(([URL],URL?)->Void)?
    var failed:((String)->Void)?
    private let label=NSTextField(labelWithString:"Файлы ↓")
    private let queue=OperationQueue()
    private var receiving=false
    private let scratch=FileManager.default.temporaryDirectory.appendingPathComponent("WorkSpaceDrops",isDirectory:true)
    override init(frame:NSRect){
        super.init(frame:frame);label.font = .systemFont(ofSize:11,weight:.medium);label.textColor = .secondaryLabelColor
        addSubview(label);label.translatesAutoresizingMaskIntoConstraints=false
        NSLayoutConstraint.activate([widthAnchor.constraint(equalToConstant:76),heightAnchor.constraint(equalToConstant:30),label.centerXAnchor.constraint(equalTo:centerXAnchor),label.centerYAnchor.constraint(equalTo:centerYAnchor)])
        registerForDraggedTypes(NSFilePromiseReceiver.readableDraggedTypes.map{NSPasteboard.PasteboardType($0)}+[.fileURL,.png,.tiff])
        toolTip="Перетащите фото, документы или видео. Фото и Почта могут сначала подготовить файл."
        queue.maxConcurrentOperationCount=1
        try? FileManager.default.createDirectory(at:scratch,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
        for url in (try? FileManager.default.contentsOfDirectory(at:scratch,includingPropertiesForKeys:[.creationDateKey,.isSymbolicLinkKey])) ?? [] {
            if let values=try? url.resourceValues(forKeys:[.creationDateKey,.isSymbolicLinkKey]),values.isSymbolicLink != true,let created=values.creationDate,Date().timeIntervalSince(created)>86400{try? FileManager.default.removeItem(at:url)}
        }
    }
    required init?(coder:NSCoder){fatalError()}
    override func draggingEntered(_ sender:NSDraggingInfo)->NSDragOperation{receiving ? []:.copy}
    override func draggingUpdated(_ sender:NSDraggingInfo)->NSDragOperation{receiving ? []:.copy}
    override func prepareForDragOperation(_ sender:NSDraggingInfo)->Bool{!receiving}
    private func complete(){receiving=false;label.stringValue="Файлы ↓"}
    override func performDragOperation(_ sender:NSDraggingInfo)->Bool {
        guard !receiving else{return false}
        let pasteboard=sender.draggingPasteboard
        let urls=pasteboard.readObjects(forClasses:[NSURL.self],options:[.urlReadingFileURLsOnly:true]) as? [URL] ?? []
        let promises=pasteboard.readObjects(forClasses:[NSFilePromiseReceiver.self],options:nil) as? [NSFilePromiseReceiver] ?? []
        let png:Data?
        if urls.isEmpty && promises.isEmpty,let image=NSImage(pasteboard:pasteboard),let tiff=image.tiffRepresentation,let bitmap=NSBitmapImageRep(data:tiff){png=bitmap.representation(using:.png,properties:[:])}else{png=nil}
        guard !urls.isEmpty || !promises.isEmpty || png != nil else{return false}
        guard urls.count<=20,promises.reduce(0,{$0+$1.fileNames.count})<=20 else{failed?("За один раз — до 20 файлов.");return false}
        receiving=true;label.stringValue="Получаем…"
        let receive:(Bool)->Void={accepted in
            guard accepted else{self.complete();return}
            if !urls.isEmpty{self.complete();self.dropped?(urls,nil);return}
            let folder=self.scratch.appendingPathComponent(UUID().uuidString,isDirectory:true)
            do{try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])}catch{self.complete();self.failed?(error.localizedDescription);return}
            if !promises.isEmpty{
                let group=DispatchGroup(),lock=NSLock();var files=[URL](),errors=[Error]()
                for promise in promises {
                    guard !promise.fileNames.isEmpty else{self.complete();self.failed?("Источник не передал имена файлов.");try? FileManager.default.removeItem(at:folder);return}
                    for _ in promise.fileNames{group.enter()}
                    promise.receivePromisedFiles(atDestination:folder,options:[:],operationQueue:self.queue){url,error in lock.lock();if let error=error{errors.append(error)}else{files.append(url)};lock.unlock();group.leave()}
                }
                group.notify(queue:.main){self.complete();if errors.isEmpty{self.dropped?(files,folder)}else{try? FileManager.default.removeItem(at:folder);self.failed?("Источник не смог подготовить файл. Сохраните его в Finder и повторите перенос.")}}
            }else if let png=png{
                let file=folder.appendingPathComponent("Изображение.png")
                do{try png.write(to:file);self.complete();self.dropped?([file],folder)}catch{self.complete();try? FileManager.default.removeItem(at:folder);self.failed?(error.localizedDescription)}
            }
        }
        if let prepare=prepare{prepare(receive)}else{receive(true)}
        return true
    }
}
final class OriginalFilePromise:NSObject,NSFilePromiseProviderDelegate,NSDraggingSource {
    let store:FileStore,contentHash:String,name:String,queue:OperationQueue
    init(store:FileStore,hash:String,name:String,queue:OperationQueue){self.store=store;self.contentHash=hash;self.name=FileStore.safeName(name);self.queue=queue}
    func filePromiseProvider(_ filePromiseProvider:NSFilePromiseProvider,fileNameForType fileType:String)->String{name}
    func operationQueue(for filePromiseProvider:NSFilePromiseProvider)->OperationQueue{queue}
    func filePromiseProvider(_ filePromiseProvider:NSFilePromiseProvider,writePromiseTo url:URL,completionHandler:@escaping(Error?)->Void){do{_ = try store.export(contentHash,name:name,to:url);completionHandler(nil)}catch{completionHandler(error)}}
    func draggingSession(_ session:NSDraggingSession,sourceOperationMaskFor context:NSDraggingContext)->NSDragOperation{.copy}
}
