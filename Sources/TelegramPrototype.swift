import AppKit
import Security
import Darwin

// Experimental, separate from the WebKit session and cloud workspace database.
final class TelegramPrototype: NSObject, NSTableViewDataSource, NSTableViewDelegate {
 private var window: NSWindow!
 private let apiID = NSTextField(), apiHash = NSSecureTextField(), phone = NSTextField(), secret = NSSecureTextField()
 private let status = NSTextField(wrappingLabelWithString: "Тестовый клиент · отдельная сессия Telegram. Веб-версия остаётся доступной.")
 private let output = NSTextView()
 private let table = NSTableView()
 private var chats = [[String:Any]]()
 private var selectedChat: Int64?
 private var pendingSend: (id:String, text:String, chat:Int64)?
 private let draft = NSTextField()
 private var runtime: TelegramRuntime?
 private var state = ""
 private var parameters: [String:Any] = [:]
 func show() {
  if window != nil { window.makeKeyAndOrderFront(nil); return }
  window = NSWindow(contentRect: NSRect(x:0,y:0,width:760,height:620), styleMask:[.titled,.closable,.resizable], backing:.buffered, defer:false)
  window.title = "Telegram · тестовый клиент Work Space"; window.isReleasedWhenClosed = false
  apiID.placeholderString = "api_id"; apiHash.placeholderString = "api_hash"; phone.placeholderString = "+7…"; secret.placeholderString = "Код входа или пароль 2FA"
  output.isEditable = false; output.font = .systemFont(ofSize:14)
  let scroll = NSScrollView(); scroll.documentView = output; scroll.hasVerticalScroller = true
  let connect = NSButton(title:"Подключить",target:self,action:#selector(connect))
  let confirm = NSButton(title:"Подтвердить код / пароль",target:self,action:#selector(confirm))
  let reload = NSButton(title:"Загрузить список чатов",target:self,action:#selector(loadChats))
  let column = NSTableColumn(identifier:NSUserInterfaceItemIdentifier("chat")); column.title = "Чаты"; column.width = 260
  table.addTableColumn(column); table.delegate = self; table.dataSource = self
  let chatScroll = NSScrollView(); chatScroll.documentView = table; chatScroll.hasVerticalScroller = true
  let pane = NSStackView(views:[chatScroll,scroll]); pane.orientation = .horizontal
  chatScroll.widthAnchor.constraint(equalToConstant:260).isActive = true
  draft.placeholderString = "Сообщение в выбранный чат"
  let send = NSButton(title:"Отправить",target:self,action:#selector(sendMessage))
  let stack = NSStackView(views:[status,apiID,apiHash,phone,connect,secret,confirm,reload,pane,draft,send]); stack.orientation = .vertical; stack.alignment = .leading; stack.spacing = 12
  stack.translatesAutoresizingMaskIntoConstraints = false; window.contentView!.addSubview(stack)
  NSLayoutConstraint.activate([stack.leadingAnchor.constraint(equalTo:window.contentView!.leadingAnchor,constant:20),stack.trailingAnchor.constraint(equalTo:window.contentView!.trailingAnchor,constant:-20),stack.topAnchor.constraint(equalTo:window.contentView!.topAnchor,constant:20),stack.bottomAnchor.constraint(equalTo:window.contentView!.bottomAnchor,constant:-20),scroll.heightAnchor.constraint(greaterThanOrEqualToConstant:180)])
  for view in [status,apiID,apiHash,phone,secret,pane,draft] { view.widthAnchor.constraint(equalTo:stack.widthAnchor).isActive = true }
  window.center(); window.makeKeyAndOrderFront(nil)
 }
 static func validCredentials(id:String,hash:String)->Bool {
  guard let value = Int32(id),value > 0 else{return false}
  return hash.range(of:"^[a-fA-F0-9]{32}$",options:.regularExpression) != nil
 }
 @objc private func connect() {
  guard runtime == nil else { status.stringValue = "Подключение уже запущено."; return }
  let id = apiID.stringValue.trimmingCharacters(in:.whitespacesAndNewlines), hash = apiHash.stringValue.trimmingCharacters(in:.whitespacesAndNewlines)
  guard Self.validCredentials(id:id,hash:hash) else {status.stringValue = "Проверьте api_id и api_hash из my.telegram.org."; return}
  do {
   let root = try FileManager.default.url(for:.applicationSupportDirectory,in:.userDomainMask,appropriateFor:nil,create:true).appendingPathComponent("Work Space Telegram Prototype",isDirectory:true)
   try FileManager.default.createDirectory(at:root,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
   let key = try Self.databaseKey()
   parameters = ["@type":"setTdlibParameters","database_directory":root.appendingPathComponent("database").path,"files_directory":root.appendingPathComponent("files").path,"database_encryption_key":key.base64EncodedString(),"use_file_database":true,"use_chat_info_database":true,"use_message_database":true,"use_secret_chats":false,"api_id":Int32(id)!,"api_hash":hash,"system_language_code":"ru","device_model":"Work Space macOS","system_version":ProcessInfo.processInfo.operatingSystemVersionString,"application_version":"Telegram prototype 0.1"]
   let engine = try TelegramRuntime(); runtime = engine
   engine.onEvent = {[weak self] event in self?.receive(event)}
   engine.start(); engine.send(["@type":"setLogVerbosityLevel","new_verbosity_level":0])
   apiHash.stringValue = ""; status.stringValue = "Подключаю TDLib…"
  } catch {status.stringValue = error.localizedDescription}
 }
 private func receive(_ event:[String:Any]) {
  switch event["@type"] as? String {
  case "updateAuthorizationState":
   state = (event["authorization_state"] as? [String:Any])?["@type"] as? String ?? ""
   switch state {
   case "authorizationStateWaitTdlibParameters": runtime?.send(parameters); parameters = [:]
   case "authorizationStateWaitPhoneNumber":
    status.stringValue = "Отправляю номер для входа…"; runtime?.send(["@type":"setAuthenticationPhoneNumber","phone_number":phone.stringValue])
   case "authorizationStateWaitCode": status.stringValue = "Введите код, полученный от Telegram."
   case "authorizationStateWaitPassword": status.stringValue = "Введите пароль двухэтапной проверки Telegram."
   case "authorizationStateReady": status.stringValue = "Вход выполнен. Можно загрузить чаты."; loadChats()
   case "authorizationStateClosed": status.stringValue = "Сессия закрыта."
   default: status.stringValue = "Этап входа пока не поддержан прототипом: " + state
   }
  case "message":
   if let pending = pendingSend,event["@extra"] as? String == pending.id {if selectedChat == pending.chat && draft.stringValue == pending.text {draft.stringValue = ""}; pendingSend = nil}
  case "error":
   if event["@extra"] as? String == pendingSend?.id {pendingSend = nil}
   status.stringValue = "Telegram: " + (event["message"] as? String ?? "Ошибка")
  case "chats": for id in event["chat_ids"] as? [Int64] ?? [] {runtime?.send(["@type":"getChat","chat_id":id])}
  case "chat":
   if let id = event["id"] as? Int64, !chats.contains(where: { $0["id"] as? Int64 == id }) {chats.append(event); table.reloadData()}
  case "messages":
   guard let context = event["@extra"] as? String, context == selectedChat.map(String.init) else{return}
   output.string = (event["messages"] as? [[String:Any]] ?? []).reversed().map(Self.messageText).joined(separator:"\n\n")
  case "updateMessageSendFailed":
   if let message = event["message"] as? [String:Any], message["chat_id"] as? Int64 == selectedChat {
    status.stringValue = "Telegram не доставил сообщение. Проверьте соединение; повторите отправку вручную."
    if draft.stringValue.isEmpty {draft.stringValue = ((message["content"] as? [String:Any])?["text"] as? [String:Any])?["text"] as? String ?? ""}
   }
  case "updateNewMessage":
   if let message = event["message"] as? [String:Any], message["chat_id"] as? Int64 == selectedChat {output.string += "\n\n" + Self.messageText(message)}
  default: break
  }
 }
 @objc private func confirm() {
  let value = secret.stringValue; secret.stringValue = ""
  guard !value.isEmpty else{return}
  if state == "authorizationStateWaitCode" {runtime?.send(["@type":"checkAuthenticationCode","code":value])}
  else if state == "authorizationStateWaitPassword" {runtime?.send(["@type":"checkAuthenticationPassword","password":value])}
 }
 @objc private func loadChats() {guard state == "authorizationStateReady" else{return}; chats = []; table.reloadData(); runtime?.send(["@type":"getChats","chat_list":["@type":"chatListMain"],"limit":100])}
 func numberOfRows(in tableView:NSTableView)->Int {chats.count}
 func tableView(_ tableView:NSTableView,objectValueFor tableColumn:NSTableColumn?,row:Int)->Any? {chats[row]["title"]}
 func tableViewSelectionDidChange(_ notification:Notification) {
  guard table.selectedRow >= 0, table.selectedRow < chats.count, let id = chats[table.selectedRow]["id"] as? Int64 else{return}
  selectedChat = id; output.string = "Загружаю сообщения…"; draft.stringValue = ""
  runtime?.send(["@type":"getChatHistory","chat_id":id,"from_message_id":0,"offset":0,"limit":50,"only_local":false,"@extra":String(id)])
 }
 static func messageText(_ message:[String:Any])->String {
  let content = message["content"] as? [String:Any] ?? [:]
  let text = (content["text"] as? [String:Any])?["text"] as? String
  let caption = (content["caption"] as? [String:Any])?["text"] as? String ?? ""
  return (message["is_outgoing"] as? Bool == true ? "Вы: " : "Сообщение: ") + (text ?? "[Вложение] " + caption)
 }
 @objc private func sendMessage() {
  guard pendingSend == nil,state == "authorizationStateReady",let id = selectedChat,!draft.stringValue.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty else{return}
  let text = draft.stringValue
  let title = chats.first(where: {$0["id"] as? Int64 == id})?["title"] as? String ?? "Выбранный чат"
  let alert = NSAlert(); alert.messageText = "Отправить в «\(title)»?"; alert.informativeText = text; alert.addButton(withTitle:"Отправить"); alert.addButton(withTitle:"Отмена")
  alert.beginSheetModal(for:window) {[weak self] response in
   guard let self = self,response == .alertFirstButtonReturn,self.selectedChat == id else{return}
   let token = UUID().uuidString; self.pendingSend = (token,text,id)
   self.runtime?.send(["@type":"sendMessage","@extra":token,"chat_id":id,"input_message_content":["@type":"inputMessageText","text":["@type":"formattedText","text":text,"entities":[]]]]);
  }
 }
 private static func databaseKey() throws -> Data {
  let query:[String:Any] = [kSecClass as String:kSecClassGenericPassword,kSecAttrService as String:"local.workplatform.telegram.prototype",kSecAttrAccount as String:"database-key"]
  var read = query; read[kSecReturnData as String] = true
  var result:CFTypeRef?; let status = SecItemCopyMatching(read as CFDictionary,&result)
  if status == errSecSuccess, let data = result as? Data {return data}
  guard status == errSecItemNotFound else {throw NSError(domain:NSOSStatusErrorDomain,code:Int(status))}
  var bytes = [UInt8](repeating:0,count:32); let random = SecRandomCopyBytes(kSecRandomDefault,bytes.count,&bytes)
  guard random == errSecSuccess else{throw NSError(domain:NSOSStatusErrorDomain,code:Int(random))}
  let data = Data(bytes); var add = query; add[kSecValueData as String] = data; add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
  let saved = SecItemAdd(add as CFDictionary,nil); guard saved == errSecSuccess else{throw NSError(domain:NSOSStatusErrorDomain,code:Int(saved))}; return data
 }
}

final class TelegramRuntime {
 typealias Create = @convention(c) () -> UnsafeMutableRawPointer?
 typealias Send = @convention(c) (UnsafeMutableRawPointer?,UnsafePointer<CChar>?) -> Void
 typealias Receive = @convention(c) (UnsafeMutableRawPointer?,Double) -> UnsafePointer<CChar>?
 typealias Destroy = @convention(c) (UnsafeMutableRawPointer?) -> Void
 private let library:UnsafeMutableRawPointer, client:UnsafeMutableRawPointer
 private let sendFunction:Send, receiveFunction:Receive, destroyFunction:Destroy
 private let queue = DispatchQueue(label:"workspace.telegram.prototype",qos:.utility)
 var onEvent:(([String:Any])->Void)?
 init(libraryURL: URL? = nil) throws {
  let path = (libraryURL ?? Bundle.main.bundleURL.appendingPathComponent("Contents/Frameworks/libtdjson.dylib")).path
  guard let library = dlopen(path,RTLD_NOW|RTLD_LOCAL) else {throw NSError(domain:"TelegramPrototype",code:1,userInfo:[NSLocalizedDescriptionKey:"TDLib пока не собрана в этой тестовой сборке. Веб-версия Telegram доступна как прежде."])}
  guard let c = dlsym(library,"td_json_client_create"),let s = dlsym(library,"td_json_client_send"),let r = dlsym(library,"td_json_client_receive"),let d = dlsym(library,"td_json_client_destroy"),let client = unsafeBitCast(c,to:Create.self)() else {dlclose(library);throw NSError(domain:"TelegramPrototype",code:2)}
  self.library = library; self.client = client; sendFunction = unsafeBitCast(s,to:Send.self); receiveFunction = unsafeBitCast(r,to:Receive.self); destroyFunction = unsafeBitCast(d,to:Destroy.self)
 }
 func send(_ request:[String:Any]) {guard let data = try? JSONSerialization.data(withJSONObject:request),let json = String(data:data,encoding:.utf8) else{return}; json.withCString{sendFunction(client,$0)}}
 func start() {
  queue.async { [self] in
   while true {
    guard let raw = receiveFunction(client,1),let data = String(cString:raw).data(using:.utf8),let value = try? JSONSerialization.jsonObject(with:data) as? [String:Any] else{continue}
    DispatchQueue.main.async {[weak self] in self?.onEvent?(value)}
    if value["@type"] as? String == "updateAuthorizationState",(value["authorization_state"] as? [String:Any])?["@type"] as? String == "authorizationStateClosed" {break}
   }
   destroyFunction(client); dlclose(library)
  }
 }
}
