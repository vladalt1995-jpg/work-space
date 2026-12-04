import Foundation
import CryptoKit
import Security
import Darwin

enum PlatformError: LocalizedError {
    case invalidData(String), keychain(OSStatus), locked, corrupt, missingKey
    var errorDescription: String? {
        switch self {
        case .invalidData(let reason): return "Данные не прошли проверку: \(reason)"
        case .keychain(let status): return "Не удалось открыть защищённый ключ macOS (\(status))."
        case .locked: return "Хранилище уже открыто другим экземпляром Work Platform."
        case .corrupt: return "Хранилище повреждено или ключ не подходит. Исходный файл не заменён."
        case .missingKey: return "Ключ хранилища не найден в Связке ключей. Существующая база не изменена."
        }
    }
}

struct DataCheck {
    static func validate(_ data: Data) throws -> [String: Int] {
        guard data.count <= 100 * 1024 * 1024,
              let object = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            throw PlatformError.invalidData("ожидается JSON-объект размером до 100 МБ")
        }
        if object["enc"] as? Int == 1 {
            guard ["salt", "iv", "ct"].allSatisfy({ object[$0] is String }) else {
                throw PlatformError.invalidData("неполный зашифрованный файл")
            }
            return ["encrypted": 1]
        }
        if let value=object["desktopSchemaVersion"] {
            guard let number=value as? NSNumber,CFGetTypeID(number) != CFBooleanGetTypeID(),number.doubleValue.rounded()==number.doubleValue,number.intValue>=0,number.intValue<=3 else {throw PlatformError.invalidData("неподдерживаемая версия базы; требуется обновление приложения")}
        }
        var counts = [String: Int]()
        for name in ["cands", "fot", "sheets"] {
            guard object[name] is [[String: Any]] else { throw PlatformError.invalidData("нет массива \(name)") }
        }
        for name in ["cands", "fot", "sheets", "staff", "scripts", "media", "tasks", "workTasks"] {
            guard let raw = object[name] else { continue }
            guard let rows = raw as? [[String: Any]] else { throw PlatformError.invalidData("\(name) должен быть массивом записей") }
            let ids = rows.compactMap { $0["id"] as? String }
            guard ids.allSatisfy({ !$0.isEmpty && $0.utf8.count <= 128 && $0.range(of: "^[A-Za-z0-9_.:-]+$", options: .regularExpression) != nil }) else {
                throw PlatformError.invalidData("небезопасный идентификатор в \(name)")
            }
            guard ids.count == rows.count, Set(ids).count == ids.count else {
                throw PlatformError.invalidData("отсутствуют или повторяются ID в \(name)")
            }
            counts[name] = rows.count
        }
        for record in (object["cands"] as? [[String:Any]] ?? []) + (object["staff"] as? [[String:Any]] ?? []) {
            if let raw=record["desktopArchive"] {
                guard let archive=raw as? [String:Any],let flag=archive["archived"] as? NSNumber,CFGetTypeID(flag)==CFBooleanGetTypeID(),let at=archive["at"] as? String,at.count<=40 else{throw PlatformError.invalidData("некорректная запись архива")}
                let format=ISO8601DateFormatter();format.formatOptions=[.withInternetDateTime,.withFractionalSeconds]
                guard format.date(from:at) != nil || ISO8601DateFormatter().date(from:at) != nil else{throw PlatformError.invalidData("некорректная дата архива")}
            }
        }
        // Additive 1.0.3 fields are checked before local or cloud writes.
        for candidate in object["cands"] as? [[String:Any]] ?? [] {
            if let raw=candidate["desktopInternships"] {
                guard let events=raw as? [[String:Any]],events.count<=10000 else {throw PlatformError.invalidData("некорректный список стажировок")}
                var ids=Set<String>()
                for event in events {
                    guard let id=event["id"] as? String,!id.isEmpty,id.count<=128,ids.insert(id).inserted,
                        let outcome=event["outcome"] as? String,["scheduled","attended","missed","cancelled"].contains(outcome),
                        let text=event["appointment"] as? String,text.utf8.count<=1024,let bytes=text.data(using:.utf8),
                        let slot=try JSONSerialization.jsonObject(with:bytes) as? [String:Any],let day=slot["day"] as? String,day.range(of:"^[0-9]{4}-[0-9]{2}-[0-9]{2}$",options:.regularExpression) != nil,
                        let zone=slot["zone"] as? String,TimeZone(identifier:zone) != nil,
                        let history=event["history"] as? [[String:Any]],history.count<=10000 else {throw PlatformError.invalidData("некорректная стажировка")}
                }
            }
        }
        for staff in object["staff"] as? [[String:Any]] ?? [] {
            if let raw=staff["desktopContractWorkflow"] {
                guard let flow=raw as? [String:Any],flow["version"] as? Int==1,let cycle=flow["cycle"] as? Int,cycle>=0,
                      let state=flow["lastContract"] as? String,["missing","present","unknown"].contains(state),flow["packetConfirmedAt"] is String,flow["manualLinks"] is [String:String] else {throw PlatformError.invalidData("некорректный цикл оформления договора")}
            }
        }
        for task in object["workTasks"] as? [[String:Any]] ?? [] {
            if let raw=task["autoContract"] {
                guard let meta=raw as? [String:Any],meta["version"] as? Int==1,let staffID=meta["staffId"] as? String,!staffID.isEmpty,staffID==task["staffId"] as? String,
                      let cycle=meta["cycle"] as? Int,cycle>=0,let kind=meta["kind"] as? String,["collect","submit"].contains(kind) else {throw PlatformError.invalidData("некорректная задача по договору")}
            }
            guard let title=task["title"] as? String,!title.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty,title.count<=300,
                  task["when"] == nil || task["when"] is String,
                  task["done"] == nil || task["done"] is Bool,
                  task["candId"] == nil || task["candId"] is String else {throw PlatformError.invalidData("некорректная задача")}
        }
        for record in (object["cands"] as? [[String:Any]] ?? []) + (object["staff"] as? [[String:Any]] ?? []) {
            if let rawChats=record["desktopChats"] {
                guard let chats=rawChats as? [String:Any],chats["version"] as? Int==1,let links=chats["links"] as? [String:[String:Any]],links.count<=3 else {throw PlatformError.invalidData("некорректные связи диалогов")}
                for (key,link) in links {
                    guard let index=["telegram":1,"max":2,"whatsapp":3][key],let text=link["url"] as? String,let label=link["label"] as? String,label.count<=200,let confirmed=link["confirmedAt"] as? String,!confirmed.isEmpty,confirmed.count<=64 else {throw PlatformError.invalidData("некорректная связь диалога")}
                    _=try ChatLinkRules.destination(text,index:index)
                }
            }
        }
        for candidate in object["cands"] as? [[String:Any]] ?? [] {
            guard let raw=candidate["desktopContractDocs"] else {continue}
            guard let docs=raw as? [String:Any],docs["version"] as? Int == 1,
                  let category=docs["category"] as? String,["","patent","residence","eaeu"].contains(category),
                  let items=docs["items"] as? [String:[String:Any]],items.count<=40 else {throw PlatformError.invalidData("некорректный комплект документов")}
            var fileCount=0
            for item in items.values {
                guard let files=item["files"] as? [[String:Any]] else {throw PlatformError.invalidData("нет списка файлов комплекта")}
                fileCount+=files.count
                for file in files {
                    guard let id=file["id"] as? String,!id.isEmpty,let root=file["rootId"] as? String,UUID(uuidString:root) != nil,
                          let path=file["relativePath"] as? String,!path.hasPrefix("/"),
                          path.split(separator:"/",omittingEmptySubsequences:false).allSatisfy({!$0.isEmpty && $0 != "." && $0 != ".." && !$0.contains("\\")}),
                          file["name"] is String,file["sha256"] is String,file["bytes"] is NSNumber else {throw PlatformError.invalidData("некорректная ссылка на документ")}
                }
            }
            guard fileCount<=1000 else {throw PlatformError.invalidData("слишком много файлов в комплекте")}
        }
        if let raw = object["desktopPeople"] {
            guard let model = raw as? [String: Any], model["version"] as? Int == 1,
                  let people = model["people"] as? [[String: Any]],
                  let merges = model["merges"] as? [[String: Any]] else {
                throw PlatformError.invalidData("неподдерживаемая структура профилей людей")
            }
            let personIDs = people.compactMap { $0["id"] as? String }
            guard personIDs.count == people.count, Set(personIDs).count == people.count,
                  people.allSatisfy({ $0["name"] is String }) else {
                throw PlatformError.invalidData("повреждены профили людей")
            }
            let index = Dictionary(uniqueKeysWithValues: zip(personIDs, people))
            for person in people {
                var visited = Set<String>()
                var current = person["id"] as! String
                while let target = index[current]?["mergedInto"] as? String {
                    guard index[target] != nil, !visited.contains(target) else {
                        throw PlatformError.invalidData("повреждены связи профилей")
                    }
                    visited.insert(current); current = target
                }
            }
            for row in (object["cands"] as? [[String: Any]] ?? []) + (object["staff"] as? [[String: Any]] ?? []) {
                guard let person = row["desktopPersonId"] as? String, index[person] != nil else {
                    throw PlatformError.invalidData("запись не связана с существующим человеком")
                }
            }
            for merge in merges {
                guard merge["id"] is String, let from = merge["from"] as? String,
                      let to = merge["to"] as? String, index[from] != nil, index[to] != nil,
                      let refs = merge["associations"] as? [[String: Any]],
                      refs.allSatisfy({ ($0["kind"] as? String == "candidate" || $0["kind"] as? String == "staff") && $0["id"] is String }) else {
                    throw PlatformError.invalidData("повреждена история объединений")
                }
            }
            counts["people"] = people.filter { $0["mergedInto"] == nil }.count
        }
        return counts
    }
}

