import Foundation
import CryptoKit
@main struct StoragePerformance {
 static func main() throws {
  let bytes=try Data(contentsOf:URL(fileURLWithPath:CommandLine.arguments[1]))
  let root=FileManager.default.temporaryDirectory.appendingPathComponent("work-space-storage-perf-"+UUID().uuidString)
  defer{try? FileManager.default.removeItem(at:root)}
  let vault=try Vault(directory:root,testKey:SymmetricKey(size:.bits256))
  try vault.write(bytes);try vault.write(bytes)
  func bench(_ name:String,_ work:()throws->Void)throws->[String:Any]{
   var values=[Double]()
   for _ in 0..<20 {let start=ProcessInfo.processInfo.systemUptime;try work();values.append((ProcessInfo.processInfo.systemUptime-start)*1000)}
   values.sort();return ["name":name,"p50_ms":values[10],"p95_ms":values[19],"rounds":20]
  }
  let measurements=try [bench("validate",{_ = try DataCheck.validate(bytes)}),bench("encrypt_validate_atomic_write",{_ = try vault.write(bytes)}),bench("read_decrypt_validate",{_ = try vault.read()})]
  let report:[String:Any]=["bytes":bytes.count,"scope":"Swift native storage, temporary folder, source bytes in memory, synthetic key; live vault never modified","benchmarks":measurements]
  let json=try JSONSerialization.data(withJSONObject:report,options:[.prettyPrinted,.sortedKeys]);print(String(decoding:json,as:UTF8.self))
 }
}
