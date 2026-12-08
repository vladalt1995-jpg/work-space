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

/// Classic or stripe, light or dark. Kept in UserDefaults on this Mac: the workspace WebKit
/// store is not persistent, and the choice must not travel with the shared base.
enum ShellChoice {
    static let defaultsKey = "workspaceDesign"
    static let designs = ["classic", "stripe"]
    static let schemes = ["light", "dark"]
    /// Known values only; anything else is dropped.
    static func clean(_ raw: [String: Any]?) -> [String: String] {
        var result: [String: String] = [:]
        if let design = raw?["design"] as? String, designs.contains(design) { result["design"] = design }
        if let scheme = raw?["scheme"] as? String, schemes.contains(scheme) { result["scheme"] = scheme }
        return result
    }
    /// A save request on top of what is stored. Nil when a sent value is not a known one.
    static func merged(stored: [String: Any]?, request: [String: Any]) -> [String: String]? {
        var result = clean(stored)
        if let sent = request["design"] {
            guard let design = sent as? String, designs.contains(design) else { return nil }
            result["design"] = design
        }
        if let sent = request["scheme"] {
            guard let scheme = sent as? String, schemes.contains(scheme) else { return nil }
            result["scheme"] = scheme
        }
        return result
    }
    /// Runs before the page scripts. Fills localStorage only where the page has no value yet,
    /// so a choice made in this session survives a reload of the page.
    static func startScript(_ stored: [String: Any]?) -> String? {
        let choice = clean(stored)
        var lines: [String] = []
        if let design = choice["design"] { lines.append(fill("workspace.designSystem", design)) }
        if let scheme = choice["scheme"] { lines.append(fill("workspace.colorScheme", scheme)) }
        return lines.isEmpty ? nil : "try{" + lines.joined() + "}catch(e){}"
    }
    /// Palettes the top bar accepts: five classic ones and two for the stripe shell.
    static let chromePalettes = ["light", "graphite", "indigo", "emerald", "amber", "stripe-light", "stripe-dark"]
    /// Top bar palette for a stored stripe choice. Nil means the classic palette decides.
    static func chromePalette(_ stored: [String: Any]?) -> String? {
        let choice = clean(stored)
        guard choice["design"] == "stripe" else { return nil }
        return choice["scheme"] == "dark" ? "stripe-dark" : "stripe-light"
    }
    private static func fill(_ key: String, _ value: String) -> String {
        "if(!localStorage.getItem('" + key + "'))localStorage.setItem('" + key + "','" + value + "');"
    }
}
