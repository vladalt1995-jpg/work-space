import Foundation
import CryptoKit
@main struct BusinessDataTests {
 static func main() throws {
  let root=FileManager.default.temporaryDirectory.appendingPathComponent("workspace-business-"+UUID().uuidString);defer{try? FileManager.default.removeItem(at:root)}
  let vault=try Vault(directory:root,testKey:SymmetricKey(size:.bits256))
  let slot=String(decoding:try JSONSerialization.data(withJSONObject:["day":"2026-11-04","time":"12:00","zone":"Europe/Moscow","when":"2026-11-04T09:00:00Z"]),as:UTF8.self)
  let event:[String:Any]=["id":"i1","appointment":slot,"outcome":"scheduled","history":[["id":"h1","kind":"scheduled","at":"2026-11-01T09:00:00Z"]]]
  let data:[String:Any]=["desktopSchemaVersion":2,"cands":[["id":"c1","status":"Не дошёл","desktopInternships":[event],"inn":"123456789012","snils":"123-456-789 00","unknown":"kept"]],"staff":[["id":"s1","desktopContractWorkflow":["version":1,"cycle":0,"lastContract":"missing","packetConfirmedAt":"","manualLinks":[:]]]],"workTasks":[["id":"t1","title":"Документы","staffId":"s1","when":"","done":false,"autoContract":["version":1,"staffId":"s1","cycle":0,"kind":"collect"]]],"fot":[["id":"f1","fact":6392533.92]],"sheets":[]]
  let bytes=try JSONSerialization.data(withJSONObject:data);_ = try vault.write(bytes);guard try vault.read()==bytes else {fatalError("roundtrip")}
  for field in ["future","outcome","duplicate","contract"] {
   var invalid=data
   switch field {
   case "future":invalid["desktopSchemaVersion"]=4
   case "outcome":var bad=event;bad["outcome"]="automatic";invalid["cands"]=[["id":"c1","desktopInternships":[bad]]]
   case "duplicate":invalid["cands"]=[["id":"c1","desktopInternships":[event,event]]]
   default:invalid["workTasks"]=[["id":"t1","title":"T","staffId":"s1","autoContract":["version":1,"staffId":"other","cycle":0,"kind":"collect"]]]
   }
   do {_ = try vault.write(JSONSerialization.data(withJSONObject:invalid));fatalError("invalid business data accepted: "+field)}catch PlatformError.invalidData{}
   guard try vault.read()==bytes else {fatalError("invalid write replaced vault")}
  }
  print("PASS: native schema-2 business-field encrypted roundtrip, historical status/identifiers/FOT preserved; future schema, invalid outcomes, duplicate appointments and wrong staff binding rejected without replacing vault")
 }
}
