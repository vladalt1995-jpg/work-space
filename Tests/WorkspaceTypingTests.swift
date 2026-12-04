import AppKit
import WebKit
import Foundation

@main
struct WorkspaceTypingTests {
static func main() throws {
let root = URL(fileURLWithPath: CommandLine.arguments[1])
let html = try String(contentsOf: root.appendingPathComponent("Resources/workspace.html"), encoding: .utf8)
let document = html.prefix(240)
precondition(document.contains("<html lang=\"ru\" spellcheck=\"false\" autocorrect=\"off\" autocapitalize=\"off\">"), "workspace document still allows text replacement")
precondition(html.contains("id=\"cloud-config\" rows=\"3\" spellcheck=\"false\""), "cloud JSON field lost its own spellcheck opt-out")

let web = WKWebView(frame: NSRect(x: 0, y: 0, width: 120, height: 40))
WorkspaceTyping.disableReplacement(on: web)
precondition(WorkspaceTyping.replacementDisabled(web), "workspace web view still replaces typed text")

let current = CandidateCall.url(for: "+79253710689")
let other = CandidateCall.url(for: "+79000000002")
precondition(current?.absoluteString == "tel:+79253710689")
precondition(other?.absoluteString == "tel:+79000000002")
precondition(current != other)
precondition(CandidateCall.url(for: "+7 925 371-06-89") == nil)
precondition(CandidateCall.url(for: "tel:+79253710689") == nil)

let shell = try String(contentsOf: root.appendingPathComponent("Sources/main.swift"), encoding: .utf8)
precondition(shell.components(separatedBy: "WorkspaceTyping.disableReplacement").count == 2)
precondition(!shell.contains("lastCandidateCall"))
precondition(!shell.contains("withApplicationAt"))
print("PASS: workspace document and web view keep text replacement off, and a call uses only the current number")
}
}
