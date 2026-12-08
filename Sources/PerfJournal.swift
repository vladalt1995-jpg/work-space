import Foundation
#if canImport(os)
import os
#endif

/// Local performance journal: operation names, durations and counters, nothing else.
/// One JSON object per line in `<app directory>/Logs/performance.log`, rotated by size.
/// It never leaves this Mac. Text from the base cannot enter it: a name is ASCII letters,
/// dots and dashes only, and every other field is a number.
final class PerfJournal {
    static let shared = PerfJournal()
    static let defaultsKey = "workspacePerfJournal"
    static let fileName = "performance.log"
    static let previousFileName = "performance.1.log"
    /// An operation is worth a line of its own from this duration on.
    static let slowMilliseconds = 50.0
    /// The main thread held for this long is a visible freeze.
    static let stallMilliseconds = 100.0
    /// Bytes per file. One previous file is kept, so the journal stays under twice this.
    static let fileLimit = 1_000_000
    /// Events accepted from the page in one message.
    static let batchLimit = 200
    static let numberKeys = ["ms", "n", "max", "mb", "build", "os"]
    static let tabNames = ["workspace", "telegram", "max", "whatsapp"]
    /// Bridge actions that wait for the person (file panels, sign-in): their duration is not a performance figure.
    static let waitsForUser: Set<String> = ["updateFile", "filePick", "fileDownload", "documentsChooseRoot", "documentsImport", "download", "cloudLogin", "updateInstall"]

    private let queue = DispatchQueue(label: "local.workplatform.perf-journal", qos: .utility)
    private let lock = NSLock()
    private var on = false
    private var directory: URL?
    private var handle: FileHandle?
    private var written = 0
    private var memoryTimer: DispatchSourceTimer?
    private let stamp: ISO8601DateFormatter = {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        formatter.timeZone = TimeZone.current
        return formatter
    }()

    static func now() -> TimeInterval { ProcessInfo.processInfo.systemUptime }
    static func tabName(_ index: Int) -> String { tabNames.indices.contains(index) ? tabNames[index] : "other" }
    /// Journal name for a bridge action, or nil when the action is not timed.
    static func bridgeName(_ action: String) -> String? {
        guard cleanName(action) != nil, !action.hasPrefix("perf"), !waitsForUser.contains(action) else { return nil }
        return cleanName("bridge." + action)
    }
    static func storedEnabled(_ defaults: UserDefaults = .standard) -> Bool { defaults.object(forKey: defaultsKey) as? Bool ?? true }

    var enabled: Bool {
        lock.lock(); defer { lock.unlock() }
        return on
    }
    var fileURL: URL? {
        lock.lock(); defer { lock.unlock() }
        return directory?.appendingPathComponent(PerfJournal.fileName)
    }

    /// `directory` is the application folder; the journal lives in its `Logs` subfolder.
    func start(directory root: URL, enabled: Bool, build: Double = 0) {
        lock.lock()
        directory = root.appendingPathComponent("Logs", isDirectory: true)
        on = enabled
        lock.unlock()
        guard enabled else { return }
        record("session.start", ["build": build, "os": Double(ProcessInfo.processInfo.operatingSystemVersion.majorVersion)])
        startMemorySamples()
    }

    func setEnabled(_ value: Bool) {
        lock.lock()
        let changed = on != value
        on = value
        lock.unlock()
        guard changed else { return }
        if value {
            record("journal.on")
            startMemorySamples()
        } else {
            memoryTimer?.cancel()
            memoryTimer = nil
            queue.async { self.close() }
        }
    }

    /// Duration since `started` (a value of `PerfJournal.now()`). With `slowOnly`, quick operations leave no line.
    func record(_ name: String, since started: TimeInterval, slowOnly: Bool = false) {
        let milliseconds = (PerfJournal.now() - started) * 1000
        if slowOnly && milliseconds < PerfJournal.slowMilliseconds { return }
        record(name, ["ms": milliseconds])
    }

    func record(_ name: String, _ values: [String: Double] = [:], source: String = "app") {
        guard enabled, let clean = PerfJournal.cleanName(name) else { return }
        let time = Date()
        queue.async { self.append(PerfJournal.line(stamp: self.stamp.string(from: time), source: source, name: clean, values: values)) }
        #if canImport(os)
        os_signpost(.event, log: PerfJournal.signposts, name: "operation", "%{public}@ %.1f ms", clean as NSString, values["ms"] ?? 0)
        #endif
    }

    /// A batch from the page: `[{name, ms?, n?, max?}]`. Anything that is not a clean name with numbers is dropped.
    @discardableResult
    func ingest(_ raw: Any?) -> Int {
        guard enabled, let rows = raw as? [Any] else { return 0 }
        var accepted = 0
        for row in rows.prefix(PerfJournal.batchLimit) {
            guard let fields = row as? [String: Any], let name = PerfJournal.cleanName(fields["name"]) else { continue }
            var values: [String: Double] = [:]
            for key in ["ms", "n", "max"] { if let number = PerfJournal.cleanNumber(fields[key]) { values[key] = number } }
            record(name, values, source: "page")
            accepted += 1
        }
        return accepted
    }

    /// For the settings card: state, size on disk and where the file is.
    func status() -> [String: Any] {
        drain()
        let url = fileURL
        var bytes = 0
        if let folder = url?.deletingLastPathComponent() {
            for name in [PerfJournal.fileName, PerfJournal.previousFileName] {
                let size = (try? FileManager.default.attributesOfItem(atPath: folder.appendingPathComponent(name).path))?[.size] as? NSNumber
                bytes += size?.intValue ?? 0
            }
        }
        return ["enabled": enabled, "bytes": bytes, "path": PerfJournal.displayPath(url)]
    }

