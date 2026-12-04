import Foundation

enum RecruiterStatusDiff {
    static let hidden = ["phone", "inn", "snils", "messengerContact", "jumpNo", "kugoNo", "fact", "note", "notes"]

    static func events(previous: String?, current: String) -> [[String: Any]] {
        let old = map(previous)
        let new = map(current)
        var result: [[String: Any]] = []
        for (id, person) in new {
            let prior = old[id]
            let changed = prior?["status"] as? String != person["status"] as? String
                || prior?["reason"] as? String != person["reason"] as? String
                || prior?["internshipDate"] as? String != person["internshipDate"] as? String
                || prior?["settlementDate"] as? String != person["settlementDate"] as? String
                || prior?["hasBitrix"] as? Bool != person["hasBitrix"] as? Bool
            if prior == nil || changed { result.append(person) }
        }
        return result.sorted { ($0["id"] as? String ?? "") < ($1["id"] as? String ?? "") }
    }

    private static func map(_ text: String?) -> [String: [String: Any]] {
        guard let text, let data = text.data(using: .utf8),
              let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let rows = object["cands"] as? [[String: Any]] else { return [:] }
        var out: [String: [String: Any]] = [:]
        for row in rows {
            guard let id = row["id"] as? String else { continue }
            let internship = (row["internshipDate"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? latestInternship(row)
            let settlement = (row["settlementDate"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? (row["planExit"] as? String ?? "")
            let note = row["note"] as? String ?? ""
            out[id] = [
                "id": id,
                "name": row["name"] as? String ?? "",
                "project": row["project"] as? String ?? "",
                "status": row["status"] as? String ?? "",
                "reason": row["reason"] as? String ?? "",
                "internshipDate": internship,
                "settlementDate": settlement,
                "hasBitrix": note.split(separator: "\n").contains { $0.trimmingCharacters(in: .whitespaces).hasPrefix("Битрикс:") },
                "at": statusTime(row)
            ]
        }
        return out
    }

    private static func latestInternship(_ row: [String: Any]) -> String {
        let events = row["desktopInternships"] as? [[String: Any]] ?? []
        return events.compactMap { event -> String? in
            guard let text = event["appointment"] as? String, let data = text.data(using: .utf8),
                  let slot = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
            return slot["day"] as? String
        }.sorted().last ?? ""
    }

    private static func statusTime(_ row: [String: Any]) -> String {
        let status = row["status"] as? String ?? ""
        let log = row["log"] as? [[String: Any]] ?? []
        return log.reversed().first { $0["s"] as? String == status }?["t"] as? String ?? ""
    }
}

final class RecruiterBridge {
    private var socketFD: Int32 = -1
    private let queue = DispatchQueue(label: "local.workplatform.recruiter")
    private var token = ""
    private var previous = ""
    var evaluate: ((String, [String: Any], @escaping (Any?, String?) -> Void) -> Void)?
    var notifyURL = URL(string: "http://127.0.0.1:8792/status")!

    func start(directory: URL) {
        queue.async { [weak self] in
            do { try self?.bind(directory: directory) }
            catch { NSLog("Recruiter bridge did not start: %@", error.localizedDescription) }
        }
    }

    func noteSaved(_ text: String) {
        if previous.isEmpty { previous = text; return }
        let events = RecruiterStatusDiff.events(previous: previous, current: text)
        previous = text
        guard !events.isEmpty, !token.isEmpty else { return }
        var request = URLRequest(url: notifyURL)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.httpBody = try? JSONSerialization.data(withJSONObject: ["events": events])
        URLSession.shared.dataTask(with: request).resume()
    }

    private func bind(directory: URL) throws {
        token = try Self.token(in: directory)
        let fd = socket(AF_INET, SOCK_STREAM, 0)
        guard fd >= 0 else { throw URLError(.cannotConnectToHost) }
        var yes: Int32 = 1
        setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &yes, socklen_t(MemoryLayout<Int32>.size))
        var address = sockaddr_in()
        address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        address.sin_family = sa_family_t(AF_INET)
        address.sin_port = UInt16(8791).bigEndian
        address.sin_addr = in_addr(s_addr: inet_addr("127.0.0.1"))
        let bound = withUnsafePointer(to: &address) {
            $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { Darwin.bind(fd, $0, socklen_t(MemoryLayout<sockaddr_in>.size)) }
        }
        guard bound == 0, listen(fd, 16) == 0 else { Darwin.close(fd); throw URLError(.cannotConnectToHost) }
        socketFD = fd
        try "8791\n".write(to: directory.appendingPathComponent("recruiter-local.port"), atomically: true, encoding: .utf8)
        while true {
            let client = Darwin.accept(fd, nil, nil)
            if client >= 0 { handle(client) }
        }
    }

    private func handle(_ client: Int32) {
        defer { Darwin.close(client) }
        var buffer = Data()
        var chunk = [UInt8](repeating: 0, count: 4096)
        while buffer.count < 65536 && buffer.range(of: Data("\r\n\r\n".utf8)) == nil {
            let count = Darwin.recv(client, &chunk, chunk.count, 0)
            if count <= 0 { break }
            buffer.append(chunk, count: count)
        }
        guard let text = String(data: buffer, encoding: .utf8), let end = text.range(of: "\r\n\r\n") else { return }
        let head = String(text[..<end.lowerBound])
        let body = String(text[end.upperBound...])
        let lines = head.components(separatedBy: "\r\n")
        let request = lines.first?.split(separator: " ").map(String.init) ?? []
        guard request.count >= 2 else { return }
        let bearer = lines.dropFirst().first { $0.lowercased().hasPrefix("authorization:") }?.split(separator: ":", maxSplits: 1).last?.trimmingCharacters(in: .whitespaces) ?? ""
        guard bearer == "Bearer \(token)" else { reply(client, 401, ["error": "unauthorized"]); return }
        let path = request[1].split(separator: "?").first.map(String.init) ?? ""
        let function: String
        if request[0] == "GET" && path == "/projects" { function = "return window.workSpaceRecruiterProjects()" }
        else if request[0] == "POST" && path == "/intake" { function = "return window.workSpaceRecruiterIntake(input)" }
        else if request[0] == "POST" && path == "/bitrix" { function = "return window.workSpaceRecruiterBitrix(input.id, input.url)" }
        else { reply(client, 404, ["error": "not found"]); return }
        let input = (try? JSONSerialization.jsonObject(with: Data(body.utf8))) as? [String: Any] ?? [:]
        let semaphore = DispatchSemaphore(value: 0)
        var status = 503
        var payload: [String: Any] = ["error": "Приложение ещё не готово"]
        evaluate?(function, input) { value, error in
            if let error { payload = ["error": error]; status = 503 }
            else if let object = value as? [String: Any] { payload = object; status = (object["ok"] as? Bool) == false ? 409 : 200 }
            else if let list = value as? [Any] { payload = ["projects": list]; status = 200 }
            semaphore.signal()
        }
        semaphore.wait()
        reply(client, status, payload)
    }

    private func reply(_ client: Int32, _ status: Int, _ body: [String: Any]) {
        let json = (try? JSONSerialization.data(withJSONObject: body)) ?? Data("{}".utf8)
        let head = "HTTP/1.1 \(status) OK\r\nContent-Type: application/json\r\nContent-Length: \(json.count)\r\nConnection: close\r\n\r\n"
        head.withCString { _ = Darwin.send(client, $0, strlen($0), 0) }
        json.withUnsafeBytes { if let base = $0.baseAddress { _ = Darwin.send(client, base, json.count, 0) } }
    }

    private static func token(in directory: URL) throws -> String {
        let url = directory.appendingPathComponent("recruiter-local.token")
        if let existing = try? String(contentsOf: url, encoding: .utf8), !existing.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            return existing.trimmingCharacters(in: .whitespacesAndNewlines)
        }
        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else { throw URLError(.cannotCreateFile) }
        let token = Data(bytes).base64EncodedString()
        try token.write(to: url, atomically: true, encoding: .utf8)
        try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: url.path)
        return token
    }
}
