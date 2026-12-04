import AppKit
import UserNotifications
@main struct NotificationAudioTests {
 static func main()throws {
  let suite="WorkSpace.AudioTests."+UUID().uuidString
  let defaults=UserDefaults(suiteName:suite)!
  defer {defaults.removePersistentDomain(forName:suite)}
  let audio=NotificationAudio(defaults:defaults,resources:URL(fileURLWithPath:CommandLine.arguments[1]))
  precondition(audio.selection=="soft" && audio.volume==70)
  for choice in NotificationAudio.choices {
   for volume in stride(from:0,through:100,by:5) {
    try audio.save(selection:choice.0,volume:Double(volume))
    precondition(audio.selection==choice.0 && audio.volume==volume)
    precondition((audio.sound==nil)==(volume==0 || choice.0=="none"))
    if let file=audio.file {precondition(FileManager.default.fileExists(atPath:file.path));precondition(NSSound(contentsOf:file,byReference:false) != nil)}
   }
  }
  try audio.save(selection:"bell",volume:35)
  let reopened=NotificationAudio(defaults:UserDefaults(suiteName:suite)!,resources:audio.resources)
  precondition(reopened.selection=="bell" && reopened.volume==35)
  for value in [-1.0,101.0,Double.nan,Double.infinity] {
   do {try audio.save(selection:"soft",volume:value);fatalError("Invalid volume accepted")}catch {}
   precondition(audio.selection=="bell" && audio.volume==35)
  }
  do {try audio.save(selection:"../secret",volume:50);fatalError("Unknown sound accepted")}catch {}
  let missing=NotificationAudio(defaults:defaults,resources:audio.resources.appendingPathComponent("missing"))
  do {try missing.save(selection:"soft",volume:50);fatalError("Missing resource accepted")}catch {}
  precondition(audio.selection=="bell" && audio.volume==35)
  print("PASS: all sound/volume resources decode, silent modes, persisted preferences, invalid/missing resources preserve settings")
 }
}
