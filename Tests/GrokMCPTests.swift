import Foundation
@main struct GrokMCPTests {
    static func require(_ condition: Bool, _ message: String = "assertion failed", file: StaticString = #fileID, line: UInt = #line) throws {
        if !condition { throw PlatformError.invalidData("\(message) \(file):\(line)") }
    }
    static func main() throws {
        do { _ = try TelegramOutgoing.parse(["text": "Добрый день", "url": "https://web.telegram.org/a/#12345"]); throw PlatformError.corrupt } catch let error as GrokDraftError {
            try require(error.localizedDescription.contains("подтверждения"))
        }
        do { _ = try TelegramOutgoing.parse(["confirmed": true, "text": "Добрый день", "url": "https://web.whatsapp.com/send?phone=79991234567"]); throw PlatformError.corrupt } catch {}
        let png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
        let outgoing = try TelegramOutgoing.parse(["confirmed": true, "text": "Добрый день", "url": "https://web.telegram.org/a/#12345", "photos": [["name": "pass.png", "mime": "image/png", "base64": png]]])
        try require(outgoing.text == "Добрый день" && outgoing.photos.count == 1)
        do { _ = try TelegramOutgoing.parse(["confirmed": true, "text": "Добрый день", "url": "https://web.telegram.org/a/#12345", "photos": [["name": "pass.png", "mime": "image/jpeg", "base64": png]]]); throw PlatformError.corrupt } catch {}
        print("PASS: Telegram send still requires an explicit confirm and a bound web-Telegram chat.")
    }
}
