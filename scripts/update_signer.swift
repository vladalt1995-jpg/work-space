import Foundation
import CryptoKit
let args=CommandLine.arguments
let directory=FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/Work Space Build")
let privateURL=directory.appendingPathComponent("update-ed25519.key")
do {
 guard args.count>=3 else {throw NSError(domain:"Expected init|sign and paths",code:1)}
 try FileManager.default.createDirectory(at:directory,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
 let key:Curve25519.Signing.PrivateKey
 if FileManager.default.fileExists(atPath:privateURL.path){key=try Curve25519.Signing.PrivateKey(rawRepresentation:Data(contentsOf:privateURL))}
 else {
  guard args[1]=="init",!FileManager.default.fileExists(atPath:args[2]) else {throw NSError(domain:"Update signing key missing; restore it, do not generate a replacement",code:1)}
  key=Curve25519.Signing.PrivateKey();try key.rawRepresentation.write(to:privateURL,options:.atomic);try FileManager.default.setAttributes([.posixPermissions:0o600],ofItemAtPath:privateURL.path)
 }
 if args[1]=="init" {
  let publicText=key.publicKey.rawRepresentation.base64EncodedString()+"\n",output=URL(fileURLWithPath:args[2])
  if FileManager.default.fileExists(atPath:output.path),try String(contentsOf:output) != publicText {throw NSError(domain:"Pinned update key differs from the private key",code:1)}
  try publicText.write(to:output,atomically:true,encoding:.utf8)
 }else {
  guard args[1]=="sign",args.count==4 else {throw NSError(domain:"Expected sign payload output",code:1)}
  let payload=try Data(contentsOf:URL(fileURLWithPath:args[2])),signature=try key.signature(for:payload)
  try JSONSerialization.data(withJSONObject:["payload":payload.base64EncodedString(),"signature":signature.base64EncodedString()],options:[.sortedKeys]).write(to:URL(fileURLWithPath:args[3]),options:.atomic)
 }
 print("Update signing operation completed; private key remains outside the release.")
}catch {fputs("Update signing failed: \(error.localizedDescription)\n",stderr);exit(1)}
