import Foundation

enum WorkspaceSnapshot {
    static let bannedKeys: Set<String> = ["phone", "inn", "snils", "messengerContact", "jumpNo", "kugoNo", "fact", "note", "notes"]
    private static let finalStatuses: Set<String> = ["Вышел на смену", "Не дошёл", "Отказ"]

    static func respond(json: Data, path: String, query: [String: String], now: Date = Date()) -> (Int, [String: Any]) {
        guard let object = try? JSONSerialization.jsonObject(with: json) as? [String: Any] else {
            return (500, ["error": "База не прочитана"])
        }
        let parts = path.split(separator: "/").map(String.init)
        if parts == ["health"] { return (200, ["ok": true]) }
        if parts == ["v1", "candidates"] {
            let listed = cards(object, includeArchive: query["archived"] == "1", now: now)
            return (200, scrub(["candidates": listed.rows, "total": listed.total]) as? [String: Any] ?? [:])
        }
        if parts.count == 3 && parts[0] == "v1" && parts[1] == "candidates" {
            guard let card = card(object, id: parts[2], now: now) else { return (404, ["error": "Карточка не найдена"]) }
            return (200, scrub(card) as? [String: Any] ?? [:])
        }
        if parts == ["v1", "search"] {
            return (200, scrub(["hits": search(object, q: String((query["q"] ?? "").prefix(200)))]) as? [String: Any] ?? [:])
        }
        if parts == ["v1", "today"] { return (200, scrub(today(object, now: now)) as? [String: Any] ?? [:]) }
        if parts == ["v1", "tasks"] {
            let filter = query["filter"] ?? "active"
            guard ["active", "today", "overdue", "upcoming", "undated", "done"].contains(filter) else {
                return (400, ["error": "Неизвестный фильтр задач"])
            }
            return (200, scrub(tasks(object, filter: filter, now: now)) as? [String: Any] ?? [:])
        }
        return (404, ["error": "Нет такого запроса"])
    }

    static func scrub(_ value: Any) -> Any {
        if let rows = value as? [[String: Any]] { return rows.map { scrub($0) } }
        if let list = value as? [Any] { return list.map { scrub($0) } }
        guard let dict = value as? [String: Any] else { return value }
        var clean: [String: Any] = [:]
        for (key, item) in dict where !bannedKeys.contains(key) {
            clean[key] = scrub(item)
        }
        return clean
    }

    private static func cards(_ object: [String: Any], includeArchive: Bool, now: Date) -> (rows: [[String: Any]], total: Int) {
        let day = dayString(now)
        let all = rows(object, "cands").filter { includeArchive || !archived($0, object: object, today: day) }
        return (Array(all.prefix(200)).map { brief($0, object: object, today: day) }, all.count)
    }

    private static func card(_ object: [String: Any], id: String, now: Date) -> [String: Any]? {
        let day = dayString(now)
        guard let person = rows(object, "cands").first(where: { $0["id"] as? String == id }) else { return nil }
        var body = brief(person, object: object, today: day)
        if person["status"] as? String == "Отказ", let reason = person["reason"] as? String, !reason.isEmpty {
            body["reason"] = reason
        }
        body["tasks"] = rows(object, "workTasks").filter { $0["candId"] as? String == id && $0["done"] as? Bool != true }.prefix(50).map { taskBrief($0, object: object) }
        body["log"] = ((person["log"] as? [[String: Any]]) ?? []).suffix(40).map { item in
            ["at": String((item["t"] as? String ?? "").prefix(10)), "status": item["s"] as? String ?? ""]
        }
        return body
    }

    private static func brief(_ person: [String: Any], object: [String: Any], today: String) -> [String: Any] {
        [
            "id": person["id"] as? String ?? "",
            "name": person["name"] as? String ?? "",
            "status": person["status"] as? String ?? "",
            "project": person["project"] as? String ?? "",
            "source": person["source"] as? String ?? "",
            "date": person["date"] as? String ?? "",
            "nextContact": person["nextContact"] as? String ?? "",
            "planExit": person["planExit"] as? String ?? "",
            "citizen": person["citizen"] as? String ?? "",
            "contract": person["contract"] as? String ?? "",
            "archived": archived(person, object: object, today: today),
            "staffId": person["staffId"] as? String ?? ""
        ]
    }

