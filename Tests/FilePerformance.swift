import Foundation
import CryptoKit
import Darwin
@main struct FilePerformance {
 static func footprint()->UInt64{var info=task_vm_info_data_t();var count=mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size/MemoryLayout<integer_t>.size);let result=withUnsafeMutablePointer(to:&info){pointer in pointer.withMemoryRebound(to:integer_t.self,capacity:Int(count)){task_info(mach_task_self_,task_flavor_t(TASK_VM_INFO),$0,&count)}};return result==KERN_SUCCESS ? info.phys_footprint:0}
 static func main()throws{
  let root=FileManager.default.temporaryDirectory.appendingPathComponent("workspace-file-perf-"+UUID().uuidString);defer{try? FileManager.default.removeItem(at:root)}
  let vault=try Vault(directory:root,testKey:SymmetricKey(size:.bits256)),files=try FileStore(vault:vault,exportsDirectory:root.appendingPathComponent("exports"))
  let source=root.appendingPathComponent("test.mp4");FileManager.default.createFile(atPath:source.path,contents:nil);let output=try FileHandle(forWritingTo:source)
  var block=Data(repeating:41,count:FileStore.block);block.replaceSubrange(4..<8,with:Data("ftyp".utf8));for _ in 0..<256{try output.write(contentsOf:block)};try output.close()
  let before=footprint(),start=ProcessInfo.processInfo.systemUptime,record=try files.importURL(source),imported=ProcessInfo.processInfo.systemUptime
  let exported=try files.export(record["sha256"] as! String,name:"test.mp4"),finished=ProcessInfo.processInfo.systemUptime
  var usage=rusage();getrusage(RUSAGE_SELF,&usage)
  let delta=Int64(footprint())-Int64(before)
  guard (try exported.resourceValues(forKeys:[.fileSizeKey])).fileSize==64*1024*1024,delta<32*1024*1024,usage.ru_maxrss<192*1024*1024 else{fatalError("File pipeline exceeded bounded memory budget: delta=\(delta), peak=\(usage.ru_maxrss)")}
  let report:[String:Any]=["scope":"Native encrypted import/export of a synthetic 64 MiB video; excludes WebKit, real messenger accounts and battery measurements","bytes":64*1024*1024,"chunk_bytes":FileStore.block,"import_ms":(imported-start)*1000,"export_ms":(finished-imported)*1000,"retained_footprint_delta_bytes":delta,"max_resident_bytes":usage.ru_maxrss,"original_preserved":FileManager.default.fileExists(atPath:source.path)]
  print(String(decoding:try JSONSerialization.data(withJSONObject:report,options:[.prettyPrinted,.sortedKeys]),as:UTF8.self))
 }
}