final class Vault {
    let directory: URL
    let file: URL
    let backups: URL
    private let key: SymmetricKey
    private let lockFD: Int32
    private let fm = FileManager.default
    private var lastSnapshot = Date.distantPast
    static let header = Data("WORKPLATFORM-VAULT-1\n".utf8)

    init(directory: URL, testKey: SymmetricKey? = nil) throws {
        self.directory = directory
        file = directory.appendingPathComponent("workspace.wpvault")
        backups = directory.appendingPathComponent("Backups", isDirectory: true)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        try FileManager.default.createDirectory(at: backups, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        lockFD = Darwin.open(directory.appendingPathComponent(".lock").path, O_CREAT | O_RDWR, 0o600)
        guard lockFD >= 0 else { throw PlatformError.locked }
        guard flock(lockFD, LOCK_EX | LOCK_NB) == 0 else { Darwin.close(lockFD); throw PlatformError.locked }
        do {
            if let testKey = testKey { key = testKey }
            else { key = try Self.loadKey(allowCreate: !FileManager.default.fileExists(atPath: file.path)) }
        } catch {
            flock(lockFD, LOCK_UN); Darwin.close(lockFD); throw error
        }
    }
    deinit { flock(lockFD, LOCK_UN); Darwin.close(lockFD) }

    static func loadKey(allowCreate: Bool) throws -> SymmetricKey {
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "local.workplatform.vault", kSecAttrAccount as String: "primary-v1",
            kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]
        var result: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        if status == errSecSuccess, let data = result as? Data, data.count == 32 { return SymmetricKey(data: data) }
        guard status == errSecItemNotFound else { throw PlatformError.keychain(status) }
        guard allowCreate else { throw PlatformError.missingKey }
        let key = SymmetricKey(size: .bits256)
        let bytes = key.withUnsafeBytes { Data($0) }
        let add: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "local.workplatform.vault", kSecAttrAccount as String: "primary-v1",
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
            kSecValueData as String: bytes]
        let added = SecItemAdd(add as CFDictionary, nil)
        guard added == errSecSuccess else { throw PlatformError.keychain(added) }
        return key
    }
    func seal(_ data: Data) throws -> Data {
        Self.header + (try AES.GCM.seal(data, using: key).combined!)
    }
    func unsealFileBlock(_ data:Data)throws->Data {
        guard data.starts(with:Self.header) else {throw PlatformError.corrupt}
        return try AES.GCM.open(AES.GCM.SealedBox(combined:data.dropFirst(Self.header.count)),using:key)
    }
    func decode(_ data: Data) throws -> Data {
        guard data.starts(with: Self.header) else { throw PlatformError.corrupt }
        do {
            let box = try AES.GCM.SealedBox(combined: data.dropFirst(Self.header.count))
            let plain = try AES.GCM.open(box, using: key)
            _ = try DataCheck.validate(plain)
            return plain
        } catch { throw PlatformError.corrupt }
    }
    func read() throws -> Data? {
        guard fm.fileExists(atPath: file.path) else { return nil }
        return try decode(Data(contentsOf: file))
    }
    @discardableResult func write(_ data: Data, forceBackup: Bool = false) throws -> [String: Int] {
        let counts = try DataCheck.validate(data)
        if fm.fileExists(atPath: file.path), forceBackup || Date().timeIntervalSince(lastSnapshot) >= 1800 {
            try snapshot()
        }
        let encrypted = try seal(data)
        try encrypted.write(to: file, options: .atomic)
        try fm.setAttributes([.posixPermissions: 0o600], ofItemAtPath: file.path)
        return counts
    }
    func snapshot() throws {
        guard fm.fileExists(atPath: file.path) else { return }
        // Validate the current vault before preserving it; never replace it with an empty file.
        let current = try Data(contentsOf: file)
        _ = try decode(current)
        let formatter = ISO8601DateFormatter()
        let stamp = formatter.string(from: Date()).replacingOccurrences(of: ":", with: "-")
        let destination = backups.appendingPathComponent("backup-\(stamp)-\(UUID().uuidString.prefix(6)).wpvault")
        try current.write(to: destination, options: .atomic)
        try fm.setAttributes([.posixPermissions: 0o600], ofItemAtPath: destination.path)
        lastSnapshot = Date()
        let all = try fm.contentsOfDirectory(at: backups, includingPropertiesForKeys: nil)
            .filter { $0.pathExtension == "wpvault" }.sorted { $0.lastPathComponent > $1.lastPathComponent }
        for old in all.dropFirst(30) { try fm.removeItem(at: old) }
    }
}

