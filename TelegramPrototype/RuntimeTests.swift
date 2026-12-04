import Foundation
@main struct Tests {
 static func main() throws {
  let runtime = try TelegramRuntime(libraryURL:URL(fileURLWithPath:CommandLine.arguments[1]))
  runtime.onEvent = { event in
   if event["@type"] as? String == "updateAuthorizationState",let state = event["authorization_state"] as? [String:Any] {
    if state["@type"] as? String == "authorizationStateWaitTdlibParameters" {print("PASS: actual TDLib requests parameters; no credentials, login, or production storage accessed");runtime.send(["@type":"close"])}
    if state["@type"] as? String == "authorizationStateClosed" {print("PASS: TDLib closes cleanly");exit(0)}
   }
  }
  runtime.start();runtime.send(["@type":"setLogVerbosityLevel","new_verbosity_level":0]);runtime.send(["@type":"getAuthorizationState"])
  DispatchQueue.main.asyncAfter(deadline:.now()+15){fputs("FAIL: TDLib startup timeout\n",stderr);exit(1)}
  RunLoop.main.run()
 }
}
