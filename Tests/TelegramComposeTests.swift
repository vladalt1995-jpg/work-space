import AppKit
import WebKit
final class ComposeRunner: NSObject, WKNavigationDelegate {
    var web: WKWebView!
    let source: String
    let png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
    init(source: String) { self.source = source }
    func start() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        web = WKWebView(frame: NSRect(x: 0, y: 0, width: 800, height: 600), configuration: config)
        web.navigationDelegate = self
        web.loadHTMLString("""
        <div id="MiddleColumn"><div class="Composer is-chat-composer">
        <div id="editable-message-text" class="ProseMirror" contenteditable="true"></div>
        <input id="file" type="file"><button class="main-button send" id="send">Send</button>
        </div></div>
        <script>
        window.editor=document.getElementById('editable-message-text');
        window.workSpaceRouteToken='fixture';window.sends=0;
        document.getElementById('send').addEventListener('click',()=>sends++);
        </script>
        """, baseURL: URL(string: "https://web.telegram.org/a/")!)
    }
    func fail(_ text: String) { fputs("FAIL: \(text)\n", stderr); exit(1) }
    func run(_ arguments: [String: Any], then: @escaping ([String: Any]) -> Void) {
        var inputs = arguments
        inputs["destination"] = "https://web.telegram.org/a/"
        inputs["token"] = "fixture"
        web.callAsyncJavaScript(source, arguments: inputs, in: nil, in: .page) { result in
            switch result {
            case .success(let raw):
                guard let value = raw as? [String: Any] else { self.fail("bad result \(String(describing: raw))"); return }
                then(value)
            case .failure(let error): self.fail(error.localizedDescription)
            }
        }
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        run(["text": "Здравствуйте", "photos": [Any](), "send": false]) { value in
            guard value["sent"] as? Bool == false else { self.fail("unconfirmed send \(value)"); return }
            self.web.evaluateJavaScript("JSON.stringify({text:editor.innerText,sends})") { raw, error in
                guard error == nil, let json = raw as? String, json.contains("Здравствуйте"), json.contains("\"sends\":0") else { self.fail("draft not inserted \(String(describing: raw))"); return }
                self.run(["text": "Здравствуйте", "photos": [["name": "pass.png", "mime": "image/png", "base64": self.png]], "send": true]) { value in
                    guard value["sent"] as? Bool == true, value["attached"] as? Int == 1 else { self.fail("confirmed send \(value)"); return }
                    self.web.evaluateJavaScript("sends") { raw, _ in
                        guard raw as? Int == 1 else { self.fail("send count \(String(describing: raw))"); return }
                        print("PASS: WebKit inserted the draft without sending, then attached the script photo and clicked send once after confirm.")
                        exit(0)
                    }
                }
            }
        }
    }
}
@main struct Tests {
    static func main() throws {
        let app = NSApplication.shared
        app.setActivationPolicy(.prohibited)
        let runner = ComposeRunner(source: try String(contentsOfFile: CommandLine.arguments[1], encoding: .utf8))
        runner.start()
        DispatchQueue.main.asyncAfter(deadline: .now() + 20) { runner.fail("WebKit timeout") }
        app.run()
        withExtendedLifetime(runner) {}
    }
}
