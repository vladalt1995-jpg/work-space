import AppKit
import Foundation
import WebKit

// MAX clicks a download URL that immediately redirects to the file bytes.
// WKDownload cancels that redirect unless the delegate allows it, so the file never arrives.
final class Runner: NSObject, WKNavigationDelegate, WKDownloadDelegate {
    let port: Int
    let root = FileManager.default.temporaryDirectory.appendingPathComponent("max-download-" + UUID().uuidString)
    var web: WKWebView!
    var sawRedirect = false
    var stage = 0
    init(port: Int) { self.port = port }
    func start() throws {
        try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        web = WKWebView(frame: NSRect(x: 0, y: 0, width: 800, height: 600), configuration: config)
        web.navigationDelegate = self
        web.load(URLRequest(url: URL(string: "http://127.0.0.1:\(port)/")!))
    }
    func fail(_ message: String) {
        fputs("FAIL: \(message)\n", stderr)
        try? FileManager.default.removeItem(at: root)
        exit(1)
    }
    func cancelledByDownload(_ error: Error) -> Bool {
        let ns = error as NSError
        if ns.domain == NSURLErrorDomain && ns.code == NSURLErrorCancelled { return true }
        return ns.domain == "WKErrorDomain" && ns.code == 102
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if stage == 2 && cancelledByDownload(error) { return }
        fail(error.localizedDescription)
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if stage == 2 && cancelledByDownload(error) { return }
        fail(error.localizedDescription)
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if stage == 2 { fail("showable PDF replaced the page instead of saving"); return }
        stage = 1
        web.startDownload(using: URLRequest(url: URL(string: "http://127.0.0.1:\(port)/file")!)) { download in download.delegate = self }
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if MessengerDownloadPolicy.shouldDownload(portal: true, pageHost: webView.url?.host, shouldPerformDownload: action.shouldPerformDownload, url: action.request.url) {
            decisionHandler(.download)
            return
        }
        decisionHandler(.allow)
    }
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        let disposition = (response.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition")
        let save = MessengerDownloadPolicy.saveResponse(portal: true, mimeType: response.response.mimeType, disposition: disposition, canShow: response.canShowMIMEType)
        decisionHandler(save ? .download : .allow)
    }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }
    func download(_ download: WKDownload, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, decisionHandler: @escaping (WKDownload.RedirectPolicy) -> Void) {
        sawRedirect = true
        // Production allows https CDN redirects. This fixture is loopback http because a self-signed WKDownload handshake does not finish.
        let loopback = request.url?.scheme == "http" && request.url?.host == "127.0.0.1"
        decisionHandler(MessengerDownloadPolicy.allowRedirect(request.url) || loopback ? .allow : .cancel)
    }
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let raw = stage == 2 ? MessengerDownloadPolicy.filename(suggested: suggestedFilename, mimeType: response.mimeType) : "note.bin"
        completionHandler(root.appendingPathComponent((raw as NSString).lastPathComponent))
    }
    func downloadDidFinish(_ download: WKDownload) {
        if stage == 1 {
            do {
                let bytes = try Data(contentsOf: root.appendingPathComponent("note.bin"))
                guard sawRedirect, bytes == Data("MAX-FILE".utf8) else { fail("redirect was not saved"); return }
                stage = 2
                web.load(URLRequest(url: URL(string: "http://127.0.0.1:\(port)/scan.pdf")!))
            } catch { fail(error.localizedDescription) }
            return
        }
        do {
            let files = try FileManager.default.contentsOfDirectory(at: root, includingPropertiesForKeys: nil)
            var saved = false
            for url in files where url.lastPathComponent != "note.bin" {
                if try Data(contentsOf: url).starts(with: Data("%PDF".utf8)) { saved = true }
            }
            guard saved else { fail("pdf bytes were not saved"); return }
            try? FileManager.default.removeItem(at: root)
            print("PASS: MAX download follows the CDN redirect and saves a showable PDF")
            exit(0)
        } catch { fail(error.localizedDescription) }
    }
    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) { fail(error.localizedDescription) }
}

@main struct Tests {
    static func main() {
        guard CommandLine.arguments.count == 2, let port = Int(CommandLine.arguments[1]) else {
            fputs("FAIL: missing port\n", stderr)
            exit(1)
        }
        let app = NSApplication.shared
        app.setActivationPolicy(.prohibited)
        let runner = Runner(port: port)
        do { try runner.start() } catch { runner.fail(error.localizedDescription) }
        DispatchQueue.main.asyncAfter(deadline: .now() + 20) { runner.fail("timed out before the redirected file and PDF were saved") }
        app.run()
        withExtendedLifetime(runner) {}
    }
}
