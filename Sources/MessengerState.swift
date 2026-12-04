import Foundation

/// Metadata only; never stores senders, chat IDs or message bodies.
struct MessengerState {
    var document: String?
    var count: Int?
    var unit = "items"
    var source = "title"
    var ready = false
    var loaded = false
    var sequence = 0
    var lastEventTime = -Double.infinity
    mutating func begin(_ id:String) {
        document=id;ready=false;loaded=true;sequence=0;source="title"
    }
    mutating func unload() {document=nil;ready=false;loaded=false;sequence=0}
    /// First snapshot and data-source changes establish a silent baseline.
    mutating func snapshot(document id:String,count next:Int?,unit nextUnit:String,source nextSource:String,ready nextReady:Bool)->Bool {
        guard loaded,document==id,next == nil || (0...999999).contains(next!),["messages","chats","items"].contains(nextUnit),["title","store","folder"].contains(nextSource) else {return false}
        let increased=ready && nextReady && source==nextSource && count != nil && next != nil && next!>count!
        ready=nextReady;unit=nextUnit;source=nextSource;count=next
        return increased
    }
    mutating func signal(document id:String,sequence next:Int,now:Double)->Bool {
        guard loaded,document==id,ready,next>sequence else {return false}
        sequence=next
        // Coalesce constructors and counter updates; no repeated alert storm.
        guard now-lastEventTime>=2 else {return false}
        lastEventTime=now;return true
    }
    mutating func reserveAlert(now:Double)->Bool {
        guard now-lastEventTime>=2 else {return false};lastEventTime=now;return true
    }
    var stale:Bool {!loaded || !ready}
}
