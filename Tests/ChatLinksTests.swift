import Foundation
import CryptoKit
@main struct ChatLinksTests {
 static func require(_ condition:Bool)throws {if !condition {throw PlatformError.corrupt}}
 static func main()throws {
  let fixtures=try JSONSerialization.jsonObject(with:Data(contentsOf:URL(fileURLWithPath:CommandLine.arguments[1]))) as! [[String:Any]]
  for test in fixtures {
   let index=["telegram":1,"max":2,"whatsapp":3][test["key"] as! String]!
   if test["valid"] as! Bool {try require(try ChatLinkRules.destination(test["input"] as! String,index:index).absoluteString == test["output"] as! String)}
   else {do {_=try ChatLinkRules.destination(test["input"] as! String,index:index);throw PlatformError.corrupt} catch PlatformError.invalidData {}}
  }
  let folder=FileManager.default.temporaryDirectory.appendingPathComponent("work-space-chats-"+UUID().uuidString)
  defer{try? FileManager.default.removeItem(at:folder)}
  let vault=try Vault(directory:folder,testKey:SymmetricKey(size:.bits256))
  var candidate:[String:Any]=["id":"c1","unknown":"preserve","desktopChats":["version":1,"links":["telegram":["url":"https://web.telegram.org/a/#12345","label":"Test","confirmedAt":"2026-11-01T00:00:00.000Z"]]]]
  func data()throws->Data {try JSONSerialization.data(withJSONObject:["cands":[candidate],"fot":[],"sheets":[]],options:[.sortedKeys])}
  let bytes=try data();_=try vault.write(bytes);try require(try vault.read()==bytes)
  candidate["desktopChats"]=["version":1,"links":["telegram":["url":"https://web.whatsapp.com/send?phone=79991234567","label":"Test","confirmedAt":"now"]]]
  do {_=try vault.write(data());throw PlatformError.corrupt} catch PlatformError.invalidData {}
  try require(try vault.read()==bytes)
  let staffGood:[String:Any]=["cands":[],"fot":[],"sheets":[],"staff":[["id":"s1","custom":"keep","desktopChats":["version":1,"links":["max":["url":"https://web.max.ru/12345","label":"Staff","confirmedAt":"2026-11-01T00:00:00Z"]]]]]]
  let staffBytes=try JSONSerialization.data(withJSONObject:staffGood,options:[.sortedKeys,.withoutEscapingSlashes]);_=try vault.write(staffBytes);try require(try vault.read()==staffBytes)
  let badStaff=Data(String(decoding:staffBytes,as:UTF8.self).replacingOccurrences(of:"https://web.max.ru/12345",with:"https://evil.test/12345").utf8)
  do {_=try vault.write(badStaff);throw PlatformError.corrupt} catch PlatformError.invalidData {}
  try require(try vault.read()==staffBytes)
  print("PASS: shared chat URL fixtures on Swift bridge, cross-service rejection, encrypted exact round-trip, invalid binding preserves previous vault.")
 }
}