    private static func search(_ object: [String: Any], q: String) -> [[String: Any]] {
        let needle = q.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !needle.isEmpty else { return [] }
        var hits: [[String: Any]] = []
        for person in rows(object, "cands") {
            let fields = [person["name"], person["project"], person["status"], person["source"]].compactMap { $0 as? String }
            guard fields.joined(separator: " ").lowercased().contains(needle) else { continue }
            hits.append(["kind": "candidate", "id": person["id"] as? String ?? "", "title": person["name"] as? String ?? "", "subtitle": subtitle(person["status"] as? String, person["project"] as? String)])
            if hits.count == 30 { return hits }
        }
        for person in rows(object, "staff") {
            let fields = [person["name"], person["project"], person["position"]].compactMap { $0 as? String }
            guard fields.joined(separator: " ").lowercased().contains(needle) else { continue }
            hits.append(["kind": "staff", "id": person["id"] as? String ?? "", "title": person["name"] as? String ?? "", "subtitle": subtitle(person["status"] as? String, person["project"] as? String)])
            if hits.count == 30 { return hits }
        }
        for task in rows(object, "workTasks") {
            guard (task["title"] as? String ?? "").lowercased().contains(needle) else { continue }
            let person = personName(task, object: object)
            hits.append(["kind": "task", "id": task["id"] as? String ?? "", "title": task["title"] as? String ?? "", "subtitle": person.project])
            if hits.count == 30 { return hits }
        }
        return hits
    }

    private static func today(_ object: [String: Any], now: Date) -> [String: Any] {
        let day = dayString(now)
        let tomorrow = addDays(day, 1)
        let open = rows(object, "cands").filter { isOpen($0) }
        let calls = open.filter { person in
            let next = person["nextContact"] as? String ?? ""
            return !next.isEmpty ? next <= day : person["status"] as? String == "Недозвон"
        }.map { person -> [String: Any] in
            let next = person["nextContact"] as? String ?? ""
            return personLine(person).merging(["when": next <= day ? next : ""]) { _, new in new }
        }
        let exits = open.filter { person in
            let plan = person["planExit"] as? String ?? ""
            return !plan.isEmpty && plan <= tomorrow
        }.map { person -> [String: Any] in
            personLine(person).merging(["when": person["planExit"] as? String ?? ""]) { _, new in new }
        }
        let shown = Set(calls.compactMap { $0["id"] as? String } + exits.compactMap { $0["id"] as? String })
        let stale = open.filter { !shown.contains($0["id"] as? String ?? "") }.compactMap { person -> [String: Any]? in
            let touch = lastTouch(person)
            let days = dayDistance(touch, day)
            guard days >= 3 else { return nil }
            return personLine(person).merging(["days": days]) { _, new in new }
        }
        let taskPage = tasks(object, filter: "today", now: now)
        return [
            "calls": calls,
            "exits": exits,
            "stale": stale,
            "counts": [
                "calls": calls.count,
                "exitsToday": exits.filter { ($0["when"] as? String) == day }.count,
                "exitsLate": exits.filter { (($0["when"] as? String) ?? "") < day }.count,
                "open": open.count,
                "stale": stale.count
            ],
            "tasks": taskPage,
            "gaps": gaps(object, today: day)
        ]
    }

