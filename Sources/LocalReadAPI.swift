import Darwin
import Foundation

final class LocalReadAPI {
    private var socketFD: Int32 = -1
    private let queue = DispatchQueue(label: "local.workplatform.read-api")
    private var token = ""
    private var loadText: (@escaping (String?) -> Void) -> Void = { $0(nil) }
    private var unlocked: (@escaping (Bool) -> Void) -> Void = { $0(false) }

    func start(directory: URL, loadText: @escaping (@escaping (String?) -> Void) -> Void, unlocked: @escaping (@escaping (Bool) -> Void) -> Void) {
        self.loadText = loadText
        self.unlocked = unlocked
        queue.async { [weak self] in
            guard let self else { return }
            do { try self.bind(directory: directory) }
            catch { NSLog("Local read API did not start: %@", error.localizedDescription) }
        }
    }

    private func bind(directory: URL) throws {
        token = try Self.token(in: directory)
        let fd = socket(AF_INET, SOCK_STREAM, 0)
        guard fd >= 0 else { throw URLError(.cannotConnectToHost) }
        var yes: Int32 = 1
        setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &yes, socklen_t(MemoryLayout<Int32>.size))
        var chosen: UInt16 = 0
        for port in UInt16(8765)...8774 {
            var address = sockaddr_in()
            address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
            address.sin_family = sa_family_t(AF_INET)
            address.sin_port = port.bigEndian
            address.sin_addr = in_addr(s_addr: inet_addr("127.0.0.1"))
            let bound = withUnsafePointer(to: &address) {
                $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { Darwin.bind(fd, $0, socklen_t(MemoryLayout<sockaddr_in>.size)) }
            }
            if bound == 0 { chosen = port; break }
        }
        guard chosen != 0, listen(fd, 16) == 0 else { close(fd); throw URLError(.cannotConnectToHost) }
        socketFD = fd
        try "\(chosen)\n".write(to: directory.appendingPathComponent("local-read.port"), atomically: true, encoding: .utf8)
        try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: directory.appendingPathComponent("local-read.port").path)
        while true {
            let client = accept(fd, nil, nil)
            if client < 0 { continue }
            handle(client)
        }
    }

    private func handle(_ client: Int32) {
        defer { close(client) }
        var buffer = Data()
        var chunk = [UInt8](repeating: 0, count: 2048)
        while buffer.count < 8192 && buffer.range(of: Data("\r\n\r\n".utf8)) == nil {
            let count = recv(client, &chunk, chunk.count, 0)
            if count <= 0 { break }
            buffer.append(chunk, count: count)
        }
        guard let text = String(data: buffer, encoding: .utf8), let headerEnd = text.range(of: "\r\n\r\n") else {
            send(client, status: 400, body: ["error": "Некорректный запрос"]); return
        }
        let header = String(text[..<headerEnd.lowerBound])
        let lines = header.components(separatedBy: "\r\n")
        let request = lines.first?.split(separator: " ", maxSplits: 2).map(String.init) ?? []
        guard request.count >= 2 else { send(client, status: 400, body: ["error": "Некорректный запрос"]); return }
        guard request[0] == "GET" else { send(client, status: 405, body: ["error": "Только чтение"]); return }
        let bearer = lines.dropFirst().first { $0.lowercased().hasPrefix("authorization:") }?.split(separator: ":", maxSplits: 1).last.map { $0.trimmingCharacters(in: .whitespaces) } ?? ""
        guard bearer == "Bearer \(token)" else { send(client, status: 401, body: [:]); return }
        let pieces = request[1].split(separator: "?", maxSplits: 1).map(String.init)
        let path = pieces.first ?? "/"
        var query: [String: String] = [:]
        if pieces.count == 2 {
            for pair in pieces[1].split(separator: "&") {
                let item = pair.split(separator: "=", maxSplits: 1).map(String.init)
                if item.count == 2 { query[item[0].removingPercentEncoding ?? item[0]] = item[1].removingPercentEncoding ?? item[1] }
            }
        }
        let semaphore = DispatchSemaphore(value: 0)
        var open = false
        unlocked { value in open = value; semaphore.signal() }
        semaphore.wait()
        guard open else { send(client, status: 423, body: ["error": "Сначала разблокируйте Work Space."]); return }
        var payload: String?
        loadText { value in payload = value; semaphore.signal() }
        semaphore.wait()
        guard let payload, let data = payload.data(using: .utf8) else { send(client, status: 503, body: ["error": "База ещё не открыта"]); return }
        let route = path == "/health" ? "health" : String(path.drop(while: { $0 == "/" }))
        if route == "health" { send(client, status: 200, body: ["ok": true]); return }
        let result = WorkspaceSnapshot.respond(json: data, path: route, query: query)
        send(client, status: result.0, body: result.1)
    }

    private func send(_ client: Int32, status: Int, body: [String: Any]) {
        let json = (try? JSONSerialization.data(withJSONObject: body)) ?? Data("{}".utf8)
        let reason = [200: "OK", 400: "Bad Request", 401: "Unauthorized", 404: "Not Found", 405: "Method Not Allowed", 423: "Locked", 500: "Error", 503: "Unavailable"][status] ?? "Error"
        let head = "HTTP/1.1 \(status) \(reason)\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: \(json.count)\r\nConnection: close\r\n\r\n"
        head.withCString { _ = Darwin.send(client, $0, strlen($0), 0) }
        json.withUnsafeBytes { raw in
            if let base = raw.baseAddress { _ = Darwin.send(client, base, json.count, 0) }
        }
    }

    private static func token(in directory: URL) throws -> String {
        let url = directory.appendingPathComponent("local-read.token")
        if let existing = try? String(contentsOf: url, encoding: .utf8) {
            let trimmed = existing.trimmingCharacters(in: .whitespacesAndNewlines)
            if !trimmed.isEmpty { return trimmed }
        }
        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else { throw URLError(.cannotCreateFile) }
        let token = Data(bytes).base64EncodedString()
        try token.write(to: url, atomically: true, encoding: .utf8)
        try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: url.path)
        return token
    }
}
