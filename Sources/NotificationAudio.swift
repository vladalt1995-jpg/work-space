import AppKit
import UserNotifications

struct NotificationAudio {
    static let choices = [("soft","Мягкий сигнал"),("bell","Колокольчик"),("double","Двойной сигнал"),("drop","Капля"),("none","Без звука")]
    let defaults:UserDefaults
    let resources:URL
    init(defaults:UserDefaults = .standard,resources:URL = Bundle.main.resourceURL!) {self.defaults=defaults;self.resources=resources}
    var selection:String {
        let value=defaults.string(forKey:"notificationSound") ?? "soft"
        return Self.choices.contains(where:{$0.0==value}) ? value : "soft"
    }
    var volume:Int {
        guard let value=defaults.object(forKey:"notificationVolume") as? Double,value.isFinite else {return 70}
        return Int((min(100,max(0,value))/5).rounded())*5
    }
    func file(selection:String,volume:Int)->URL? {
        guard selection != "none",volume>0 else {return nil}
        return resources.appendingPathComponent(String(format:"WorkSpace-v1-%@-%03d.wav",selection,volume))
    }
    var file:URL? {file(selection:selection,volume:volume)}
    var sound:UNNotificationSound? {file.map {UNNotificationSound(named:UNNotificationSoundName(rawValue:$0.lastPathComponent))}}
    func save(selection:String,volume:Double)throws {
        guard Self.choices.contains(where:{$0.0==selection}),volume.isFinite,(0...100).contains(volume) else {throw AudioError.invalid}
        let level=Int((volume/5).rounded())*5
        if let url=file(selection:selection,volume:level),!FileManager.default.fileExists(atPath:url.path) {throw AudioError.missing}
        defaults.set(selection,forKey:"notificationSound");defaults.set(level,forKey:"notificationVolume")
    }
    var settings:[String:Any] {["sound":selection,"volume":volume,"sounds":Self.choices.map {["id":$0.0,"label":$0.1]}]}
    enum AudioError:LocalizedError {
        case invalid,missing
        var errorDescription:String? {self == .invalid ? "Выберите звук и громкость от 0 до 100%." : "Не найден файл звука. Повторите установку приложения."}
    }
}
