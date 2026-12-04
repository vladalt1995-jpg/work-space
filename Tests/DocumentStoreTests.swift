import Foundation
@main struct DocumentStoreTests {
 static func check(_ condition:Bool,_ message:String="Document storage check failed") throws {if !condition {throw PlatformError.invalidData(message)}}
 static func main() throws {
  let fm=FileManager.default
  let temp=fm.temporaryDirectory.appendingPathComponent("work-space-docs-test-"+UUID().uuidString)
  try fm.createDirectory(at:temp,withIntermediateDirectories:true)
  defer{try? fm.removeItem(at:temp)}
  let config=temp.appendingPathComponent("config"),first=temp.appendingPathComponent("first"),second=temp.appendingPathComponent("second")
  for url in [config,first,second] {try fm.createDirectory(at:url,withIntermediateDirectories:true)}
  let store=try DocumentStore(directory:config)
  try check(try store.status()["configured"] as? Bool == false)
  _=try store.select(first)
  let source=temp.appendingPathComponent("scan.pdf"),bytes=Data("%PDF-1.4\nTest-only document\n%%EOF".utf8)
  try bytes.write(to:source)
  let one=try store.importFiles([source],candidate:"c1",name:"Иванов Иван",kind:"bank")
  let two=try store.importFiles([source],candidate:"c1",name:"Новое ФИО",kind:"bank")
  try check(one[0]["relativePath"] as? String != two[0]["relativePath"] as? String)
  try check((one[0]["relativePath"] as! String).split(separator:"/")[0] == (two[0]["relativePath"] as! String).split(separator:"/")[0],"renaming candidate must not break folder links")
  let metadata:[String:Any] = ["cands":[["id":"c1","desktopContractDocs":["version":1,"category":"patent","items":["bank":["files":one,"reviews":["patent":true]]]]]],"fot":[],"sheets":[]]
  let valid=try JSONSerialization.data(withJSONObject:metadata,options:[.withoutEscapingSlashes])
  _=try DataCheck.validate(valid)
  let invalidPath=Data(String(decoding:valid,as:UTF8.self).replacingOccurrences(of:one[0]["relativePath"] as! String,with:"../outside.pdf").utf8)
  do {_=try DataCheck.validate(invalidPath);fatalError("unsafe metadata accepted")} catch PlatformError.invalidData {}
  var taskData=metadata
  taskData["workTasks"]=[["id":"t1","title":"Test","when":"2026-11-01T12:00","done":false]]
  _=try DataCheck.validate(JSONSerialization.data(withJSONObject:taskData))
  for invalidTasks:Any in ["bad", [["id":"t1","title":""]], [["id":"t1","title":"Test","done":"yes"]], [["id":"t1","title":"One"],["id":"t1","title":"Two"]]] {
   taskData["workTasks"]=invalidTasks
   do {_=try DataCheck.validate(JSONSerialization.data(withJSONObject:taskData));fatalError("invalid tasks accepted")} catch PlatformError.invalidData {}
  }
  let target=try store.fileURL(one[0]);try check(try Data(contentsOf:target)==bytes);try check(try Data(contentsOf:source)==bytes)
  try check(store.inspect(one)[0]["state"] as? String == "ok")
  try Data("%PDF-1.4\nChanged".utf8).write(to:target)
  try check(store.inspect(one)[0]["state"] as? String == "changed")
  _=try store.select(second)
  let other=try store.importFiles([source],candidate:"c1",name:"Иванов Иван",kind:"bank")
  try check(try store.fileURL(one[0]).path.hasPrefix(first.path+"/"))
  try check(try store.fileURL(other[0]).path.hasPrefix(second.path+"/"))
  let restarted=try DocumentStore(directory:config)
  try check(try restarted.fileURL(one[0]).path==target.path)
  let namesake=try store.importFiles([source],candidate:"c2",name:"Иванов Иван",kind:"bank")
  try check((namesake[0]["relativePath"] as! String).split(separator:"/")[0] != (other[0]["relativePath"] as! String).split(separator:"/")[0])
  var unsafe=other[0];unsafe["relativePath"]="../scan.pdf"
  do {_=try store.fileURL(unsafe);fatalError("traversal accepted")} catch PlatformError.invalidData {}
  let link=second.appendingPathComponent("escape");try fm.createSymbolicLink(at:link,withDestinationURL:temp)
  unsafe["relativePath"]="escape/scan.pdf"
  do {_=try store.fileURL(unsafe);fatalError("symlink escape accepted")} catch PlatformError.invalidData {}
  let invalid=temp.appendingPathComponent("fake.pdf");try Data("not a PDF".utf8).write(to:invalid)
  do {_=try store.importFiles([source,invalid],candidate:"c3",name:"Test",kind:"bank");fatalError("invalid batch accepted")} catch PlatformError.invalidData {}
  try check(!fm.fileExists(atPath:second.appendingPathComponent("Test — c3").path),"failed validation must not create a partial package")
  try fm.removeItem(at:target);try check(store.inspect(one)[0]["state"] as? String == "unavailable")
  try check(DocumentStore.component(String(repeating:"我",count:100)).utf8.count<=100)
  print("PASS: byte-exact copies, originals untouched, duplicate names, stable candidate folders, persistent roots, old-root access after relocation, changed/missing detection, traversal/symlink rejection, invalid batch without partial copies.")
 }
}
