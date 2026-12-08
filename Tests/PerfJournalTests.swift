import Foundation
@main struct PerfJournalTests {
 static func lines(_ url:URL)->[[String:Any]] {
  guard let text=try? String(contentsOf:url,encoding:.utf8) else {return []}
  return text.split(separator:"\n").map{line in
   guard let object=try? JSONSerialization.jsonObject(with:Data(line.utf8)) as? [String:Any] else {preconditionFailure("not a JSON line: \(line)")}
   return object
  }
 }
 static func main() {
  // Names: letters, dots and dashes only. Nothing from the base fits through.
  for name in ["tab.telegram","island.ws-today-root","snapshot.workSpaceTodaySnapshot","bridge.cloudPull","app.ui-ready"] {precondition(PerfJournal.cleanName(name)==name,name)}
  for name in ["","79991234567","nav.c1","Иванов","nav today","a\"b",".nav","-nav","nav_today","nav/today","nav\n","+7 999 123-45-67",String(repeating:"a",count:49)] {precondition(PerfJournal.cleanName(name)==nil,name)}
  precondition(PerfJournal.cleanName(42)==nil && PerfJournal.cleanName(nil)==nil && PerfJournal.cleanName(["name":"x"])==nil)
  precondition(PerfJournal.cleanName(String(repeating:"a",count:48)) != nil)
  precondition(PerfJournal.cleanNumber(12.5)==12.5 && PerfJournal.cleanNumber(3)==3 && PerfJournal.cleanNumber(NSNumber(value:7))==7 && PerfJournal.cleanNumber(0)==0)
  precondition(PerfJournal.cleanNumber(Double.nan)==nil && PerfJournal.cleanNumber(Double.infinity)==nil && PerfJournal.cleanNumber(-1)==nil && PerfJournal.cleanNumber(1_000_000_001)==nil)
  precondition(PerfJournal.cleanNumber("5")==nil && PerfJournal.cleanNumber(nil)==nil && PerfJournal.cleanNumber(["ms":1])==nil)
  precondition(PerfJournal.line(stamp:"T",source:"app",name:"tab.max",values:["ms":12.345,"n":3,"mb":210.04,"other":9])=="{\"t\":\"T\",\"src\":\"app\",\"name\":\"tab.max\",\"ms\":12.3,\"n\":3,\"mb\":210.0}\n")
  precondition(PerfJournal.line(stamp:"T",source:"anything else",name:"x",values:["ms":Double.nan])=="{\"t\":\"T\",\"src\":\"app\",\"name\":\"x\"}\n")
  precondition(PerfJournal.tabName(0)=="workspace" && PerfJournal.tabName(1)=="telegram" && PerfJournal.tabName(2)=="max" && PerfJournal.tabName(3)=="whatsapp" && PerfJournal.tabName(9)=="other")
  precondition(PerfJournal.bridgeName("save")=="bridge.save" && PerfJournal.bridgeName("cloudPull")=="bridge.cloudPull")
  precondition(PerfJournal.bridgeName("perfLog")==nil && PerfJournal.bridgeName("perfJournal")==nil && PerfJournal.bridgeName("filePick")==nil && PerfJournal.bridgeName("cloudLogin")==nil)
  precondition(PerfJournal.bridgeName("79991234567")==nil && PerfJournal.bridgeName("Иванов")==nil && PerfJournal.bridgeName("")==nil)

  let root=FileManager.default.temporaryDirectory.appendingPathComponent("perf-journal-test-"+UUID().uuidString)
  defer {try? FileManager.default.removeItem(at:root)}
  let file=root.appendingPathComponent("Logs/performance.log"),previous=root.appendingPathComponent("Logs/performance.1.log")

  // Off: no folder, no file, nothing accepted.
  let journal=PerfJournal()
  journal.start(directory:root,enabled:false,build:191)
  journal.record("tab.telegram",["ms":10]);precondition(journal.ingest([["name":"nav.today","ms":5]])==0);journal.drain()
  precondition(!FileManager.default.fileExists(atPath:root.appendingPathComponent("Logs").path))
  precondition(journal.status()["enabled"] as? Bool==false && journal.status()["bytes"] as? Int==0)

  // On: one line per event, in order, with numbers only.
  journal.setEnabled(true)
  journal.record("tab.telegram",["ms":12.34])
  journal.record("bridge.save",since:PerfJournal.now()-0.2,slowOnly:true)
  journal.record("bridge.clipboard",since:PerfJournal.now(),slowOnly:true)
  journal.record("Иванов Иван +79991234567",["ms":1])
  let secret:[Any]=[
   ["name":"nav.today","ms":31.5,"n":2,"max":20,"note":"Иванов Иван","phone":"+79991234567"],
   ["name":"Иванов Иван","ms":1],["name":"fot.6392533","ms":1],["name":"refresh.today","ms":"770123456789"],
   ["name":"island.ws-today-root","ms":Double.infinity,"n":-4],"nav.today",["ms":5],42,
  ]
  precondition(journal.ingest(secret)==3)
  precondition(journal.ingest("nav.today")==0 && journal.ingest(nil)==0 && journal.ingest(["name":"nav.today"])==0)
  journal.drain()
  let rows=lines(file)
  precondition(rows.map{$0["name"] as? String ?? ""}==["journal.on","tab.telegram","bridge.save","nav.today","refresh.today","island.ws-today-root"],"\(rows)")
  precondition(rows.map{$0["src"] as? String ?? ""}==["app","app","app","page","page","page"])
  precondition(rows[1]["ms"] as? Double==12.3 && (rows[2]["ms"] as? Double ?? 0)>=200)
  precondition(rows[3]["ms"] as? Double==31.5 && rows[3]["n"] as? Int==2 && rows[3]["max"] as? Double==20)
  precondition(rows[4]["ms"]==nil && rows[5]["ms"]==nil && rows[5]["n"]==nil)
  for row in rows {
   precondition(Set(row.keys).isSubset(of:["t","src","name","ms","n","max","mb","build","os"]),"\(row)")
   for (key,value) in row where key != "t" && key != "src" && key != "name" {precondition(value is NSNumber,"\(key) is not a number")}
   precondition((row["t"] as? String ?? "").count>=20)
  }
  let text=(try? String(contentsOf:file,encoding:.utf8)) ?? ""
  for leak in ["Иванов","79991234567","770123456789","6392533","note","phone"] {precondition(!text.contains(leak),leak)}
  let mode=((try? FileManager.default.attributesOfItem(atPath:file.path))?[.posixPermissions] as? NSNumber)?.intValue ?? 0
  precondition(mode & 0o077==0,"journal must be private, mode \(String(mode,radix:8))")
  let status=journal.status()
  precondition(status["enabled"] as? Bool==true && (status["bytes"] as? Int ?? 0)==text.utf8.count && (status["path"] as? String ?? "").hasSuffix("Logs/performance.log"))

  // A page cannot flood the file with one message.
  let flood=(0..<500).map{_ in ["name":"frame.slow","ms":60.0] as [String:Any]}
  precondition(journal.ingest(flood)==PerfJournal.batchLimit)

  // Rotation: one previous file, both under the limit, the newest line is in the current one.
  for _ in 0..<16000 {journal.record("refresh.candidates-screen-long-name",["ms":1234.5,"n":100,"max":999.9])}
  journal.record("rotation.last",["n":1]);journal.drain()
  let size:(URL)->Int={((try? FileManager.default.attributesOfItem(atPath:$0.path))?[.size] as? NSNumber)?.intValue ?? -1}
  precondition(size(previous)>0 && size(previous)<=PerfJournal.fileLimit && size(file)>0 && size(file)<=PerfJournal.fileLimit,"\(size(previous)) \(size(file))")
  precondition(lines(file).last?["name"] as? String=="rotation.last")
  let kept=(try? FileManager.default.contentsOfDirectory(atPath:root.appendingPathComponent("Logs").path))?.sorted() ?? []
  precondition(kept==["performance.1.log","performance.log"],"\(kept)")
  precondition((journal.status()["bytes"] as? Int ?? 0)==size(previous)+size(file))

  // Off again: the file stops growing. A new session appends to what is there.
  journal.setEnabled(false);journal.drain()
  let frozen=size(file)
  journal.record("tab.max",["ms":1]);precondition(journal.ingest([["name":"nav.today"]])==0);journal.drain()
  precondition(size(file)==frozen)
  let next=PerfJournal()
  next.start(directory:root,enabled:true,build:191);next.drain()
  let started=lines(file).last ?? [:]
  precondition(started["name"] as? String=="session.start" && started["build"] as? Int==191 && size(file)>frozen)
  next.setEnabled(false);next.drain()
  print("PASS: journal names and numbers only, private file, page batch limit, size rotation with one previous file, off switch")
 }
}
