import Foundation

struct RelayDocument {let data:[String:Any];let version:String}
protocol RelayBackend {
    func get(_ path:String)async throws->RelayDocument?
    func put(_ path:String,_ data:[String:Any])async throws
    func delete(_ path:String)async throws
    func list(_ path:String)async throws->[(String,RelayDocument)]
    func offers()async throws->[(String,RelayDocument)]
}
extension RelayBackend {func offers()async throws->[(String,RelayDocument)]{try await list("relayObjects").filter{$0.1.data["cleaned"] as? Bool != true}}}
final class FirebaseRelayBackend:RelayBackend {
    let cloud:CloudStore
    init(_ cloud:CloudStore){self.cloud=cloud}
    static func encode(_ value:Any)->[String:Any]{
        if let value=value as? String{return ["stringValue":value]}
        if let value=value as? [String:Any]{return ["mapValue":["fields":value.mapValues(encode)]]}
        if let value=value as? [Any]{return ["arrayValue":["values":value.map(encode)]]}
        if let value=value as? NSNumber{if CFGetTypeID(value)==CFBooleanGetTypeID(){return ["booleanValue":value.boolValue]};return ["integerValue":value.stringValue]}
        return ["nullValue":NSNull()]
    }
    static func decode(_ value:[String:Any])->Any {
        if let v=value["stringValue"]{return v};if let v=value["booleanValue"]{return v};if let v=value["integerValue"] as? String{return Int(v) ?? 0}
        if let v=value["mapValue"] as? [String:Any],let fields=v["fields"] as? [String:[String:Any]]{return fields.mapValues(decode)}
        if let v=value["arrayValue"] as? [String:Any]{return (v["values"] as? [[String:Any]] ?? []).map(decode)};return NSNull()
    }
    func endpoint(_ path:String)throws->String{guard let config=cloud.config,path.range(of:"^[A-Za-z0-9_./-]+$",options:.regularExpression) != nil,!path.contains("..") else{throw CloudFailure(message:"Некорректный адрес обмена.")};return config.endpoint+"/"+path}
    func get(_ path:String)async throws->RelayDocument?{let response=try await cloud.request(endpoint(path),bearer:cloud.token());if response.0==404{return nil};let data=try cloud.accepted(response);return RelayDocument(data:(data["fields"] as? [String:[String:Any]] ?? [:]).mapValues(Self.decode),version:data["updateTime"] as? String ?? "")}
    func put(_ path:String,_ data:[String:Any])async throws{guard let c=cloud.config else{throw CloudFailure(message:"Нет облака.")};_ = try endpoint(path);let write:[String:Any]=["update":["name":c.document+"/"+path,"fields":data.mapValues(Self.encode)]];_ = try cloud.accepted(try await cloud.request("https://firestore.googleapis.com/v1/projects/\(c.projectId)/databases/(default)/documents:commit",method:"POST",body:["writes":[write]],bearer:cloud.token()))}
    func delete(_ path:String)async throws{guard let c=cloud.config else{throw CloudFailure(message:"Нет облака.")};_ = try endpoint(path);let write:[String:Any]=["delete":c.document+"/"+path];_ = try cloud.accepted(try await cloud.request("https://firestore.googleapis.com/v1/projects/\(c.projectId)/databases/(default)/documents:commit",method:"POST",body:["writes":[write]],bearer:cloud.token()))}
    func offers()async throws->[(String,RelayDocument)]{
        guard let c=cloud.config else{throw CloudFailure(message:"Нет облака.")}
        let query:[String:Any]=["structuredQuery":["from":[["collectionId":"relayObjects"]],"where":["fieldFilter":["field":["fieldPath":"cleaned"],"op":"EQUAL","value":["booleanValue":false]]],"limit":1000]]
        let response=try cloud.accepted(try await cloud.request(c.endpoint+":runQuery",method:"POST",body:query,bearer:cloud.token()))
        return (response["results"] as? [[String:Any]] ?? []).compactMap{row in guard let doc=row["document"] as? [String:Any],let name=doc["name"] as? String else{return nil};return (String(name.split(separator:"/").last!),RelayDocument(data:(doc["fields"] as? [String:[String:Any]] ?? [:]).mapValues(Self.decode),version:doc["updateTime"] as? String ?? ""))}
    }
    func list(_ path:String)async throws->[(String,RelayDocument)]{var result=[(String,RelayDocument)](),page="";repeat{let suffix=page.isEmpty ? "":"&pageToken="+(page.addingPercentEncoding(withAllowedCharacters:CharacterSet.alphanumerics.union(CharacterSet(charactersIn:"-._~"))) ?? "");let data=try cloud.accepted(try await cloud.request(endpoint(path)+"?pageSize=100"+suffix,bearer:cloud.token()));for doc in data["documents"] as? [[String:Any]] ?? [] {guard let name=doc["name"] as? String else{continue};result.append((String(name.split(separator:"/").last!),RelayDocument(data:(doc["fields"] as? [String:[String:Any]] ?? [:]).mapValues(Self.decode),version:doc["updateTime"] as? String ?? "")))};page=data["nextPageToken"] as? String ?? "";guard result.count<=10000 else{throw CloudFailure(message:"Слишком большой список обмена.")}}while !page.isEmpty;return result}
}
import CoreFoundation
struct RelayNeed {
    let hash:String,kind:String,name:String
    let bytes:Int?
    init(_ data:[String:Any])throws{guard let hash=data["hash"] as? String,FileStore.validHash(hash),let kind=data["kind"] as? String,["text","preview","file"].contains(kind) else{throw CloudFailure(message:"Повреждён индекс скриптов.")};self.hash=hash;self.kind=kind;var label=data["name"] as? String ?? "Файл";while label.utf8.count>512{label.removeLast()};name=label;bytes=data["bytes"] as? Int}
}
final class ScriptRelay {
    let backend:RelayBackend,files:FileStore,uid:String,generation:String
    init(backend:RelayBackend,files:FileStore,uid:String,generation:String){self.backend=backend;self.files=files;self.uid=uid;self.generation=generation}
    func register()async throws->[(String,RelayDocument)] {
        let path="relayClients/"+uid
        let previous=try await backend.get(path)
        if previous?.data["generation"] as? String != generation || previous?.data["build"] as? Int != 135 {try await backend.put(path,["uid":uid,"generation":generation,"build":135,"ready":false])}
        return try await backend.list("relayClients")
    }
    func prime(_ payloads:[[String:Any]])throws{
        guard payloads.count<=10000 else{throw CloudFailure(message:"Слишком много объектов обмена.")}
        for payload in payloads {guard let hash=payload["hash"] as? String,let text=payload["text"] as? String,text.utf8.count<=5*1024*1024,FileStore.digest(Data(text.utf8))==hash else{throw CloudFailure(message:"Некорректное содержимое скрипта.")};if !files.has(hash){_ = try files.put(Data(text.utf8))}}
    }
    static func fingerprint(_ clients:[(String,RelayDocument)])->String{
        let values=clients.sorted{$0.0<$1.0}.map{["uid":$0.0,"generation":$0.1.data["generation"] as? String ?? "","request":$0.1.data["requestRevision"] as? String ?? "","receipt":$0.1.data["receiptRevision"] as? String ?? "","ready":$0.1.data["ready"] as? Bool ?? false] as [String:Any]}
        return FileStore.digest((try? JSONSerialization.data(withJSONObject:values,options:.sortedKeys)) ?? Data())
    }
    func probe()async throws->[String:Any]{let clients=try await backend.list("relayClients");return ["fingerprint":Self.fingerprint(clients)]}
    func validReceipt(_ hash:String,client:(String,RelayDocument))async throws->Bool{let receipt=try await backend.get("relayObjects/"+hash+"/receipts/"+client.0);return receipt?.data["generation"] as? String == client.1.data["generation"] as? String}
    func requested(_ hash:String,clients:[(String,RelayDocument)])async throws->Bool{for client in clients {if try await backend.get("relayObjects/"+hash+"/requests/"+client.0) != nil{return true}};return false}
    func upload(_ need:RelayNeed,clients:[(String,RelayDocument)],known:RelayDocument?=nil)async throws->Bool {
        guard files.has(need.hash) else{return false}
        let path="relayObjects/"+need.hash;let existing:RelayDocument?;if let known=known{existing=known}else{existing=try await backend.get(path)}
        let targets=clients.map{$0.0}.sorted()
        if let existing=existing {
            guard existing.data["targets"] as? [String]==targets else{throw CloudFailure(message:"Изменился состав клиентов обмена.")}
            if existing.data["ready"] as? Bool==true{return true}
            var done=true;for client in clients {if try await !validReceipt(need.hash,client:client){done=false}}
            let waiting=try await requested(need.hash,clients:clients);if done && !waiting{return true}
        }
        let size=try files.size(need.hash),count=max(1,(size+FileStore.block-1)/FileStore.block)
        let descriptor:[String:Any]=["targets":targets,"bytes":size,"parts":count,"kind":existing?.data["kind"] ?? need.kind,"name":existing?.data["name"] ?? need.name,"ready":false,"cleaned":false]
        try await backend.put(path,descriptor)
        let stream=try files.reader(need.hash);var index=0
        while let data=try stream.next(){let partPath=path+"/parts/"+String(index),encoded=data.base64EncodedString();if let part=try await backend.get(partPath){guard part.data["payload"] as? String==encoded else{throw CloudFailure(message:"Повреждена часть передачи.")}}else{try await backend.put(partPath,["payload":encoded])};index+=1}
        if size==0 {try await backend.put(path+"/parts/0",["payload":""])}
        var ready=descriptor;ready["ready"]=true;try await backend.put(path,ready);return true
    }
    func receive(_ hash:String,_ descriptor:RelayDocument)async throws {
        guard !files.has(hash) else{return}
        guard descriptor.data["ready"] as? Bool==true,let bytes=descriptor.data["bytes"] as? Int,bytes>=0,bytes<=FileStore.maxBytes,let count=descriptor.data["parts"] as? Int,count==max(1,(bytes+FileStore.block-1)/FileStore.block) else{throw CloudFailure(message:"Файл ещё не подготовлен отправителем.")}
        let job=try files.begin(name:"relay.payload",bytes:bytes,validateName:false)
        do {for index in 0..<count {guard let part=try await backend.get("relayObjects/"+hash+"/parts/"+String(index)),let encoded=part.data["payload"] as? String,encoded.count<=400000,let data=Data(base64Encoded:encoded),data.count<=FileStore.block else{throw CloudFailure(message:"Передача прервана; повторим после подключения отправителя.")};if !data.isEmpty{try files.append(job,bytes:data)}};_ = try files.finish(job,expectedHash:hash,validate:false)}catch{files.cancel(job);throw error}
    }
    func exchange(needs:[RelayNeed],payloads:[[String:Any]])async throws->[String:Any] {
        try prime(payloads);let clients=try await register();guard clients.count==2,clients.allSatisfy({($0.1.data["build"] as? Int ?? 0)>=135}) else{throw CloudFailure(message:"Обновите оба Mac до 1.3.5 и войдите под двумя отдельными аккаунтами. Откройте настройки общей базы на каждом Mac.")}
        var unique=[String:RelayNeed]();for need in needs{unique[need.hash]=need}
        let offeredBefore=try await backend.offers();var acknowledgements=Set<String>()
        var queuedBytes=offeredBefore.filter{$0.1.data["cleaned"] as? Bool != true}.reduce(0){$0+($1.1.data["bytes"] as? Int ?? 0)}
        var deferred=0
        let bothMigrated=clients.allSatisfy{$0.1.data["ready"] as? Bool==true}
        for need in unique.values.sorted(by:{$0.kind == "file" && $1.kind != "file" ? false:$0.kind != "file" && $1.kind == "file" ? true:$0.hash < $1.hash}) {
            if need.kind=="file" {
                let existingDoc=try await backend.get("relayObjects/"+need.hash)
                if !bothMigrated{deferred+=1;if existingDoc != nil && files.has(need.hash){acknowledgements.insert(need.hash)};continue}
                let existing=existingDoc.map{(need.hash,$0)}
                if existing?.1.data["cleaned"] as? Bool==true {
                    var complete=true;for client in clients{if try await !validReceipt(need.hash,client:client){complete=false}}
                    let neededAgain=try await requested(need.hash,clients:clients);if complete && !neededAgain{acknowledgements.insert(need.hash);continue}
                }
                let proposed:Int;if let bytes=need.bytes{proposed=bytes}else{proposed=files.has(need.hash) ? try files.size(need.hash):0}
                if existing==nil || existing?.1.data["cleaned"] as? Bool==true {
                    guard queuedBytes+proposed<=FileStore.maxBytes else{deferred+=1;continue};queuedBytes+=proposed
                }
            }
            if try await upload(need,clients:clients){acknowledgements.insert(need.hash)}
        }
        // Receive outstanding older offers as well; their encrypted cache is durable
        // even if the sender edited/deleted the corresponding script meanwhile.
        let offered=try await backend.offers()
        for (hash,object) in offered where object.data["ready"] as? Bool==true && !files.has(hash){try await receive(hash,object)}
        var values=[String:String](),missing=[String](),requestedNew=false
        for need in unique.values {
            if !files.has(need.hash){let requestPath="relayObjects/"+need.hash+"/requests/"+uid;if try await backend.get(requestPath)?.data["generation"] as? String != generation{try await backend.put(requestPath,["generation":generation]);requestedNew=true};if let object=try await backend.get("relayObjects/"+need.hash),object.data["ready"] as? Bool==true {try await receive(need.hash,object)}}
            if files.has(need.hash){if need.kind != "file"{guard let value=String(data:try files.data(need.hash,limit:5*1024*1024),encoding:.utf8) else{throw CloudFailure(message:"Повреждён текст скрипта.")};values[need.hash]=value}}else{missing.append(need.hash)}
        }
        if requestedNew,let current=try await backend.get("relayClients/"+uid){var next=current.data;next["requestRevision"]=UUID().uuidString;try await backend.put("relayClients/"+uid,next)}
        var outstanding=0
        for need in unique.values {guard let object=offered.first(where:{$0.0==need.hash}) else{outstanding+=1;continue};if object.1.data["cleaned"] as? Bool != true{outstanding+=1}}
        return ["values":values,"missing":missing,"clients":clients.count,"outstanding":outstanding,"deferred":deferred,"ackHashes":Array(Set(offered.map{$0.0}.filter{files.has($0)}).union(acknowledgements))]
    }
    // Called only after the workspace and its checkpoint are saved durably on this Mac.
    func acknowledge(_ hashes:[String])async throws->[String:Any]{
        let clients=try await register();guard clients.count==2 else{throw CloudFailure(message:"Нужны два клиента.")}
        var touched=false
        for hash in Set(hashes){guard FileStore.validHash(hash),files.has(hash) else{throw CloudFailure(message:"Нельзя подтвердить несохранённый файл.")};let path="relayObjects/"+hash;if try await backend.get(path+"/receipts/"+uid)?.data["generation"] as? String != generation{try await backend.put(path+"/receipts/"+uid,["generation":generation]);touched=true};if try await backend.get(path+"/requests/"+uid) != nil{try await backend.delete(path+"/requests/"+uid);touched=true}}
        var removed=0,pending=0
        for hash in Set(hashes){let path="relayObjects/"+hash;guard let object=try await backend.get(path),object.data["cleaned"] as? Bool != true else{continue};var all=true;for client in clients{if try await !validReceipt(hash,client:client){all=false}};let waiting=try await requested(hash,clients:clients);if !all || waiting{pending+=1;continue}
            let parts=object.data["parts"] as? Int ?? 0;guard parts>0,parts<=2048 else{throw CloudFailure(message:"Некорректное число частей.")}
            // First close publication. Requests appearing concurrently prevent part deletion in Rules.
            var closed=object.data;closed["ready"]=false;try await backend.put(path,closed)
            for index in 0..<parts{try await backend.delete(path+"/parts/"+String(index));removed+=1};closed["cleaned"]=true;try await backend.put(path,closed)
        }
        if let client=try await backend.get("relayClients/"+uid),client.data["ready"] as? Bool != true || touched || removed>0 {var data=client.data;data["ready"]=true;data["receiptRevision"]=UUID().uuidString;try await backend.put("relayClients/"+uid,data)}
        return ["removedParts":removed,"pending":pending,"fingerprint":Self.fingerprint(try await backend.list("relayClients"))]
    }
}
extension CloudStore {
    func relay(files:FileStore)async throws->ScriptRelay {
        guard let config=config else{throw CloudFailure(message:"Нет подключения Firebase.")}
        let bearer=try await token();var accountUID=authenticatedUID
        if accountUID==nil {
            let account=try accepted(try await request("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key="+config.apiKey,method:"POST",body:["idToken":bearer]))
            accountUID=(account["users"] as? [[String:Any]])?.first?["localId"] as? String;authenticatedUID=accountUID
        }
        guard let uid=accountUID,uid.range(of:"^[A-Za-z0-9_-]{1,128}$",options:.regularExpression) != nil else{throw CloudFailure(message:"Google не подтвердил клиента.")}
        let generation=defaults.string(forKey:"scriptRelayInstallation") ?? UUID().uuidString;defaults.set(generation,forKey:"scriptRelayInstallation")
        return ScriptRelay(backend:FirebaseRelayBackend(self),files:files,uid:uid,generation:generation)
    }
}
extension CloudStore {
    // Only retired snapshot chunks can be removed, and only after both clients have
    // migrated. Rules recheck the current pointer, protecting concurrent publishers.
    func cleanupRelaySnapshots()async throws->Int {
        guard let c=config else{return 0};let bearer=try await token()
        let response=try await request(c.endpoint+"/state/current",bearer:bearer)
        guard response.0==200,let fields=response.1["fields"] as? [String:Any],(fields["minBuild"] as? [String:String])?["integerValue"]=="135" else{return 0}
        let active=Set((((fields["chunks"] as? [String:Any])?["arrayValue"] as? [String:Any])?["values"] as? [[String:String]] ?? []).compactMap{$0["stringValue"]})
        var count=0,pageToken=""
        repeat {
            let suffix=pageToken.isEmpty ? "":"&pageToken="+(pageToken.addingPercentEncoding(withAllowedCharacters:CharacterSet.alphanumerics.union(CharacterSet(charactersIn:"-._~"))) ?? "")
            let page=try await request(c.endpoint+"/chunks?pageSize=100&mask.fieldPaths=unused"+suffix,bearer:bearer)
            if page.0==403{return count};let list=try accepted(page)
            for document in list["documents"] as? [[String:Any]] ?? [] {
                guard count<50 else{return count}
                guard let name=document["name"] as? String,let hash=name.split(separator:"/").last.map(String.init),FileStore.validHash(hash),!active.contains(hash) else{continue}
                let outcome=try await request("https://firestore.googleapis.com/v1/projects/\(c.projectId)/databases/(default)/documents:commit",method:"POST",body:["writes":[["delete":c.document+"/chunks/"+hash]]],bearer:bearer)
                if outcome.0==403{return count};_ = try accepted(outcome);count+=1
            }
            pageToken=list["nextPageToken"] as? String ?? ""
        }while !pageToken.isEmpty && count<50
        return count
    }
}