/// Only concrete routes in the selected service are accepted by the local bridge.
/// This validates a destination, not the identity of the remote account or person.
enum ChatLinkRules {
    static func destination(_ text:String,index:Int)throws->URL {
        let hosts=[1:"web.telegram.org",2:"web.max.ru",3:"web.whatsapp.com"]
        guard text.utf8.count<=2048,text.rangeOfCharacter(from:.whitespacesAndNewlines)==nil,!text.contains("\\"),
              let c=URLComponents(string:text),c.scheme=="https",c.host==hosts[index],c.port==nil,c.user==nil,c.password==nil,
              let url=c.url else {throw PlatformError.invalidData("некорректный адрес мессенджера")}
        let path=c.percentEncodedPath,hash=c.percentEncodedFragment ?? ""
        func match(_ value:String,_ pattern:String)->Bool {value.range(of:pattern,options:.regularExpression) != nil}
        if index==1 {
            guard ["/a/","/k/"].contains(path),c.query==nil,match(hash,"^(?:-?[0-9]{1,20}|@[A-Za-z0-9_]{5,32})$") else {throw PlatformError.invalidData("нужен адрес конкретного диалога Telegram Web")}
        } else if index==3 {
            let items=c.queryItems ?? []
            guard path=="/send",c.fragment==nil,items.count==1,items[0].name=="phone",match(items[0].value ?? "","^[1-9][0-9]{6,14}$") else {throw PlatformError.invalidData("нужен международный номер диалога WhatsApp")}
        } else if index==2 {
            guard c.query==nil,match(path,"^/[A-Za-z0-9_/-]*$"),match(hash,"^[A-Za-z0-9_/@:-]*$"),match(path+"#"+hash,"[0-9]"),!match(path+"#"+hash,"(?i)/(?:login|auth|settings|profile|qr)(?:/|$)") else {throw PlatformError.invalidData("нужен адрес конкретного диалога MAX Web")}
        } else {throw PlatformError.invalidData("неизвестный мессенджер")}
        return url
    }
}