    /// Waits until everything recorded so far is in the file.
    func drain() { queue.sync {} }

    // MARK: Rules

    /// ASCII letters, dots and dashes, starting with a letter, 48 characters at most. No digits, so no phone, sum or id fits.
    static func cleanName(_ raw: Any?) -> String? {
        guard let name = raw as? String, !name.isEmpty, name.utf8.count <= 48, let first = name.utf8.first, isLetter(first) else { return nil }
        for byte in name.utf8 where !(isLetter(byte) || byte == 46 || byte == 45) { return nil }
        return name
    }
    private static func isLetter(_ byte: UInt8) -> Bool { (byte >= 65 && byte <= 90) || (byte >= 97 && byte <= 122) }

    /// A finite number from 0 to a billion; everything else is not a measurement.
    static func cleanNumber(_ raw: Any?) -> Double? {
        let value: Double
        if let number = raw as? Double { value = number }
        else if let number = raw as? Int { value = Double(number) }
        else if let number = raw as? NSNumber { value = number.doubleValue }
        else { return nil }
        guard value.isFinite, value >= 0, value <= 1_000_000_000 else { return nil }
        return value
    }

    static func line(stamp: String, source: String, name: String, values: [String: Double]) -> String {
        var text = "{\"t\":\"" + stamp + "\",\"src\":\"" + (source == "page" ? "page" : "app") + "\",\"name\":\"" + name + "\""
        for key in numberKeys {
            guard let value = cleanNumber(values[key]) else { continue }
            text += ",\"" + key + "\":" + (key == "ms" || key == "max" || key == "mb" ? String(format: "%.1f", value) : String(format: "%.0f", value))
        }
        return text + "}\n"
    }

    static func displayPath(_ url: URL?) -> String {
        guard let path = url?.path else { return "" }
        let home = NSHomeDirectory()
        return path.hasPrefix(home) ? "~" + path.dropFirst(home.count) : path
    }

    // MARK: File

    private func append(_ line: String) {
        guard let data = line.data(using: .utf8), let folder = directory else { return }
        do {
            if handle == nil { try open(folder) }
            if written + data.count > PerfJournal.fileLimit { try rotate(folder) }
            try handle?.write(contentsOf: data)
            written += data.count
        } catch {
            close()
        }
    }

    private func open(_ folder: URL) throws {
        let manager = FileManager.default
        try manager.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        let file = folder.appendingPathComponent(PerfJournal.fileName)
        if !manager.fileExists(atPath: file.path) {
            guard manager.createFile(atPath: file.path, contents: nil, attributes: [.posixPermissions: 0o600]) else { throw CocoaError(.fileWriteUnknown) }
        }
        let opened = try FileHandle(forWritingTo: file)
        written = Int(try opened.seekToEnd())
        handle = opened
    }

    private func rotate(_ folder: URL) throws {
        close()
        let manager = FileManager.default
        let previous = folder.appendingPathComponent(PerfJournal.previousFileName)
        if manager.fileExists(atPath: previous.path) { try manager.removeItem(at: previous) }
        try manager.moveItem(at: folder.appendingPathComponent(PerfJournal.fileName), to: previous)
        try open(folder)
    }

    private func close() {
        try? handle?.close()
        handle = nil
        written = 0
    }

    // MARK: Samples

    /// Memory of the application process itself. WebKit pages run in their own processes and are not included.
    private func startMemorySamples() {
        guard memoryTimer == nil else { return }
        let timer = DispatchSource.makeTimerSource(queue: queue)
        timer.schedule(deadline: .now() + 20, repeating: 300, leeway: .seconds(10))
        timer.setEventHandler { [weak self] in
            if let megabytes = PerfJournal.residentMegabytes() { self?.record("memory.app", ["mb": megabytes]) }
        }
        timer.resume()
        memoryTimer = timer
    }

    static func residentMegabytes() -> Double? {
        #if canImport(Darwin)
        var info = mach_task_basic_info()
        var count = mach_msg_type_number_t(MemoryLayout<mach_task_basic_info>.size / MemoryLayout<natural_t>.size)
        let status = withUnsafeMutablePointer(to: &info) { pointer in
            pointer.withMemoryRebound(to: integer_t.self, capacity: Int(count)) {
                task_info(mach_task_self_, task_flavor_t(MACH_TASK_BASIC_INFO), $0, &count)
            }
        }
        return status == KERN_SUCCESS ? Double(info.resident_size) / 1_048_576 : nil
        #else
        return nil
        #endif
    }

    #if canImport(Darwin)
    private var mainObserver: CFRunLoopObserver?
    /// Run loop passes of the main thread that stay busy too long: the native side of a frozen window.
    func watchMainThread() {
        guard mainObserver == nil else { return }
        var woke = PerfJournal.now()
        let activities = CFRunLoopActivity.afterWaiting.rawValue | CFRunLoopActivity.beforeWaiting.rawValue
        let observer = CFRunLoopObserverCreateWithHandler(kCFAllocatorDefault, activities, true, 0) { [weak self] _, activity in
            if activity == .afterWaiting { woke = PerfJournal.now(); return }
            let busy = (PerfJournal.now() - woke) * 1000
            if busy >= PerfJournal.stallMilliseconds { self?.record("main.busy", ["ms": busy]) }
        }
        CFRunLoopAddObserver(CFRunLoopGetMain(), observer, .commonModes)
        mainObserver = observer
    }
    #endif

    #if canImport(os)
    private static let signposts = OSLog(subsystem: Bundle.main.bundleIdentifier ?? "WorkSpace", category: "performance")
    #endif
}
