import Foundation

enum CandidateCall {
    /// A tel URL for this card's number only. A previously dialed number is not an input.
    static func url(for number: String) -> URL? {
        guard number.range(of: #"^\+[1-9][0-9]{6,14}$"#, options: .regularExpression) != nil else { return nil }
        guard let url = URL(string: "tel:" + number), url.scheme == "tel", url.absoluteString == "tel:" + number else { return nil }
        return url
    }
}
