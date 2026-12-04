import Foundation
@main struct MessengerStateTests {
 static func main() {
  var s=MessengerState();let a=UUID().uuidString,b=UUID().uuidString
  s.begin(a)
  precondition(!s.snapshot(document:a,count:42,unit:"chats",source:"title",ready:true))
  precondition(s.count==42 && !s.stale)
  precondition(s.snapshot(document:a,count:43,unit:"chats",source:"title",ready:true))
  precondition(s.reserveAlert(now:100));precondition(!s.signal(document:a,sequence:1,now:100.2))
  precondition(!s.signal(document:a,sequence:1,now:104))
  precondition(s.signal(document:a,sequence:2,now:104))
  precondition(!s.snapshot(document:b,count:400,unit:"chats",source:"title",ready:true));precondition(s.count==43)
  precondition(!s.snapshot(document:a,count:9999999,unit:"chats",source:"title",ready:true));precondition(s.count==43)
  precondition(!s.snapshot(document:a,count:100,unit:"messages",source:"store",ready:true))
  precondition(!s.snapshot(document:a,count:0,unit:"messages",source:"store",ready:true))
  s.unload();precondition(s.stale);precondition(!s.signal(document:a,sequence:3,now:110))
  s.begin(b);precondition(!s.snapshot(document:b,count:200,unit:"messages",source:"title",ready:true))
  precondition(!s.signal(document:a,sequence:4,now:114))
  s.begin(a);precondition(!s.snapshot(document:a,count:5,unit:"chats",source:"folder",ready:true));precondition(s.snapshot(document:a,count:6,unit:"chats",source:"folder",ready:true));precondition(!s.snapshot(document:a,count:0,unit:"chats",source:"folder",ready:true))
  print("PASS: quiet initial sync, source changes, old document rejection, unread decreases, unload, duplicate event and burst suppression")
 }
}
