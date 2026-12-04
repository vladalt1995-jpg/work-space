import Foundation

enum GrokDraftError: LocalizedError {
    case rejected(String)
    var errorDescription: String? {
        switch self {
        case .rejected(let reason): return reason
        }
    }
}

struct TelegramOutgoing {
    var url: URL
    var text: String
    var photos: [[String: Any]]
    static func parse(_ body: [String: Any]) throws -> TelegramOutgoing {
        guard body["confirmed"] as? Bool == true else { throw GrokDraftError.rejected("Отправка только после явного подтверждения. Сообщение не отправлено.") }
        guard let raw = body["text"] as? String else { throw GrokDraftError.rejected("Нет текста сообщения.") }
        let text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty, text.count <= 4000 else { throw GrokDraftError.rejected("Текст пустой или длиннее 4000 символов. Сообщение не отправлено.") }
        guard let rawURL = body["url"] as? String else { throw GrokDraftError.rejected("Нет привязанного чата Telegram.") }
        let url = try ChatLinkRules.destination(rawURL, index: 1)
        var photos = [[String: Any]]()
        let rows = body["photos"] as? [[String: Any]] ?? []
        guard body["photos"] == nil || body["photos"] is [[String: Any]] else { throw GrokDraftError.rejected("Некорректный список фото.") }
        guard rows.count <= 4 else { throw GrokDraftError.rejected("В одном сообщении — до 4 фото из скрипта.") }
        for row in rows {
            guard let name = row["name"] as? String, let claimed = row["mime"] as? String, let encoded = row["base64"] as? String,
                  let data = Data(base64Encoded: encoded, options: .ignoreUnknownCharacters), data.count > 24, data.count <= 6_000_000,
                  let detected = imageMime(data), detected == claimed else { throw GrokDraftError.rejected("Фото скрипта не подходит для отправки. Сообщение не отправлено.") }
            photos.append(["name": String(name.replacingOccurrences(of: "/", with: " ").replacingOccurrences(of: "\\", with: " ").prefix(120)), "mime": detected, "base64": encoded])
        }
        return TelegramOutgoing(url: url, text: text, photos: photos)
    }
    static func imageMime(_ data: Data) -> String? {
        if data.starts(with: [0x89, 0x50, 0x4E, 0x47]) { return "image/png" }
        if data.starts(with: [0xFF, 0xD8, 0xFF]) { return "image/jpeg" }
        if data.count >= 12, String(decoding: data.prefix(4), as: UTF8.self) == "RIFF", String(decoding: data.dropFirst(8).prefix(4), as: UTF8.self) == "WEBP" { return "image/webp" }
        return nil
    }
}

final class PendingTelegramSend {
    let text: String
    let photos: [[String: Any]]
    let destination: URL
    private let reply: (Any?, String?) -> Void
    private var finished = false
    init(text: String, photos: [[String: Any]], destination: URL, reply: @escaping (Any?, String?) -> Void) {
        self.text = text; self.photos = photos; self.destination = destination; self.reply = reply
    }
    func finish(_ value: Any?, _ error: String?) {
        guard !finished else { return }
        finished = true
        reply(value, error)
    }
}

