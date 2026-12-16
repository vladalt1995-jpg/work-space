import AppKit
import WebKit
import UserNotifications

// This bridge accepts only unread metadata from the matching, top-level service.
final class MessengerReceiver: NSObject, WKScriptMessageHandler {
    weak var owner: AppDelegate?
    init(_ owner: AppDelegate) { self.owner=owner }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) { owner?.receiveMessenger(message) }
}

extension AppDelegate {
    func installMessengerObserver(_ config: WKWebViewConfiguration, index: Int) {
        config.userContentController.add(MessengerReceiver(self), name:"messengerEvents")
        guard let metadata=Bundle.main.url(forResource:"messenger-metadata",withExtension:"js"),let telegram=Bundle.main.url(forResource:"telegram-unread",withExtension:"js"),let folder=try? String(contentsOf:telegram),let maxURL=Bundle.main.url(forResource:"max-unread",withExtension:"js"),let maxFolder=try? String(contentsOf:maxURL),let observer=Bundle.main.url(forResource:"messenger-observer",withExtension:"js"),let first=try? String(contentsOf:metadata),let second=try? String(contentsOf:observer) else {return}
        let options:[String:Any] = ["service":index,"permission":messengerPermission,"enabled":messengerAlerts]
        let json=String(data:try! JSONSerialization.data(withJSONObject:options),encoding:.utf8)!
        config.userContentController.addUserScript(WKUserScript(source:"(()=>{const workSpaceMessengerConfig=\(json);\n\(first)\n\(folder)\n\(maxFolder)\n\(second)\n})();",injectionTime:.atDocumentStart,forMainFrameOnly:true))
    }
    var messengerAlerts: Bool { UserDefaults.standard.object(forKey:"messengerAlerts") as? Bool ?? true }
    func refreshMessengerPermission() {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            DispatchQueue.main.async {
                self.messengerPermission = settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional ? "granted" : settings.authorizationStatus == .denied ? "denied" : "default"
                let options:[String:Any] = ["permission":self.messengerPermission,"enabled":self.messengerAlerts]
                for web in self.portals.values {web.callAsyncJavaScript("window.__workSpaceMessenger?.setOptions(options)",arguments:["options":options],in:nil,in:.page,completionHandler:nil)}
            }
        }
    }
    func receiveMessenger(_ message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame,let index=portals.first(where:{$0.value === message.webView})?.key,
              let expected=URL(string:portalURLs[index]!)?.host,message.frameInfo.securityOrigin.protocol == "https",message.frameInfo.securityOrigin.host == expected,
              let data=message.body as? [String:Any],data.count <= 8,Set(data.keys).isSubset(of:["doc","kind","count","unit","source","ready","sequence"]),let doc=data["doc"] as? String,doc.count==36,UUID(uuidString:doc) != nil,let kind=data["kind"] as? String else {return}
        if index == 1 && !telegramOrigin(message.frameInfo.securityOrigin) { return }
        let incomingCall = index == 1 && kind == "call"
        var state=messengerStates[index] ?? MessengerState()
        var alert=false
        if kind == "begin" {state.begin(doc)}
        else if kind == "snapshot",let ready=data["ready"] as? Bool,let unit=data["unit"] as? String,let source=data["source"] as? String {
            let count=data["count"] is NSNull ? nil : data["count"] as? Int
            let grew=state.snapshot(document:doc,count:count,unit:unit,source:source,ready:ready)
            if grew {alert=state.reserveAlert(now:ProcessInfo.processInfo.systemUptime)}
        } else if kind == "message" || incomingCall,let sequence=data["sequence"] as? Int,(1...1000000000).contains(sequence) {
            alert=state.signal(document:doc,sequence:sequence,now:ProcessInfo.processInfo.systemUptime)
        }
        messengerStates[index]=state
        if state.ready,let web=portals[index],current !== web {web.removeFromSuperview()}
        tabs.updateUnread(index:index,count:state.count,unit:state.unit,stale:state.stale)
        if alert {notifyMessenger(index, incomingCall: incomingCall)}
    }
    func notifyMessenger(_ index:Int, test:Bool=false, incomingCall:Bool=false) {
        guard messengerAlerts,messengerPermission == "granted" else {return}
        if !test && NSApp.isActive && current === portals[index] {return}
        let content=UNMutableNotificationContent()
        content.title=[1:"Telegram",2:"MAX",3:"WhatsApp"][index] ?? "Work Space"
        content.body = incomingCall ? "Входящий звонок. Откройте Telegram в Work Space." :
            (test ? "Проверка уведомлений Work Space." : "Есть новые сообщения. Откройте мессенджер в Work Space.")
        content.userInfo=["workMessenger":index]
        content.sound = NotificationAudio().sound
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier:"work-messenger-\(index)",content:content,trigger:nil)) { error in
            if error != nil {DispatchQueue.main.async {self.banner.stringValue="Не удалось показать уведомление мессенджера"}}
        }
    }
    func testMessengerNotification(_ reply: @escaping (Any?,String?)->Void) {
        let center=UNUserNotificationCenter.current(),id="work-messenger-test-"+UUID().uuidString
        let content=UNMutableNotificationContent();content.title="Work Space";content.body="Проверка уведомлений Work Space.";content.sound = NotificationAudio().sound
        content.userInfo=["workMessenger":1]
        center.add(UNNotificationRequest(identifier:id,content:content,trigger:nil)) { error in
            if let error=error {DispatchQueue.main.async {reply(nil,error.localizedDescription)};return}
            DispatchQueue.main.asyncAfter(deadline:.now()+1) {
                center.getDeliveredNotifications { delivered in
                    DispatchQueue.main.async {reply(["delivered":delivered.contains {$0.request.identifier==id}],nil)}
                }
            }
        }
    }
    func messengerSettings(_ reply: @escaping (Any?,String?)->Void) {
        refreshMessengerPermission()
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            let status=settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional ? "Разрешены" : settings.authorizationStatus == .denied ? "Запрещены в macOS" : "Требуется разрешение macOS"
            DispatchQueue.main.async {reply(["enabled":self.messengerAlerts,"permission":status,"audio":NotificationAudio().settings],nil)}
        }
    }
}
