import Foundation
@main struct Tests {
 static func main() {
  precondition(TelegramPrototype.validCredentials(id:"12345",hash:String(repeating:"a",count:32)))
  for id in ["0","-1","abc","2147483648"] {precondition(!TelegramPrototype.validCredentials(id:id,hash:String(repeating:"a",count:32)))}
  for hash in ["",String(repeating:"z",count:32),String(repeating:"a",count:31)] {precondition(!TelegramPrototype.validCredentials(id:"123",hash:hash))}
  do {_ = try TelegramRuntime(); fatalError("Unexpected TDLib in fixture bundle")}
  catch {precondition(error.localizedDescription.contains("TDLib"))}
  print("PASS: Telegram credentials validation and missing-runtime fail closed; no login or keychain access")
 }
}