    private static func tasks(_ object: [String: Any], filter: String, now: Date) -> [String: Any] {
        let day = dayString(now)
        let matched = rows(object, "workTasks").filter { task in
            let done = task["done"] as? Bool == true
            let suspended = task["suspended"] as? Bool == true
            let blocked = task["blocked"] as? Bool == true
            let when = String((task["when"] as? String ?? "").prefix(10))
            let dated = when.range(of: #"^\d{4}-\d{2}-\d{2}$"#, options: .regularExpression) != nil
            switch filter {
            case "done": return done
            case "active": return !done && !suspended
            case "overdue": return !done && !suspended && !blocked && dated && when < day
            case "today": return !done && !suspended && !blocked && dated && when == day
            case "upcoming": return !done && !suspended && !blocked && dated && when > day
            case "undated": return !done && !suspended && !dated
            default: return true
            }
        }
        let page = matched.prefix(50).map { taskBrief($0, object: object) }
        return ["filter": filter, "total": matched.count, "rows": page]
    }

    private static func taskBrief(_ task: [String: Any], object: [String: Any]) -> [String: Any] {
        let person = personName(task, object: object)
        return [
            "id": task["id"] as? String ?? "",
            "title": task["title"] as? String ?? "",
            "when": task["when"] as? String ?? "",
            "done": task["done"] as? Bool == true,
            "candId": task["candId"] as? String ?? "",
            "staffId": task["staffId"] as? String ?? "",
            "personName": person.name,
            "project": person.project
        ]
    }

    private static func gaps(_ object: [String: Any], today: String) -> [[String: Any]] {
        let entries = rows(object, "fot")
        let projects = Set(entries.compactMap { $0["project"] as? String }.filter { !$0.isEmpty })
        var result: [[String: Any]] = []
        let monday = mondayOf(today)
        for project in projects.sorted() {
            let mine = entries.filter { $0["project"] as? String == project }
            for week in 1...4 {
                let start = addDays(monday, -7 * week)
                let end = addDays(start, 6)
                let covered = mine.contains { entry in
                    let from = entry["from"] as? String ?? ""
                    let to = entry["to"] as? String ?? ""
                    return !from.isEmpty && !to.isEmpty && from <= end && to >= start
                }
                if !covered { result.append(["project": project, "from": start, "to": end]) }
            }
        }
        return result
    }

    private static func personLine(_ person: [String: Any]) -> [String: Any] {
        ["id": person["id"] as? String ?? "", "name": person["name"] as? String ?? "", "project": person["project"] as? String ?? "", "status": person["status"] as? String ?? ""]
    }

    private static func subtitle(_ status: String?, _ project: String?) -> String {
        [status, project].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ")
    }

    private static func personName(_ task: [String: Any], object: [String: Any]) -> (name: String, project: String) {
        if let id = task["candId"] as? String, let person = rows(object, "cands").first(where: { $0["id"] as? String == id }) {
            return (person["name"] as? String ?? "", person["project"] as? String ?? "")
        }
        if let id = task["staffId"] as? String, let person = rows(object, "staff").first(where: { $0["id"] as? String == id }) {
            return (person["name"] as? String ?? "", person["project"] as? String ?? "")
        }
        return ("", "")
    }

    private static func isOpen(_ person: [String: Any]) -> Bool {
        if flag(person["desktopArchive"], key: "archived") == true { return false }
        return !finalStatuses.contains(person["status"] as? String ?? "")
    }

    private static func archived(_ person: [String: Any], object: [String: Any], today: String) -> Bool {
        if flag(person["desktopArchive"], key: "archived") == true { return true }
        if person["status"] as? String == "Отказ" { return true }
        let days = archDays(object)
        guard days > 0, finalStatuses.contains(person["status"] as? String ?? "") else { return false }
        var touch = lastTouch(person)
        if flag(person["desktopArchive"], key: "archived") == false, let at = (person["desktopArchive"] as? [String: Any])?["at"] as? String {
            let restored = String(at.prefix(10))
            if restored > touch { touch = restored }
        }
        guard !touch.isEmpty else { return false }
        return addDays(touch, days) <= today
    }

    private static func archDays(_ object: [String: Any]) -> Int {
        guard let cfg = object["cfg"] as? [String: Any], let number = cfg["archDays"] as? Int else { return 60 }
        return number
    }

    private static func lastTouch(_ person: [String: Any]) -> String {
        let logged = ((person["log"] as? [[String: Any]])?.last?["t"] as? String).map { String($0.prefix(10)) } ?? ""
        let date = person["date"] as? String ?? ""
        return logged > date ? logged : date
    }

    private static func rows(_ object: [String: Any], _ key: String) -> [[String: Any]] {
        object[key] as? [[String: Any]] ?? []
    }

    private static func flag(_ raw: Any?, key: String) -> Bool? {
        guard let dict = raw as? [String: Any] else { return nil }
        if let value = dict[key] as? Bool { return value }
        if let value = dict[key] as? NSNumber, CFGetTypeID(value) == CFBooleanGetTypeID() { return value.boolValue }
        return nil
    }

    static func dayString(_ date: Date) -> String {
        let format = DateFormatter()
        format.calendar = Calendar(identifier: .gregorian)
        format.locale = Locale(identifier: "en_US_POSIX")
        format.timeZone = TimeZone.current
        format.dateFormat = "yyyy-MM-dd"
        return format.string(from: date)
    }

    private static func addDays(_ day: String, _ count: Int) -> String {
        let format = DateFormatter()
        format.calendar = Calendar(identifier: .gregorian)
        format.locale = Locale(identifier: "en_US_POSIX")
        format.timeZone = TimeZone.current
        format.dateFormat = "yyyy-MM-dd"
        guard let date = format.date(from: day), let next = Calendar(identifier: .gregorian).date(byAdding: .day, value: count, to: date) else { return day }
        return format.string(from: next)
    }

    private static func dayDistance(_ from: String, _ to: String) -> Int {
        let format = DateFormatter()
        format.calendar = Calendar(identifier: .gregorian)
        format.locale = Locale(identifier: "en_US_POSIX")
        format.timeZone = TimeZone.current
        format.dateFormat = "yyyy-MM-dd"
        guard let start = format.date(from: from), let end = format.date(from: to) else { return 0 }
        return Calendar(identifier: .gregorian).dateComponents([.day], from: start, to: end).day ?? 0
    }

    private static func mondayOf(_ day: String) -> String {
        let format = DateFormatter()
        format.calendar = Calendar(identifier: .gregorian)
        format.locale = Locale(identifier: "en_US_POSIX")
        format.timeZone = TimeZone.current
        format.dateFormat = "yyyy-MM-dd"
        guard let date = format.date(from: day) else { return day }
        let weekday = Calendar(identifier: .gregorian).component(.weekday, from: date)
        let back = (weekday + 5) % 7
        return addDays(day, -back)
    }
}
