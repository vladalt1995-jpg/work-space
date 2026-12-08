import Foundation

/// WKWebView's default desktop UA omits Safari's Version token. WhatsApp interprets
/// that omission as an obsolete browser. Use the installed Safari version while
/// retaining the actual WebKit engine identity; never pretend to be Chromium.
enum PortalIdentity {
    static func whatsAppUserAgent(base: String, safariVersion: String) -> String {
        if base.range(of: "Version/[0-9]+(?:\\.[0-9]+)*.*Safari/", options: .regularExpression) != nil { return base }
        let version = safariVersion.range(of: "^[0-9]+(?:\\.[0-9]+)*$", options: .regularExpression) != nil ? safariVersion : "17.0"
        let trimmed = base.replacingOccurrences(of: " Safari/[^ ]+", with: "", options: .regularExpression)
        return trimmed + " Version/" + version + " Safari/605.1.15"
    }
    static var installedSafariVersion: String {
        for path in ["/Applications/Safari.app", "/System/Applications/Safari.app"] {
            if let bundle = Bundle(path: path), let version = bundle.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String {
                return version
            }
        }
        return "17.0"
    }
}

// Only the active, trusted top-level messenger and its same-origin frame may ask.
enum PortalCapabilities {
    static let hosts=[1:"web.telegram.org",2:"web.max.ru",3:"web.whatsapp.com"]
    static func mediaAllowed(service:Int,page:URL?,originProtocol:String,originHost:String,frameProtocol:String,frameHost:String)->Bool {
        guard let expected=hosts[service] else{return false}
        return page?.scheme == "https" && page?.host == expected && originProtocol == "https" && originHost == expected && frameProtocol == "https" && frameHost == expected
    }
    /// http(s) that is not this messenger's own site leaves the WKWebView for the Mac browser.
    static func opensOutsideMessenger(pageHost: String?, url: URL) -> Bool {
        guard let scheme = url.scheme?.lowercased(), scheme == "http" || scheme == "https", let host = url.host?.lowercased(), !host.isEmpty else { return false }
        guard let pageHost = pageHost?.lowercased(), hosts.values.contains(pageHost) else { return false }
        return host != pageHost
    }
}

/// Telegram is pane 1 and MAX is pane 2. Workspace (0) and WhatsApp (3) stay single-view.
enum MessengerSplit {
    static let minimumPane:CGFloat=400
    static let divider:CGFloat=1
    /// Telegram keeps a little more than half so its chat list stays usable.
    static let defaultFraction:CGFloat=0.56
    enum Placement:Equatable {case single,pair(CGFloat)}
    static func panes(enabled: Bool) -> [Int] { enabled ? [1, 2] : [] }
    static func clearsOnTab(_ tab: Int) -> Bool { tab == 0 || tab == 3 }
    static func layout(width:CGFloat,fraction:CGFloat,divider:CGFloat=MessengerSplit.divider)->Placement {
        let bar=max(divider,1)
        guard width>=minimumPane*2+bar else {return .single}
        let span=width-bar
        let proposed=span*min(max(fraction,0.3),0.7)
        let left=min(max(proposed,minimumPane),span-minimumPane)
        return .pair(left)
    }
}

/// ⌘1…⌘4 follow the tab order on the bar: Work Space, Telegram, MAX, WhatsApp.
enum TabShortcut {
    static let titles = ["Work Space", "Telegram", "MAX", "WhatsApp"]
    static func keyEquivalent(tab: Int) -> String { titles.indices.contains(tab) ? String(tab + 1) : "" }
    static func hint(tab: Int) -> String {
        let digit = keyEquivalent(tab: tab)
        return digit.isEmpty ? "" : "⌘" + digit
    }
}
