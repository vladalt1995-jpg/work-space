import Foundation

@main
struct RecruiterStatusTests {
    static func main() {
        let before = """
        {"cands":[{"id":"c1","name":"Анна","phone":"+79990001122","status":"Взять в работу","project":"Склад","note":"","reason":"","log":[{"t":"2026-11-29T09:00:00.000Z","s":"Взять в работу"}],"fact":100}]}
        """
        let after = """
        {"cands":[{"id":"c1","name":"Анна","phone":"+79990001122","status":"В работе","project":"Склад","note":"Битрикс: https://example.bitrix24.ru/1","reason":"","internshipDate":"2026-12-01","settlementDate":"","log":[{"t":"2026-11-29T09:00:00.000Z","s":"Взять в работу"},{"t":"2026-11-29T10:15:00.000Z","s":"В работе"}]}]}
        """
        let events = RecruiterStatusDiff.events(previous: before, current: after)
        precondition(events.count == 1)
        let text = String(data: try! JSONSerialization.data(withJSONObject: events), encoding: .utf8)!
        precondition(!text.contains("+79990001122"))
        precondition(!text.contains("100"))
        precondition(!text.contains("bitrix24"))
        precondition(events[0]["status"] as? String == "В работе")
        precondition(events[0]["hasBitrix"] as? Bool == true)
        precondition(events[0]["internshipDate"] as? String == "2026-12-01")
        print("PASS: status events omit the phone, payroll amount and Bitrix URL")
    }
}
