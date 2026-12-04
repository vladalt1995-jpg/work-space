import Foundation
import AppKit
import CryptoKit

actor MemoryRelay:RelayBackend {
    var documents=[String:RelayDocument](),counter=0,writes=0,deletes=0
    var failure:String?
    func get(_ path:String)async throws->RelayDocument?{if path==failure{throw CloudFailure(message:"offline")};return documents[path]}
    func put(_ path:String,_ data:[String:Any])async throws{if path==failure{throw CloudFailure(message:"offline")};counter+=1;writes+=1;documents[path]=RelayDocument(data:data,version:String(counter))}
    func list(_ path:String)async throws->[(String,RelayDocument)]{documents.filter{key,_ in key.hasPrefix(path+"/") && !key.dropFirst(path.count+1).contains("/")}.map{(String($0.key.dropFirst(path.count+1)),$0.value)}}
    func delete(_ path:String)async throws {
        if path.contains("/parts/"){
            let root=String(path.components(separatedBy:"/parts/")[0]);let object=documents[root]!.data
            guard object["ready"] as? Bool==false,let targets=object["targets"] as? [String] else{throw CloudFailure(message:"still published")}
            for uid in targets {guard documents[root+"/requests/"+uid]==nil,documents[root+"/receipts/"+uid]?.data["generation"] as? String == documents["relayClients/"+uid]?.data["generation"] as? String else{throw CloudFailure(message:"not received")}}
        }
        documents.removeValue(forKey:path);deletes+=1
    }
    func fail(_ path:String?){failure=path}
    func countParts()->Int{documents.keys.filter{$0.contains("/parts/")}.count}
    func writeCount()->Int{writes}
}
@main struct FileRelayTests {
 static func check(_ result:Bool,_ label:String){if !result{fatalError(label)}}
 static func main()async throws {
    let root=FileManager.default.temporaryDirectory.appendingPathComponent("work-space-file-tests-"+UUID().uuidString)
    defer{try? FileManager.default.removeItem(at:root)}
    let key=SymmetricKey(size:.bits256),a=try Vault(directory:root.appendingPathComponent("a"),testKey:key),b=try Vault(directory:root.appendingPathComponent("b"),testKey:key)
    let filesA=try FileStore(vault:a,exportsDirectory:root.appendingPathComponent("exports-a")),filesB=try FileStore(vault:b,exportsDirectory:root.appendingPathComponent("exports-b"))
    let source=root.appendingPathComponent("Original.pdf"),original=Data("%PDF-1.7\noriginal file\n".utf8);try original.write(to:source)
    let record=try filesA.importURL(source),hash=record["sha256"] as! String
    check(try Data(contentsOf:source)==original,"source modified")
    let exported=try filesA.export(hash,name:"Original.pdf");check(try Data(contentsOf:exported)==original,"export recompressed")
    let ciphertext=try Data(contentsOf:filesA.location(hash));check(ciphertext.range(of:original)==nil,"plaintext on disk")
    let reopened=try FileStore(vault:a,exportsDirectory:root.appendingPathComponent("exports-a"));check(try reopened.data(hash,limit:1000)==original,"restart")
    let cancelled=try filesA.begin(name:"cancel.pdf",bytes:10);try filesA.append(cancelled,bytes:Data([1,2,3]));filesA.cancel(cancelled)
    do{_ = try filesA.finish(cancelled);fatalError("cancel accepted")}catch is CloudFailure{}
    for name in ["test.app","test.sh","test.exe"]{do{_ = try filesA.begin(name:name,bytes:10);fatalError("executable accepted")}catch is CloudFailure{}}
    let bad=root.appendingPathComponent("invalid.pdf");try Data("not PDF".utf8).write(to:bad)
    do{_ = try filesA.importURL(bad);fatalError("bad PDF accepted")}catch is CloudFailure{}
    let promise=OriginalFilePromise(store:filesA,hash:hash,name:"copy.pdf",queue:OperationQueue())
    let promiseURL=root.appendingPathComponent("promised.pdf")
    let provider=NSFilePromiseProvider(fileType:"com.adobe.pdf",delegate:promise)
    var promiseError:Error?;promise.filePromiseProvider(provider,writePromiseTo:promiseURL){promiseError=$0}
    check(promiseError==nil,"file promise failed");check(try Data(contentsOf:promiseURL)==original,"promise lost original")
    check(FileStore.safeName("../../escape.pdf").contains("/")==false,"unsafe export name")
    var big=Data(repeating:7,count:FileStore.block*3+7);big.replaceSubrange(4..<8,with:Data("ftyp".utf8))
    let bigURL=root.appendingPathComponent("Video.mp4");try big.write(to:bigURL);let video=try filesA.importURL(bigURL);check(video["originalBytes"] as? Int==big.count,"video size")
    let backend=MemoryRelay(),engineA=ScriptRelay(backend:backend,files:filesA,uid:"owner",generation:"A"),engineB=ScriptRelay(backend:backend,files:filesB,uid:"assistant",generation:"B")
    _ = try await engineA.register();_ = try await engineB.register()
    let text="Текст скрипта 📷",digest=FileStore.digest(Data(text.utf8)),empty=FileStore.digest(Data())
    let needs=try [["hash":digest,"kind":"text","name":"Script"],["hash":empty,"kind":"text","name":"Empty"],["hash":hash,"kind":"file","name":"Original.pdf"],["hash":video["sha256"]!,"kind":"file","name":"Video.mp4","bytes":big.count]].map{try RelayNeed($0)}
    let payloads:[[String:Any]]=[["hash":digest,"text":text],["hash":empty,"text":""]]
    let sent=try await engineA.exchange(needs:needs,payloads:payloads)
    check((sent["missing"] as? [String])?.isEmpty==true,"source missing")
    _ = try await engineA.acknowledge(sent["ackHashes"] as! [String]);let before=await backend.countParts();check(before>0,"deleted before receiver")
    let initial=try await engineB.exchange(needs:needs,payloads:[]);_ = try await engineB.acknowledge(initial["ackHashes"] as! [String])
    _ = try await engineA.exchange(needs:needs,payloads:payloads)
    let filesBefore=await backend.countParts();check(filesBefore>0,"original transfer was not queued after migration")
    await backend.fail("relayObjects/"+(video["sha256"] as! String)+"/parts/1")
    do{_ = try await engineB.exchange(needs:needs,payloads:[]);fatalError("offline accepted")}catch is CloudFailure{}
    check(await backend.countParts()==filesBefore,"offline deleted packets");check(!filesB.has(video["sha256"] as! String),"partial video published")
    await backend.fail(nil)
    _ = try await engineA.acknowledge(sent["ackHashes"] as! [String]);let readySource=try await engineA.exchange(needs:needs,payloads:payloads);_ = try await engineA.acknowledge(readySource["ackHashes"] as! [String])
    let received=try await engineB.exchange(needs:needs,payloads:[])
    check((received["values"] as? [String:String])?[digest]==text,"text mismatch")
    check(try filesB.data(video["sha256"] as! String,limit:big.count)==big,"video bytes mismatch")
    check(await backend.countParts()==filesBefore,"read alone deleted packets")
    _ = try b.write(JSONSerialization.data(withJSONObject:["cands":[],"sheets":[],"fot":[],"scripts":[["id":"s","text":text]]]))
    _ = try await engineB.acknowledge(received["ackHashes"] as! [String]);check(await backend.countParts()==0,"packets retained after both saved")
    let writes=await backend.writeCount();_ = try await engineA.exchange(needs:needs,payloads:payloads);check(await backend.writeCount()==writes,"unchanged payload reuploaded")
    let replacementVault=try Vault(directory:root.appendingPathComponent("replacement"),testKey:key),replacement=try FileStore(vault:replacementVault,exportsDirectory:root.appendingPathComponent("exports-c"))
    let engineNew=ScriptRelay(backend:backend,files:replacement,uid:"assistant",generation:"C");_ = try await engineNew.register()
    let waiting=try await engineNew.exchange(needs:needs,payloads:[]);check(!(waiting["missing"] as! [String]).isEmpty,"new installation did not request local originals")
    _ = try await engineA.exchange(needs:needs,payloads:payloads)
    let newText=try await engineNew.exchange(needs:needs,payloads:[]);_ = try await engineNew.acknowledge(newText["ackHashes"] as! [String]);_ = try await engineA.exchange(needs:needs,payloads:payloads)
    let restored=try await engineNew.exchange(needs:needs,payloads:[]);check((restored["missing"] as! [String]).isEmpty,"republication failed")
    _ = try await engineNew.acknowledge(restored["ackHashes"] as! [String]);check(await backend.countParts()==0,"replacement cleanup")
    print("PASS: encrypted block storage, exact originals, cancellation, restart, unsafe/corrupt file rejection, real file-promise writer; two-client relay, offline resume, durable receipts, deferred cleanup, deduplication, replacement-client recovery")
 }
}
