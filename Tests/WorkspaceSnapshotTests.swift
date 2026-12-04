import Foundation

@main
struct WorkspaceSnapshotTests {
    static func main() throws {
        let now = date("2026-11-29")
        let raw = """
        {"cands":[{"id":"c1","name":"Анна","status":"В работе","project":"Склад","source":"hh","date":"2026-11-20","phone":"+79990001122","inn":"123456789012","snils":"123-456-789 00","messengerContact":"@secret","note":"заметка-секрет","jumpNo":"J-1","kugoNo":"Q-1","nextContact":"2026-11-29","planExit":"2026-11-30","citizen":"РФ","contract":"Нет","log":[{"t":"2026-11-20T00:00:00Z","s":"В работе"}]}],"staff":[{"id":"s1","name":"Борис","project":"Склад","position":"Кладовщик","status":"Работает","phone":"+70000000000","inn":"999","citizen":"Мигрант","contract":"Нет"}],"fot":[{"id":"f1","project":"Склад","from":"2026-10-01","to":"2026-10-07","fact":99999}],"sheets":[],"workTasks":[{"id":"t1","title":"Проверить выход Анны","when":"2026-11-29T10:00:00","done":false,"candId":"c1"}],"cfg":{}}
        """.data(using: .utf8)!
        let secrets = ["+79990001122", "123456789012", "123-456-789 00", "@secret", "заметка-секрет", "J-1", "Q-1", "99999", "+70000000000"]
        for (path, query) in [("v1/candidates", [:]), ("v1/candidates/c1", [:]), ("v1/search", ["q": "Анна"]), ("v1/search", ["q": "+79990001122"]), ("v1/today", [:]), ("v1/tasks", ["filter": "today"])] {
            let result = WorkspaceSnapshot.respond(json: raw, path: path, query: query, now: now)
            let body = try JSONSerialization.data(withJSONObject: result.1)
            let text = String(decoding: body, as: UTF8.self)
            for secret in secrets where text.contains(secret) {
                preconditionFailure("\(path) leaked \(secret)")
            }
        }
        let listed = WorkspaceSnapshot.respond(json: raw, path: "v1/candidates", query: [:], now: now).1
        let cards = listed["candidates"] as? [[String: Any]] ?? []
        precondition(cards.count == 1 && cards[0]["name"] as? String == "Анна")
        let phoneSearch = WorkspaceSnapshot.respond(json: raw, path: "v1/search", query: ["q": "+79990001122"], now: now).1
        precondition((phoneSearch["hits"] as? [Any])?.isEmpty == true)
        let nameSearch = WorkspaceSnapshot.respond(json: raw, path: "v1/search", query: ["q": "Анна"], now: now).1
        precondition((nameSearch["hits"] as? [[String: Any]])?.first?["kind"] as? String == "candidate")
        let one = WorkspaceSnapshot.respond(json: raw, path: "v1/candidates/c1", query: [:], now: now).1
        precondition(one["reason"] == nil)
        precondition((one["tasks"] as? [[String: Any]])?.first?["title"] as? String == "Проверить выход Анны")
        let refused = """
        {"cands":[{"id":"c2","name":"Илья","status":"Отказ","project":"Склад","phone":"+7111","note":"нет","reason":"нашёл другую работу","date":"2026-11-01"}],"fot":[],"sheets":[],"workTasks":[]}
        """.data(using: .utf8)!
        let working = WorkspaceSnapshot.respond(json: refused, path: "v1/candidates", query: [:], now: now).1
        precondition((working["candidates"] as? [Any])?.isEmpty == true)
        let withArchive = WorkspaceSnapshot.respond(json: refused, path: "v1/candidates", query: ["archived": "1"], now: now).1
        precondition((withArchive["candidates"] as? [[String: Any]])?.first?["archived"] as? Bool == true)
        let detail = WorkspaceSnapshot.respond(json: refused, path: "v1/candidates/c2", query: [:], now: now).1
        precondition(detail["reason"] as? String == "нашёл другую работу")
        precondition(!JSONString(detail).contains("+7111") && !JSONString(detail).contains("нет"))
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent("read-api-" + UUID().uuidString)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let api = LocalReadAPI()
        api.start(directory: directory, loadText: { done in done(String(data: raw, encoding: .utf8)) }, unlocked: { done in done(true) })
        let port = try waitPort(directory)
        let denied = try request(port: port, path: "/v1/candidates", token: "nope")
        precondition(denied.status == 401)
        let token = try String(contentsOf: directory.appendingPathComponent("local-read.token"), encoding: .utf8).trimmingCharacters(in: .whitespacesAndNewlines)
        let allowed = try request(port: port, path: "/v1/candidates", token: token)
        precondition(allowed.status == 200)
        for secret in secrets where allowed.body.contains(secret) { preconditionFailure("HTTP leaked \(secret)") }
        let posted = try request(port: port, path: "/v1/candidates", token: token, method: "POST")
        precondition(posted.status == 405)
        print("PASS: read snapshot omits phone, INN, SNILS, messenger contact, notes and payroll amounts")
    }

    static func date(_ day: String) -> Date {
        let format = DateFormatter()
        format.calendar = Calendar(identifier: .gregorian)
        format.locale = Locale(identifier: "en_US_POSIX")
        format.timeZone = TimeZone.current
        format.dateFormat = "yyyy-MM-dd"
        return format.date(from: day) ?? Date()
    }

    static func JSONString(_ object: [String: Any]) -> String {
        let data = try! JSONSerialization.data(withJSONObject: object)
        return String(decoding: data, as: UTF8.self)
    }

    static func waitPort(_ directory: URL) throws -> Int {
        let url = directory.appendingPathComponent("local-read.port")
        for _ in 0..<50 {
            if let text = try? String(contentsOf: url, encoding: .utf8), let port = Int(text.trimmingCharacters(in: .whitespacesAndNewlines)) { return port }
            Thread.sleep(forTimeInterval: 0.05)
        }
        throw URLError(.timedOut)
    }

    static func request(port: Int, path: String, token: String, method: String = "GET") throws -> (status: Int, body: String) {
        var call = URLRequest(url: URL(string: "http://127.0.0.1:\(port)\(path)")!)
        call.httpMethod = method
        call.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        let captured = LockedBox<(Data, URLResponse)>()
        let semaphore = DispatchSemaphore(value: 0)
        URLSession.shared.dataTask(with: call) { data, response, _ in
            captured.value = (data ?? Data(), response ?? URLResponse())
            semaphore.signal()
        }.resume()
        semaphore.wait()
        let pair = captured.value ?? (Data(), URLResponse())
        let status = (pair.1 as? HTTPURLResponse)?.statusCode ?? 0
        return (status, String(decoding: pair.0, as: UTF8.self))
    }
}

final class LockedBox<T>: @unchecked Sendable {
    var value: T?
}
