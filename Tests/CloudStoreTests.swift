import Foundation
import CryptoKit
@main struct Tests {
 static func main() throws {
  let root=FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
  defer {try? FileManager.default.removeItem(at:root)}
  let suite="work-space-cloud-test-"+UUID().uuidString,defaults=UserDefaults(suiteName:suite)!
  defer {defaults.removePersistentDomain(forName:suite)}
  let vault=try Vault(directory:root,testKey:SymmetricKey(size:.bits256)),cloud=CloudStore(vault:vault,defaults:defaults)
  let plain="{\"cands\":[],\"fot\":[],\"sheets\":[],\"unknown\":\""+String(repeating:"Кириллица😀",count:70000)+"\"}"
  let (ids,parts,digest)=try CloudStore.chunks(plain)
  guard ids.count>2,try CloudStore.assemble(ids:ids,parts:parts,digest:digest)==plain else {fatalError("round trip")}
  var broken=parts;broken[ids[0]]=Data("corrupt".utf8).base64EncodedString()
  do {_ = try CloudStore.assemble(ids:ids,parts:broken,digest:digest);fatalError("tamper accepted")}catch is CloudFailure{}
  do {_ = try CloudStore.assemble(ids:["../../outside"],parts:parts,digest:digest);fatalError("path accepted")}catch is CloudFailure{}
  for config in [CloudConfig(projectId:"../evil",apiKey:String(repeating:"a",count:30),workspace:"team"),CloudConfig(projectId:"valid-project",apiKey:"invalid key",workspace:"team"),CloudConfig(projectId:"valid-project",apiKey:String(repeating:"a",count:30),workspace:"../../evil")] {do {try config.validate();fatalError("invalid config")}catch is CloudFailure{}}
  let c=CloudConfig(projectId:"test-project-123",apiKey:String(repeating:"a",count:39),workspace:"team")
  // Separate test defaults avoid touching the user's cloud setup.
  try c.validate();try cloud.configure(c)
  try cloud.saveState(version:"2026-11-01T00:00:00Z",text:plain)
  guard try cloud.state()["text"] as? String==plain else {fatalError("checkpoint roundtrip")}
  let encrypted=try Data(contentsOf:cloud.stateURL)
  guard !encrypted.contains(Data("Кириллица".utf8)) else {fatalError("plaintext checkpoint")}
  let restarted=CloudStore(vault:vault,defaults:defaults)
  guard try restarted.state()["version"] as? String=="2026-11-01T00:00:00Z" else {fatalError("restart checkpoint")}
  var corrupted=encrypted;corrupted[corrupted.count-1] ^= 1;try corrupted.write(to:cloud.stateURL)
  do {_ = try restarted.state();fatalError("checkpoint tamper accepted")}catch PlatformError.corrupt{}
  let denied=CloudStore.failureMessage(http:403,body:["error":["status":"PERMISSION_DENIED","message":"SECRET_DO_NOT_DISPLAY"]],operation:"Чтение версии")
  guard denied.contains("HTTP 403"),denied.contains("PERMISSION_DENIED"),denied.contains("Чтение версии"),!denied.contains("SECRET") else {fatalError("diagnostic privacy")}
  let disabled=CloudStore.failureMessage(http:403,body:["error":["details":[["reason":"SERVICE_DISABLED"]]]],operation:"Вход")
  guard disabled.contains("API Google отключён") else {fatalError("service disabled mapping")}
  let blocked=CloudStore.failureMessage(http:403,body:["error":["details":[["reason":"API_KEY_SERVICE_BLOCKED"]]]],operation:"Проверка")
  guard blocked.contains("Ограничения API-ключа") else {fatalError("key restrictions mapping")}
  let unsafe=CloudStore.failureMessage(http:403,body:["error":["status":"token=private","details":[["reason":"private-token"]]]],operation:"Запрос")
  guard !unsafe.contains("private") else {fatalError("untrusted server details leaked")}
  print("PASS: chunked unicode snapshots, digest validation, tamper rejection, endpoint/path validation, no live data touched")
  _ = cloud
 }
}
