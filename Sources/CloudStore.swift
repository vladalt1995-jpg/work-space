import Foundation
import Security
import CryptoKit

// No Firebase admin credentials or remote script execution. All access uses user ID tokens and Security Rules.
struct CloudFailure: LocalizedError {
    let message: String
    var errorDescription:String? { message }
}
struct CloudConfig: Codable, Equatable {
    let projectId:String
    let apiKey:String
    let workspace:String
    func validate() throws {
        guard projectId.range(of:"^[a-z][a-z0-9-]{4,28}[a-z0-9]$",options:.regularExpression) != nil,
              apiKey.range(of:"^[A-Za-z0-9_-]{20,200}$",options:.regularExpression) != nil,
              workspace.range(of:"^[a-zA-Z0-9_-]{1,64}$",options:.regularExpression) != nil else {throw CloudFailure(message:"Проверьте projectId, apiKey и код пространства.")}
    }
    var identity:String {projectId+":"+workspace}
    var document:String {"projects/\(projectId)/databases/(default)/documents/workspaces/\(workspace)"}
    var endpoint:String {"https://firestore.googleapis.com/v1/"+document}
}
final class NoCloudRedirects:NSObject, URLSessionTaskDelegate {
    func urlSession(_ session:URLSession,task:URLSessionTask,willPerformHTTPRedirection response:HTTPURLResponse,newRequest request:URLRequest,completionHandler:@escaping(URLRequest?)->Void){completionHandler(nil)}
}
final class CloudStore {
    let vault:Vault
    let defaults:UserDefaults
    private let delegate=NoCloudRedirects()
    private lazy var session:URLSession = {
        let c=URLSessionConfiguration.ephemeral;c.timeoutIntervalForRequest=25;c.timeoutIntervalForResource=120;c.httpCookieStorage=nil;c.urlCache=nil
        return URLSession(configuration:c,delegate:delegate,delegateQueue:nil)
    }()
    var authenticatedUID:String?
    private var idToken:String?
    private var expiry=Date.distantPast
    private var refresh:String?
    private var email:String?
    var config:CloudConfig?
    init(vault:Vault,defaults:UserDefaults = .standard){
        self.vault=vault;self.defaults=defaults
        if let data=defaults.data(forKey:"cloud.config"),let c=try? JSONDecoder().decode(CloudConfig.self,from:data),(try? c.validate()) != nil {config=c}
    }
    var stateURL:URL {vault.directory.appendingPathComponent("cloud-state.wpvault")}
    func status()->[String:Any]{
        var result:[String:Any]=["configured":config != nil,"signedIn":refresh != nil,"email":email ?? ""]
        if let c=config {result["projectId"]=c.projectId;result["workspace"]=c.workspace;result["firebaseConfig"]=["projectId":c.projectId,"apiKey":c.apiKey]}
        return result
    }
    func configure(_ c:CloudConfig)throws {
        try c.validate()
        if config != c {
            // Never reuse a baseline or session against another workspace/project.
            if let previous=config {try removeCredential(previous)}
            config=c;refresh=nil;idToken=nil;authenticatedUID=nil;email=nil;expiry = .distantPast
            defaults.set(try JSONEncoder().encode(c),forKey:"cloud.config")
        }
    }
    private func keyQuery(_ c:CloudConfig)->[String:Any]{[kSecClass as String:kSecClassGenericPassword,kSecAttrService as String:"local.workplatform.cloud.v1",kSecAttrAccount as String:c.identity]}
    private func credential(_ c:CloudConfig)throws->[String:String]? {
        var query=keyQuery(c);query[kSecReturnData as String]=true;query[kSecMatchLimit as String]=kSecMatchLimitOne
        var value:CFTypeRef?;let code=SecItemCopyMatching(query as CFDictionary,&value)
        if code==errSecItemNotFound{return nil}
        guard code==errSecSuccess,let data=value as? Data,let result=try JSONSerialization.jsonObject(with:data) as? [String:String] else {throw CloudFailure(message:"Не удалось прочитать вход из связки ключей.")}
        return result
    }
    private func storeCredential(_ c:CloudConfig,token:String,email:String)throws {
        let data=try JSONSerialization.data(withJSONObject:["refresh":token,"email":email])
        let query=keyQuery(c)
        let code=SecItemUpdate(query as CFDictionary,[kSecValueData as String:data] as CFDictionary)
        if code==errSecItemNotFound {
            var add=query;add[kSecValueData as String]=data;add[kSecAttrAccessible as String]=kSecAttrAccessibleWhenUnlockedThisDeviceOnly
            let status=SecItemAdd(add as CFDictionary,nil);guard status==errSecSuccess else {throw CloudFailure(message:"Не удалось сохранить вход в связке ключей.")}
        }else if code != errSecSuccess {throw CloudFailure(message:"Не удалось обновить вход в связке ключей.")}
    }
    private func removeCredential(_ c:CloudConfig)throws {let s=SecItemDelete(keyQuery(c) as CFDictionary);guard s==errSecSuccess||s==errSecItemNotFound else {throw CloudFailure(message:"Не удалось удалить сохранённый вход.")}}
    func restore()throws {if let c=config,refresh==nil,let item=try credential(c){refresh=item["refresh"];email=item["email"]}}
    func signOut()throws {if let c=config {try removeCredential(c)};idToken=nil;authenticatedUID=nil;refresh=nil;email=nil;expiry = .distantPast}
    func request(_ url:String,method:String="GET",body:[String:Any]?=nil,bearer:String?=nil,form:Data?=nil) async throws -> (Int,[String:Any]) {
        guard let u=URL(string:url),u.scheme=="https",["firestore.googleapis.com","identitytoolkit.googleapis.com","securetoken.googleapis.com"].contains(u.host ?? "") else {throw CloudFailure(message:"Недопустимый адрес облака.")}
        var r=URLRequest(url:u);r.httpMethod=method;r.setValue("no-store",forHTTPHeaderField:"Cache-Control")
        if let bearer=bearer {r.setValue("Bearer "+bearer,forHTTPHeaderField:"Authorization")}
        if let body=body {r.httpBody=try JSONSerialization.data(withJSONObject:body);r.setValue("application/json",forHTTPHeaderField:"Content-Type")}
        if let form=form {r.httpBody=form;r.setValue("application/x-www-form-urlencoded",forHTTPHeaderField:"Content-Type")}
        let (bytes,response)=try await session.data(for:r)
        guard bytes.count<=65*1024*1024,let http=response as? HTTPURLResponse,let object=try? JSONSerialization.jsonObject(with:bytes) else {throw CloudFailure(message:"Облако вернуло некорректный ответ.")}
        return (http.statusCode,(object as? [String:Any]) ?? ["results":object as? [[String:Any]] ?? []])
    }
    // Display only fixed explanations and bounded symbolic codes, never raw server text or tokens.
    static func failureMessage(http:Int,body:[String:Any],operation:String)->String {
        let error=body["error"] as? [String:Any] ?? [:]
        let valid:(String)->Bool={$0.range(of:"^[A-Z][A-Z0-9_]{0,80}$",options:.regularExpression) != nil}
        let status=(error["status"] as? String).flatMap{valid($0) ? $0:nil}
        let details=error["details"] as? [[String:Any]] ?? []
        let reason=details.compactMap{$0["reason"] as? String}.first(where:valid)
        let explanation:String
        switch reason {
        case "SERVICE_DISABLED":explanation="API Google отключён. Включите API службы, указанной в настройках проекта."
        case "API_KEY_SERVICE_BLOCKED", "API_KEY_HTTP_REFERRER_BLOCKED", "API_KEY_IP_ADDRESS_BLOCKED", "API_KEY_ANDROID_APP_BLOCKED", "API_KEY_IOS_APP_BLOCKED":explanation="Ограничения API-ключа блокируют приложение. Проверьте ограничения ключа в Google Cloud."
        case "API_KEY_INVALID":explanation="API-ключ проекта не принят Google. Проверьте firebaseConfig."
        case "APP_CHECK_TOKEN_INVALID", "APP_CHECK_TOKEN_REQUIRED":explanation="Firebase требует App Check, который эта версия приложения не поддерживает."
        default:
            switch http {
            case 401:explanation="Вход истёк. Войдите в облако заново."
            case 403:explanation="Firebase запретил запрос. Проверьте точный путь участника, опубликованные правила и App Check."
            case 409,412:explanation="База обновлена на другом Mac. Повторите синхронизацию."
            case 429:explanation="Достигнут лимит облака. Локальные изменения сохранены."
            default:explanation="Облако не выполнило запрос. Локальные данные сохранены."
            }
        }
        return operation+": "+explanation+" [HTTP \(http)"+[status,reason].compactMap{$0}.map{" · "+$0}.joined()+"]"
    }
    private func identityContext()->String {
        guard let token=idToken else {return ""}
        let parts=token.split(separator:".");guard parts.count==3 else {return ""}
        var base=String(parts[1]).replacingOccurrences(of:"-",with:"+").replacingOccurrences(of:"_",with:"/")
        base+=String(repeating:"=",count:(4-base.count%4)%4)
        guard let bytes=Data(base64Encoded:base),let payload=(try? JSONSerialization.jsonObject(with:bytes)) as? [String:Any],let uid=payload["sub"] as? String,uid.range(of:"^[A-Za-z0-9_-]{1,128}$",options:.regularExpression) != nil,let c=config else {return ""}
        // Token claims are used for a diagnostic label only, never for an authorization decision.
        return " Участник: workspaces/"+c.workspace+"/members/"+uid+"."
    }
    func accepted(_ response:(Int,[String:Any]),operation:String="Обращение к Firebase")throws->[String:Any] {
        guard (200..<300).contains(response.0) else {
            let context=response.0==403 ? identityContext():""
            if response.0==401 {idToken=nil;expiry = .distantPast}
            throw CloudFailure(message:Self.failureMessage(http:response.0,body:response.1,operation:operation)+context)
        };return response.1
    }
    func diagnose()async throws->[String:Any] {
        guard let c=config else {throw CloudFailure(message:"Облако не настроено.")}
        let bearer=try await token()
        let account=try accepted(try await request("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key="+c.apiKey,method:"POST",body:["idToken":bearer]),operation:"Проверка учётной записи")
        guard let users=account["users"] as? [[String:Any]],let uid=users.first?["localId"] as? String,uid.range(of:"^[A-Za-z0-9_-]{1,128}$",options:.regularExpression) != nil else {throw CloudFailure(message:"Google не подтвердил идентификатор пользователя.")}
        let path="workspaces/"+c.workspace+"/members/"+uid
        let response=try await request(c.endpoint+"/state/current",bearer:bearer)
        let result:String
        if response.0==200 {result="Чтение общей базы разрешено. Запись этой проверкой не выполнялась."}
        else if response.0==404 {result="Google не нашёл общую базу (HTTP 404). Проверьте базу (default); если она создана, нажмите «Синхронизировать» для первой публикации."}
        else {result=Self.failureMessage(http:response.0,body:response.1,operation:"Чтение workspaces/"+c.workspace+"/state/current")}
        return ["report":"Work Space · диагностика подключения\nПроект: "+c.projectId+"\nБаза: (default)\nUID подтверждён Google: "+uid+"\nДокумент участника: "+path+"\n"+result+"\nПроверка не изменяет рабочие данные и правила доступа."]
    }
    func signIn(email:String,password:String) async throws {
        guard let c=config,!email.isEmpty,!password.isEmpty else {throw CloudFailure(message:"Укажите настройки облака, почту и пароль.")}
        let raw=try await request("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key="+c.apiKey,method:"POST",body:["email":email,"password":password,"returnSecureToken":true])
        guard raw.0==200 else {throw CloudFailure(message:"Не удалось войти. Проверьте почту, пароль и включённый Email/Password в Firebase.")}
        let r=raw.1
        guard let token=r["idToken"] as? String,let next=r["refreshToken"] as? String,let mail=r["email"] as? String else {throw CloudFailure(message:"Некорректный ответ службы входа.")}
        try storeCredential(c,token:next,email:mail);authenticatedUID=r["localId"] as? String;idToken=token;refresh=next;self.email=mail;expiry=Date().addingTimeInterval(3300)
    }
    func token()async throws ->String {
        guard let c=config else {throw CloudFailure(message:"Сначала подключите Firebase.")}
        try restore()
        if let id=idToken,expiry>Date(){return id}
        guard let refresh=refresh else {throw CloudFailure(message:"Войдите в общую базу.")}
        var encoded=URLComponents();encoded.queryItems=[URLQueryItem(name:"grant_type",value:"refresh_token"),URLQueryItem(name:"refresh_token",value:refresh)]
        let form=Data((encoded.percentEncodedQuery ?? "").replacingOccurrences(of:"+",with:"%2B").utf8)
        let r=try accepted(try await request("https://securetoken.googleapis.com/v1/token?key="+c.apiKey,method:"POST",form:form),operation:"Обновление входа")
        guard let id=r["id_token"] as? String,let next=r["refresh_token"] as? String else {throw CloudFailure(message:"Не удалось обновить вход.")}
        try storeCredential(c,token:next,email:email ?? "");self.refresh=next;authenticatedUID=r["user_id"] as? String;idToken=id;expiry=Date().addingTimeInterval(3300);return id
    }
    // Fixed sized chunks avoid Firestore's 1 MiB document limit. A single pointer is the publication boundary.
    static func chunks(_ text:String)throws->([String],[String:String],String) {
        let data=Data(text.utf8);_ = try DataCheck.validate(data)
        guard data.count<=30*1024*1024 else {throw CloudFailure(message:"База больше лимита первого облачного релиза (30 МБ). Локальная работа доступна.")}
        var ids=[String](),parts=[String:String]()
        for offset in stride(from:0,to:data.count,by:300_000){let chunk=data.subdata(in:offset..<min(offset+300_000,data.count));let id=SHA256.hash(data:chunk).map{String(format:"%02x",$0)}.joined();ids.append(id);parts[id]=chunk.base64EncodedString()}
        return (ids,parts,SHA256.hash(data:data).map{String(format:"%02x",$0)}.joined())
    }
    static func assemble(ids:[String],parts:[String:String],digest:String)throws->String {
        guard !ids.isEmpty,ids.count<=110,ids.allSatisfy({$0.range(of:"^[a-f0-9]{64}$",options:.regularExpression) != nil}) else {throw CloudFailure(message:"Повреждён список частей облачной базы.")}
        var bytes=Data()
        for id in ids {guard let value=parts[id],let data=Data(base64Encoded:value),data.count<=300_000,SHA256.hash(data:data).map({String(format:"%02x",$0)}).joined()==id else {throw CloudFailure(message:"Не совпадает контрольная сумма части базы.")};bytes.append(data)}
        guard SHA256.hash(data:bytes).map({String(format:"%02x",$0)}).joined()==digest,let text=String(data:bytes,encoding:.utf8) else {throw CloudFailure(message:"Не совпадает контрольная сумма облачной базы.")}
        _ = try DataCheck.validate(bytes);return text
    }
    func pull(known:String?,retry:Int=0)async throws->[String:Any] {
        guard let c=config else {throw CloudFailure(message:"Облако не настроено.")}
        let bearer=try await token(),response=try await request(c.endpoint+"/state/current",bearer:bearer)
        if response.0==404{return ["exists":false]}
        let r=try accepted(response,operation:"Чтение версии общей базы")
        guard let version=r["updateTime"] as? String,let fields=r["fields"] as? [String:Any],(fields["schema"] as? [String:Any])?["integerValue"] as? String=="1" else {throw CloudFailure(message:"Неподдерживаемая версия облачной базы.")}
        if let minimum=(fields["minBuild"] as? [String:Any])?["integerValue"] as? String,(Int(minimum) ?? Int.max)>135 {throw CloudFailure(message:"Обновите Work Space для этой общей базы.")}
        if known==version {return ["exists":true,"version":version,"unchanged":true]}
        guard let array=(fields["chunks"] as? [String:Any])?["arrayValue"] as? [String:Any],let values=array["values"] as? [[String:String]],let digest=(fields["sha256"] as? [String:String])?["stringValue"] else {throw CloudFailure(message:"Повреждены сведения о базе.")}
        let ids=values.compactMap{$0["stringValue"]}
        guard ids.count==values.count,!ids.isEmpty,ids.count<=110,ids.allSatisfy({$0.range(of:"^[a-f0-9]{64}$",options:.regularExpression) != nil}) else {throw CloudFailure(message:"Неверные части облачной базы.")}
        var parts=[String:String]()
        for id in Set(ids){let response=try await request(c.endpoint+"/chunks/"+id,bearer:bearer);if response.0==404 && retry<2{return try await pull(known:nil,retry:retry+1)};let part=try accepted(response,operation:"Чтение части общей базы");guard let text=((part["fields"] as? [String:Any])?["payload"] as? [String:String])?["stringValue"] else {throw CloudFailure(message:"Отсутствует часть базы.")};parts[id]=text}
        return ["exists":true,"version":version,"text":try Self.assemble(ids:ids,parts:parts,digest:digest)]
    }
    func push(text:String,expected:String?)async throws->[String:Any] {
        guard let c=config else {throw CloudFailure(message:"Облако не настроено.")}
        let (ids,parts,digest)=try Self.chunks(text),bearer=try await token()
        // Content addressed chunks are immutable. Existing bytes are verified locally on pull.
        for id in Set(ids) {
            let existing=try await request(c.endpoint+"/chunks/"+id,bearer:bearer)
            if existing.0==200 {continue}
            guard existing.0==404 else {_ = try accepted(existing,operation:"Проверка части перед публикацией");continue}
            let write:[String:Any]=["update":["name":c.document+"/chunks/"+id,"fields":["payload":["stringValue":parts[id]!]]],"currentDocument":["exists":false]]
            let r=try await request("https://firestore.googleapis.com/v1/projects/\(c.projectId)/databases/(default)/documents:commit",method:"POST",body:["writes":[write]],bearer:bearer)
            if r.0 != 409 && r.0 != 412 {_ = try accepted(r,operation:"Загрузка части общей базы")}
        }
        var fields:[String:Any]=["schema":["integerValue":"1"],"chunks":["arrayValue":["values":ids.map{["stringValue":$0]}]],"sha256":["stringValue":digest]]
        let object=try JSONSerialization.jsonObject(with:Data(text.utf8)) as? [String:Any]
        if (object?["desktopSchemaVersion"] as? Int ?? 0)>=3 {
            let clients=try accepted(try await request(c.endpoint+"/relayClients?pageSize=100",bearer:bearer))
            let ids=(clients["documents"] as? [[String:Any]] ?? []).compactMap{(($0["fields"] as? [String:Any])?["uid"] as? [String:String])?["stringValue"]}.sorted()
            guard ids.count==2 else{throw CloudFailure(message:"Для нового режима нужны два обновлённых клиента.")}
            fields["minBuild"]=["integerValue":"135"];fields["relayMembers"]=["arrayValue":["values":ids.map{["stringValue":$0]}]]
        }
        let condition:[String:Any]=expected.map{["updateTime":$0]} ?? ["exists":false]
        let write:[String:Any]=["update":["name":c.document+"/state/current","fields":fields],"currentDocument":condition]
        let r=try accepted(try await request("https://firestore.googleapis.com/v1/projects/\(c.projectId)/databases/(default)/documents:commit",method:"POST",body:["writes":[write]],bearer:bearer),operation:"Публикация новой версии базы")
        guard let results=r["writeResults"] as? [[String:Any]],let version=results.first?["updateTime"] as? String else {throw CloudFailure(message:"Не получено подтверждение публикации базы.")}
        return ["version":version]
    }
    func state()throws->[String:Any] {
        guard let c=config,FileManager.default.fileExists(atPath:stateURL.path) else {return [:]}
        let bytes=try vault.decode(Data(contentsOf:stateURL));guard let envelope=try JSONSerialization.jsonObject(with:bytes) as? [String:Any],let state=envelope["cloud"] as? [String:Any],state["identity"] as? String==c.identity else {return [:]}
        return state
    }
    func saveState(version:String,text:String)throws {
        guard let c=config,version.count<=100 else {throw CloudFailure(message:"Неверная версия синхронизации.")}
        _ = try DataCheck.validate(Data(text.utf8))
        let bytes=try JSONSerialization.data(withJSONObject:["sheets":[],"cands":[],"fot":[],"cloud":["identity":c.identity,"version":version,"text":text]])
        try vault.seal(bytes).write(to:stateURL,options:.atomic);try FileManager.default.setAttributes([.posixPermissions:0o600],ofItemAtPath:stateURL.path)
    }
}
