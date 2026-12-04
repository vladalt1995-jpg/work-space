import Foundation
import CryptoKit
final class RejectRedirects:NSObject,URLSessionTaskDelegate {
 func urlSession(_ session:URLSession,task:URLSessionTask,willPerformHTTPRedirection response:HTTPURLResponse,newRequest request:URLRequest,completionHandler:@escaping(URLRequest?)->Void){completionHandler(nil)}
}
@main struct PublishedReleaseTests {
 static func main()async {
  do {
   let root=URL(fileURLWithPath:CommandLine.arguments[1])
   let publicKey=Data(base64Encoded:try String(contentsOf:root.appendingPathComponent("Resources/update-public-key.txt"),encoding:.utf8).trimmingCharacters(in:.whitespacesAndNewlines))!
   let session=URLSession(configuration:.ephemeral,delegate:RejectRedirects(),delegateQueue:nil);defer{session.invalidateAndCancel()}
   let (feed,response)=try await session.data(from:URL(string:UpdateRules.feed)!)
   guard (response as? HTTPURLResponse)?.statusCode==200 else {throw UpdateFailure(message:"Published feed unavailable")}
   let release=try UpdateRules.manifest(feed,publicKey:publicKey)
   guard release.version=="1.4.9",release.build==149 else {throw UpdateFailure(message:"Unexpected published version")}
   let (archive,archiveResponse)=try await session.data(from:URL(string:release.url)!)
   guard (archiveResponse as? HTTPURLResponse)?.statusCode==200,archive.count==release.bytes,SHA256.hash(data:archive).map({String(format:"%02x",$0)}).joined()==release.sha256 else {throw UpdateFailure(message:"Downloaded package hash mismatch")}
   try UpdateRules.validateArchive(archive)
   let temp=FileManager.default.temporaryDirectory.appendingPathComponent("release-verification-"+UUID().uuidString);try FileManager.default.createDirectory(at:temp,withIntermediateDirectories:true);defer{try? FileManager.default.removeItem(at:temp)}
   let zip=temp.appendingPathComponent("release.zip");try archive.write(to:zip)
   let extracted=temp.appendingPathComponent("unpack");try FileManager.default.createDirectory(at:extracted,withIntermediateDirectories:true)
   let process=Process();process.executableURL=URL(fileURLWithPath:"/usr/bin/ditto");process.arguments=["-x","-k",zip.path,extracted.path];try process.run();process.waitUntilExit();guard process.terminationStatus==0 else {throw UpdateFailure(message:"Download extraction failed")}
   _ = try UpdateRules.verifyApp(extracted.appendingPathComponent("release-1.4.9/Work Space.app"),expected:release)
   print("PASS: live Firebase Hosting HTTPS feed, pinned Ed25519 signature, actual 1.4.9 download, SHA-256/size, safe ZIP paths, nested code signature and arm64 verified; no workspace or accounts accessed")
  }catch{fputs("FAIL: \(error.localizedDescription)\n",stderr);exit(1)}
 }
}
