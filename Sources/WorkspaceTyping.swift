import AppKit
import WebKit

enum WorkspaceTyping {
    static func disableReplacement(on web: WKWebView) {
        setFlag(web, "setAutomaticTextReplacementEnabled:", false)
        turnOffIfOn(web, "toggleContinuousSpellChecking:")
        turnOffIfOn(web, "toggleAutomaticSpellingCorrection:")
    }

    static func replacementDisabled(_ web: WKWebView) -> Bool {
        !flag(web, "isAutomaticTextReplacementEnabled")
            && menuState(web, "toggleContinuousSpellChecking:") != 1
            && menuState(web, "toggleAutomaticSpellingCorrection:") != 1
    }

    private static func setFlag(_ web: WKWebView, _ name: String, _ value: Bool) {
        let sel = NSSelectorFromString(name)
        guard web.responds(to: sel) else { return }
        typealias Setter = @convention(c) (AnyObject, Selector, Bool) -> Void
        unsafeBitCast(web.method(for: sel), to: Setter.self)(web, sel, value)
    }

    private static func flag(_ web: WKWebView, _ name: String) -> Bool {
        let sel = NSSelectorFromString(name)
        guard web.responds(to: sel) else { return false }
        typealias Getter = @convention(c) (AnyObject, Selector) -> Bool
        return unsafeBitCast(web.method(for: sel), to: Getter.self)(web, sel)
    }

    private static func menuState(_ web: WKWebView, _ action: String) -> Int {
        let item = NSMenuItem(title: "", action: NSSelectorFromString(action), keyEquivalent: "")
        let sel = NSSelectorFromString("validateUserInterfaceItem:")
        guard web.responds(to: sel) else { return 0 }
        typealias Validate = @convention(c) (AnyObject, Selector, AnyObject) -> Bool
        _ = unsafeBitCast(web.method(for: sel), to: Validate.self)(web, sel, item)
        return item.state.rawValue
    }

    private static func turnOffIfOn(_ web: WKWebView, _ action: String) {
        guard menuState(web, action) == 1 else { return }
        let sel = NSSelectorFromString(action)
        guard web.responds(to: sel) else { return }
        typealias Toggle = @convention(c) (AnyObject, Selector, Any?) -> Void
        unsafeBitCast(web.method(for: sel), to: Toggle.self)(web, sel, nil)
    }
}
