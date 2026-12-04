import Foundation
import CryptoKit
@main struct UpdateTests {
 static func main()throws {
  let key=Curve25519.Signing.PrivateKey()
  let info=ReleaseInfo(version:"1.0.3",build:103,minOS:"14.0",schema:1,bundleID:UpdateRules.bundleID,url:"https://work-space-c0455.web.app/updates/Work-Space-1.0.3-mac-arm64.zip",sha256:String(repeating:"a",count:64),bytes:1000,notes:"Проверка")
  let payload=try JSONEncoder().encode(info),signature=try key.signature(for:payload)
  let signed=try JSONEncoder().encode(SignedRelease(payload:payload.base64EncodedString(),signature:signature.base64EncodedString()))
  guard try UpdateRules.manifest(signed,publicKey:key.publicKey.rawRepresentation).build==103 else {fatalError("valid manifest")}
  do {_ = try UpdateRules.manifest(signed,publicKey:Curve25519.Signing.PrivateKey().publicKey.rawRepresentation);fatalError("wrong key")}catch{}
  let broken=try JSONEncoder().encode(SignedRelease(payload:Data("changed".utf8).base64EncodedString(),signature:signature.base64EncodedString()))
  do {_ = try UpdateRules.manifest(broken,publicKey:key.publicKey.rawRepresentation);fatalError("changed manifest")}catch{}
  guard try UpdateRules.newer("1.0.10",than:"1.0.2"),try !UpdateRules.newer("1.0.1",than:"1.0.2") else {fatalError("version compare")}
  guard UpdateInstallPrep.deferUntilWindowed(isFullscreen:true),!UpdateInstallPrep.deferUntilWindowed(isFullscreen:false) else {fatalError("fullscreen install gate")}
  for text in ["1.2","1.0.2;rm","-1.0.2","1.0.2.3"] {do {_ = try UpdateRules.version(text);fatalError("invalid version")}catch{}}
  for url in ["http://work-space-c0455.web.app/a.zip","https://evil.test/a.zip","https://work-space-c0455.web.app.evil.test/a.zip","https://user@work-space-c0455.web.app/a.zip"] {guard !UpdateRules.allowed(URL(string:url)!) else {fatalError("unsafe host")}}
  for path in CommandLine.arguments.dropFirst(){let data=try Data(contentsOf:URL(fileURLWithPath:path));if path.contains("unsafe"){do{try UpdateRules.validateArchive(data);fatalError("unsafe archive")}catch{}}else{try UpdateRules.validateArchive(data)}}
  print("PASS: signed manifest, wrong-key/tampering rejection, version ordering, HTTPS/host pinning, archive validation")
 }
}
