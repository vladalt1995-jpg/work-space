import AppKit
import AVFoundation
import WebKit
import UserNotifications
import CryptoKit
import UniformTypeIdentifiers

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandlerWithReply, WKDownloadDelegate, UNUserNotificationCenterDelegate, NSSplitViewDelegate {
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        guard let service=portals.first(where:{$0.value === webView})?.key,PortalCapabilities.mediaAllowed(service:service,page:webView.url,originProtocol:origin.protocol,originHost:origin.host,frameProtocol:frame.securityOrigin.protocol,frameHost:frame.securityOrigin.host) else { decisionHandler(.deny); return }
        if service == 1 {
            // macOS permission for Work Space isn't consent for this site.
            guard frame.isMainFrame, current === webView, webView.window?.isKeyWindow == true,
                  TelegramWebPolicy.trusted(webView.url), telegramOrigin(origin), telegramOrigin(frame.securityOrigin)
            else { decisionHandler(.deny); return }
            decisionHandler(.prompt)
            return
        }
        decideMessengerMedia(type, decisionHandler)
    }
    func telegramOrigin(_ origin: WKSecurityOrigin) -> Bool {
        TelegramWebPolicy.trustedOrigin(scheme: origin.protocol, host: origin.host, port: origin.port)
    }
    func decideMessengerMedia(_ type: WKMediaCaptureType, _ decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        let kinds: [AVMediaType]
        switch type {
        case .camera: kinds = [.video]
        case .microphone: kinds = [.audio]
        case .cameraAndMicrophone: kinds = [.video, .audio]
        @unknown default: kinds = [.audio]
        }
        func decide(_ index: Int) {
            if index >= kinds.count { decisionHandler(.grant); return }
            let kind = kinds[index]
            switch AVCaptureDevice.authorizationStatus(for: kind) {
            case .authorized: decide(index + 1)
            case .notDetermined:
                AVCaptureDevice.requestAccess(for: kind) { allowed in
                    DispatchQueue.main.async { allowed ? decide(index + 1) : decisionHandler(.deny) }
                }
            default: decisionHandler(.deny)
            }
        }
        decide(0)
    }
    lazy var telegramPrototype = TelegramPrototype()
    @objc func openTelegramPrototype() { telegramPrototype.show() }
    var window: NSWindow!
    var workspace: WKWebView!
    var current: WKWebView?
    var portals: [Int: WKWebView] = [:]
    var messengerStates: [Int: MessengerState] = [:]
    var messengerPermission = "default"
    var notificationPreview:NSSound?
    var messengersStarted = false
    var portalDestinations: [Int: URL] = [:]
    var pendingTelegramSend: PendingTelegramSend?
    var deferredUpdateInstall: ((Any?, String?) -> Void)?
    var container = NSView()
    var tabs: ChromeTabs!
    var chromeBar: NSStackView!
    var chromeLine: NSView!
    var reloadButton: ChromeButton!
    var splitButton: ChromeButton!
    var unloadButton: ChromeButton!
    var splitMode=false
    var splitFraction=MessengerSplit.defaultFraction
    var splitPairVisible=false
    var splitAdjusting=false
    var splitLayoutWaits=0
    let messengerSplit:NSSplitView={let view=NSSplitView();view.isVertical=true;view.dividerStyle = .thin;return view}()
    var splitConstraints=[NSLayoutConstraint]()
    var portalConstraints=[WKWebView:[NSLayoutConstraint]]()
    var banner: NSTextField!
    var vault: Vault!
    var candidateDocuments: DocumentStore?
    var assetFiles:FileStore?
    var fileDropWell:FileDropWell!
    var dragEvent:NSEvent?
    var mouseMonitor:Any?
    var dragSources=[OriginalFilePromise]()
    var messengerFilePromises=[UUID:MessengerFilePromise]()
    var messengerDragGroups=[MessengerDragGroup]()
    var messengerFileErrorVisible=false
    var messengerDownloads = MessengerDownloadDestinations()
    let dragQueue:OperationQueue = {let queue=OperationQueue();queue.maxConcurrentOperationCount=1;return queue}()
    func files()throws->FileStore {if let existing=assetFiles{return existing};let created=try FileStore(vault:vault);assetFiles=created;return created}
    func receiveFiles(_ urls:[URL],temporary:URL?=nil) {
        guard workspaceReady,interfaceReady,!urls.isEmpty,urls.count<=20 else{if let temporary=temporary{try? FileManager.default.removeItem(at:temporary)};externalFilesFailed("Не удалось принять файлы.");return}
        io.async {
            defer{if let temporary=temporary{try? FileManager.default.removeItem(at:temporary)}}
            do{let store=try self.files();let records=try urls.map{try store.importURL($0)}
                DispatchQueue.main.async{self.workspace.callAsyncJavaScript("await window.nativeFilesArrived(records)",arguments:["records":records],in:nil,in:.page){result in if case .failure(let error)=result{self.externalFilesFailed(error.localizedDescription)}}}
            }catch{DispatchQueue.main.async{self.externalFilesFailed(error.localizedDescription)}}
        }
    }
    func externalFilesFailed(_ message:String){workspace?.evaluateJavaScript("window.nativeExternalFilesFailed?.()",completionHandler:nil);showError(message)}
    lazy var cloud = CloudStore(vault: vault)
    lazy var updater = UpdateManager(directory:vault.directory)
    let io = DispatchQueue(label: "local.workplatform.storage", qos: .userInitiated)
    var exiting = false
    var cloudBusy = false
    var workspaceReady = false
    var workspaceSnapshotText: String?
    let localReadAPI = LocalReadAPI()
    let recruiterBridge = RecruiterBridge()
    var interfaceReady = false
    var pendingReminder: String?
    var lastReminderSignature = ""
    let launchStarted = PerfJournal.now()
    var pageStarted: TimeInterval?
    var portalStarted: [Int: TimeInterval] = [:]
    let portalURLs = [1: "https://web.telegram.org/a/", 2: "https://web.max.ru/", 3: "https://web.whatsapp.com/"]

    func applicationDidFinishLaunching(_ notification: Notification) {
        do {
            let support = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
            vault = try Vault(directory: support.appendingPathComponent("Work Space 1.0", isDirectory: true))
            assetFiles=try? FileStore(vault:vault)
            localReadAPI.start(directory: vault.directory, loadText: { [weak self] done in
                guard let self else { done(nil); return }
                DispatchQueue.main.async {
                    if let text = self.workspaceSnapshotText { done(text); return }
                    self.io.async {
                        let text = (try? self.vault.read()).flatMap { String(data: $0, encoding: .utf8) }
                        DispatchQueue.main.async {
                            if self.workspaceSnapshotText == nil { self.workspaceSnapshotText = text }
                            done(text)
                        }
                    }
                }
            }, unlocked: { [weak self] done in
                DispatchQueue.main.async {
                    guard let web = self?.workspace else { done(false); return }
                    web.evaluateJavaScript("typeof LOCK !== 'undefined' && !LOCK.locked") { value, error in
                        done(error == nil && value as? Bool == true)
                    }
                }
            })
            recruiterBridge.evaluate = { [weak self] function, input, done in
                DispatchQueue.main.async {
                    guard let web = self?.workspace else { done(nil, "Приложение ещё не готово"); return }
                    web.callAsyncJavaScript(function, arguments: ["input": input], in: nil, in: .page) { result in
                        switch result {
                        case .success(let value): done(value, nil)
                        case .failure(let error): done(nil, error.localizedDescription)
                        }
                    }
                }
            }
            recruiterBridge.start(directory: vault.directory)
            PerfJournal.shared.start(directory: vault.directory, enabled: PerfJournal.storedEnabled(), build: Double(Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "") ?? 0)
            PerfJournal.shared.watchMainThread()
        } catch { fatalAlert(error.localizedDescription); return }
        UNUserNotificationCenter.current().delegate = self
        refreshMessengerPermission()
        createMenu()
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 850), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "Work Space"
        window.minSize = NSSize(width: 1000, height: 680)
        window.delegate = self
        window.center()
        let root = NSView()
        window.contentView = root
        let bar = NSStackView();chromeBar=bar
        bar.wantsLayer=true
        bar.orientation = .horizontal; bar.spacing = 12; bar.edgeInsets = NSEdgeInsets(top: 10, left: 20, bottom: 10, right: 20)
        tabs = ChromeTabs(labels:TabShortcut.titles)
        tabs.onSelect={ [weak self] in self?.switchTab() }
        unloadButton=ChromeButton(title:"",symbol:"xmark",target:self,action:#selector(unloadPortal),width:34)
        unloadButton.outlined=true
        unloadButton.toolTip="Завершить загрузку текущего мессенджера и освободить память. Уведомления этой вкладки прекратятся."
        unloadButton.isEnabled=false
        splitButton=ChromeButton(title:"",symbol:"rectangle.split.2x1",target:self,action:#selector(toggleSplit),width:34)
        splitButton.outlined=true
        splitButton.toolTip="Telegram и MAX рядом";splitButton.setAccessibilityLabel("Telegram и MAX рядом")
        reloadButton=ChromeButton(title:"",symbol:"arrow.clockwise",target:self,action:#selector(reloadPage),width:34)
        reloadButton.outlined=true
        reloadButton.toolTip="Обновить текущую вкладку";reloadButton.setAccessibilityLabel("Обновить")
        unloadButton.setAccessibilityLabel("Выгрузить вкладку")
        banner = NSTextField(labelWithString: "Данные на Mac · AES-256")
        banner.font = .systemFont(ofSize:11,weight:.medium);banner.lineBreakMode = .byTruncatingTail
        banner.setContentCompressionResistancePriority(.defaultLow,for:.horizontal)
        banner.toolTip="Рабочая база хранится на этом Mac с шифрованием AES-256. Веб-мессенджеры используют отдельные сессии и пока не синхронизируют переписку с карточками."
        let space=NSView();space.setContentHuggingPriority(.defaultLow,for:.horizontal)
        fileDropWell=FileDropWell(frame:.zero)
        fileDropWell.prepare={ [weak self] complete in guard let self=self,self.current===self.workspace else{complete(false);return};self.workspace.callAsyncJavaScript("return window.nativeBeginExternalFiles?.()===true",arguments:[:],in:nil,in:.page){result in if case .success(let accepted)=result{complete(accepted as? Bool==true)}else{complete(false)}} }
        fileDropWell.failed={ [weak self] message in self?.externalFilesFailed(message) }
        fileDropWell.dropped={ [weak self] urls,temporary in self?.receiveFiles(urls,temporary:temporary) }
        mouseMonitor=NSEvent.addLocalMonitorForEvents(matching:[.leftMouseDown,.leftMouseDragged]){[weak self] event in self?.dragEvent=event;return event}
        bar.addArrangedSubview(fileDropWell)
        messengerSplit.delegate=self
        bar.addArrangedSubview(tabs);bar.addArrangedSubview(space);bar.addArrangedSubview(splitButton);bar.addArrangedSubview(reloadButton);bar.addArrangedSubview(unloadButton)
        chromeLine=NSView();chromeLine.wantsLayer=true
        [bar,container,chromeLine].forEach { $0.translatesAutoresizingMaskIntoConstraints=false;root.addSubview($0) }
        NSLayoutConstraint.activate([bar.leadingAnchor.constraint(equalTo:root.leadingAnchor),bar.trailingAnchor.constraint(equalTo:root.trailingAnchor),bar.topAnchor.constraint(equalTo:root.topAnchor),bar.heightAnchor.constraint(equalToConstant:56),container.topAnchor.constraint(equalTo:bar.bottomAnchor),container.leadingAnchor.constraint(equalTo:root.leadingAnchor),container.trailingAnchor.constraint(equalTo:root.trailingAnchor),container.bottomAnchor.constraint(equalTo:root.bottomAnchor),chromeLine.leadingAnchor.constraint(equalTo:root.leadingAnchor),chromeLine.trailingAnchor.constraint(equalTo:root.trailingAnchor),chromeLine.bottomAnchor.constraint(equalTo:bar.bottomAnchor),chromeLine.heightAnchor.constraint(equalToConstant:1)])
        applyChrome(ShellChoice.chromePalette(UserDefaults.standard.dictionary(forKey:ShellChoice.defaultsKey)) ?? "light")
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "platform")
        if let script=ShellChoice.startScript(UserDefaults.standard.dictionary(forKey:ShellChoice.defaultsKey)) {
            config.userContentController.addUserScript(WKUserScript(source:script,injectionTime:.atDocumentStart,forMainFrameOnly:true))
        }
        workspace = WKWebView(frame: .zero, configuration: config)
        WorkspaceTyping.disableReplacement(on: workspace)
        workspace.navigationDelegate = self; workspace.uiDelegate = self
        workspace.setValue(false, forKey: "drawsBackground")
        guard let resource = Bundle.main.url(forResource: "workspace", withExtension: "html") else { fatalAlert("Не найден интерфейс приложения."); return }
        display(workspace)
        pageStarted = PerfJournal.now()
        workspace.loadFileURL(resource, allowingReadAccessTo: resource.deletingLastPathComponent())
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        PerfJournal.shared.record("app.window", since: launchStarted)
    }
    func documentStore() throws -> DocumentStore {
        if let existing=candidateDocuments {return existing}
        let created=try DocumentStore(directory:vault.directory);candidateDocuments=created;return created
    }
    func applyChrome(_ name:String) {
        let palette=ChromePalette.named(name)
        window.appearance=NSAppearance(named:palette.dark ? .darkAqua : .aqua)
        window.titlebarAppearsTransparent=true;window.backgroundColor=palette.background
        chromeBar.layer?.backgroundColor=palette.background.cgColor
        chromeLine.layer?.backgroundColor=palette.border.cgColor
        banner.textColor=palette.muted;tabs.apply(palette)
        splitButton.palette=palette;reloadButton.palette=palette;unloadButton.palette=palette
    }
    func createMenu() {
        let menu = NSMenu()
        let appItem = NSMenuItem(); menu.addItem(appItem)
        let appMenu = NSMenu(); appItem.submenu = appMenu
        appMenu.addItem(withTitle: "О Work Space", action: #selector(about), keyEquivalent: "")
        appMenu.addItem(withTitle: "Telegram · тестовый клиент…", action: #selector(openTelegramPrototype), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Завершить Work Space", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let dataItem = NSMenuItem(); menu.addItem(dataItem)
        let dataMenu = NSMenu(title: "Данные"); dataItem.submenu = dataMenu
        dataMenu.addItem(withTitle: "Импортировать JSON / восстановить копию…", action: #selector(importData), keyEquivalent: "o")
        dataMenu.addItem(withTitle: "Экспортировать JSON…", action: #selector(exportJSON), keyEquivalent: "e")
        dataMenu.addItem(withTitle: "Сохранить защищённую копию…", action: #selector(exportVault), keyEquivalent: "s")
        dataMenu.addItem(withTitle: "Показать автоматические копии", action: #selector(showBackups), keyEquivalent: "")
        dataMenu.addItem(withTitle: "Показать журнал производительности", action: #selector(showPerformanceJournal), keyEquivalent: "")
        dataMenu.addItem(.separator())
        dataMenu.addItem(withTitle: "Разрешить напоминания о задачах…", action: #selector(enableNotifications), keyEquivalent: "")
        let editItem = NSMenuItem(); menu.addItem(editItem)
        let edit = NSMenu(title: "Правка"); editItem.submenu = edit
        edit.addItem(withTitle: "Отменить", action: Selector(("undo:")), keyEquivalent: "z")
        edit.addItem(withTitle: "Вырезать", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "Копировать", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "Вставить", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "Выбрать всё", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        let viewItem = NSMenuItem(); menu.addItem(viewItem)
        let viewMenu = NSMenu(title: "Вид"); viewItem.submenu = viewMenu
        for (index, title) in TabShortcut.titles.enumerated() {
            let item = viewMenu.addItem(withTitle: title, action: #selector(selectTabFromMenu(_:)), keyEquivalent: TabShortcut.keyEquivalent(tab: index))
            item.tag = index
        }
        NSApp.mainMenu = menu
    }
    @objc func selectTabFromMenu(_ sender: NSMenuItem) { selectTab(sender.tag) }
    /// The same path as a click on the bar, then keyboard focus goes to the page that is shown.
    func selectTab(_ index: Int) {
        guard TabShortcut.titles.indices.contains(index), window.attachedSheet == nil else { return }
        tabs.selectedSegment = index
        switchTab()
        window.makeKeyAndOrderFront(nil)
        let shown: WKWebView? = index == 0 ? workspace : (portals[index] ?? current)
        if let shown, shown.window === window { window.makeFirstResponder(shown) }
    }
    func pinFull(_ web:WKWebView) {
        if let pins=portalConstraints[web] {NSLayoutConstraint.deactivate(pins)}
        let pins=[web.leadingAnchor.constraint(equalTo:container.leadingAnchor),web.trailingAnchor.constraint(equalTo:container.trailingAnchor),web.topAnchor.constraint(equalTo:container.topAnchor),web.bottomAnchor.constraint(equalTo:container.bottomAnchor)]
        NSLayoutConstraint.activate(pins)
        portalConstraints[web]=pins
    }
    func attachPortalView(_ web:WKWebView,foreground:Bool) {
        if splitMode && (web === portals[1] || web === portals[2]) {
            web.translatesAutoresizingMaskIntoConstraints=false
            if web.superview !== container {container.addSubview(web)}
            applySplitLayout()
            return
        }
        web.translatesAutoresizingMaskIntoConstraints=false
        web.setAccessibilityHidden(!foreground)
        container.addSubview(web,positioned:foreground ? .above : .below,relativeTo:foreground ? nil : current)
        pinFull(web)
    }
    func applySplitLayout() {
        guard splitMode else { return }
        if portals[1] == nil || portals[2] == nil {
            if portals[1] == nil { ensurePortal(1, activate:false) }
            if portals[2] == nil { ensurePortal(2, activate:false) }
            return
        }
        guard let left=portals[1],let right=portals[2] else {return}
        workspace.removeFromSuperview()
        portals[3]?.removeFromSuperview()
        let width=container.bounds.width
        if width<1 {
            if splitLayoutWaits<5 {
                splitLayoutWaits+=1
                DispatchQueue.main.async {[weak self] in self?.applySplitLayout()}
            }
            return
        }
        splitLayoutWaits=0
        let placement=MessengerSplit.layout(width:width,fraction:splitFraction,divider:messengerSplit.dividerThickness)
        switch placement {
        case .single:
            splitPairVisible=false
            messengerSplit.removeFromSuperview()
            let web=tabs.selectedSegment==2 ? right : left
            (web===left ? right : left).removeFromSuperview()
            showSplitPane(web)
        case .pair(let leftWidth):
            showSplitPair(left:left,right:right,leftWidth:leftWidth)
        }
        fileDropWell?.isHidden=true
        unloadButton?.isEnabled=false
    }
    func showSplitPane(_ web:WKWebView) {
        web.translatesAutoresizingMaskIntoConstraints=false
        if web.superview !== container {container.addSubview(web)}
        pinFull(web)
        web.setAccessibilityHidden(false)
        current=web
    }
    func showSplitPair(left:WKWebView,right:WKWebView,leftWidth:CGFloat) {
        for web in [left,right] {
            if let pins=portalConstraints[web] {NSLayoutConstraint.deactivate(pins);portalConstraints[web]=nil}
            web.translatesAutoresizingMaskIntoConstraints=true
            web.setAccessibilityHidden(false)
        }
        if messengerSplit.superview !== container {
            messengerSplit.translatesAutoresizingMaskIntoConstraints=false
            container.addSubview(messengerSplit)
            NSLayoutConstraint.deactivate(splitConstraints)
            splitConstraints=[
                messengerSplit.leadingAnchor.constraint(equalTo:container.leadingAnchor),messengerSplit.trailingAnchor.constraint(equalTo:container.trailingAnchor),messengerSplit.topAnchor.constraint(equalTo:container.topAnchor),messengerSplit.bottomAnchor.constraint(equalTo:container.bottomAnchor)
            ]
            NSLayoutConstraint.activate(splitConstraints)
        }
        if messengerSplit.arrangedSubviews != [left,right] {
            left.removeFromSuperview();right.removeFromSuperview()
            messengerSplit.addArrangedSubview(left)
            messengerSplit.addArrangedSubview(right)
        }
        messengerSplit.layoutSubtreeIfNeeded()
        splitAdjusting=true
        if messengerSplit.bounds.width>0 {messengerSplit.setPosition(leftWidth,ofDividerAt:0)}
        splitAdjusting=false
        splitPairVisible=true
        current=left
    }
    func display(_ web: WKWebView) {
        if splitMode && (web === portals[1] || web === portals[2]) {applySplitLayout();return}
        if splitMode {exitSplit();return}
        fileDropWell?.isHidden = web !== workspace
        if !splitMode {messengerSplit.removeFromSuperview()}
        for view in container.subviews where view !== web && view !== messengerSplit {
            view.setAccessibilityHidden(true)
            // Loading clients need a real viewport to finish their first sync.
            // Once ready, detach inactive views so services observe background visibility.
            if view === workspace || portals.first(where:{$0.value === view}).map({messengerStates[$0.key]?.ready == true}) == true {view.removeFromSuperview()}
        }
        unloadButton?.isEnabled = web !== workspace
        current=web
        attachPortalView(web,foreground:true)
    }
    @objc func switchTab() {
        let started = PerfJournal.now()
        defer { PerfJournal.shared.record("tab." + PerfJournal.tabName(tabs.selectedSegment), since: started) }
        if splitMode && MessengerSplit.clearsOnTab(tabs.selectedSegment) {exitSplit();return}
        if splitMode && MessengerSplit.panes(enabled:true).contains(tabs.selectedSegment) {
            ensurePortal(tabs.selectedSegment, activate:false)
            applySplitLayout()
            return
        }
        ensurePortal(tabs.selectedSegment, activate:true)
    }
    @objc func toggleSplit() {
        if splitMode {exitSplit()} else {enterSplit()}
    }
    func enterSplit() {
        splitMode=true
        splitButton.selected=true
        splitButton.toolTip="Показать одну вкладку"
        splitButton.setAccessibilityLabel("Показать одну вкладку")
        banner.stringValue="Telegram и MAX"
        ensurePortal(1, activate:false)
        ensurePortal(2, activate:false)
        applySplitLayout()
    }
    func exitSplit() {
        splitMode=false
        splitButton.selected=false
        splitButton.toolTip="Telegram и MAX рядом"
        splitButton.setAccessibilityLabel("Telegram и MAX рядом")
        splitPairVisible=false
        NSLayoutConstraint.deactivate(splitConstraints)
        splitConstraints.removeAll()
        portals[1]?.removeFromSuperview()
        portals[2]?.removeFromSuperview()
        messengerSplit.removeFromSuperview()
        ensurePortal(tabs.selectedSegment, activate:true)
    }
    func showPortalBanner(_ index:Int) {
        if splitMode && (index==1 || index==2) {
            banner.stringValue="Telegram и MAX"
            return
        }
        banner.stringValue="Веб-версия · получателя проверяйте в диалоге"
    }
    func ensurePortal(_ index:Int, activate:Bool) {
        if index == 0 { banner.stringValue = "Данные на Mac · AES-256"; display(workspace); return }
        if activate { showPortalBanner(index) }
        if let cached = portals[index] {
            if activate { display(cached) }
            if let destination=portalDestinations.removeValue(forKey:index) {
                if index==3 && cached.customUserAgent==nil {portalDestinations[index]=destination}
                else {navigatePortal(cached,index:index,destination:destination)}
            }
            return
        }
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        if index == 1 {
            config.preferences.javaScriptCanOpenWindowsAutomatically = false
            config.preferences.isElementFullscreenEnabled = true
            // Detached portals still need incoming notifications and call timers.
            config.preferences.inactiveSchedulingPolicy = .none
        }
        if index == 3 { config.preferences.inactiveSchedulingPolicy = .none }
        if let url=Bundle.main.url(forResource:"messenger-input",withExtension:"js"),let source=try? String(contentsOf:url,encoding:.utf8){config.userContentController.addUserScript(WKUserScript(source:source,injectionTime:.atDocumentStart,forMainFrameOnly:true,in:.defaultClient))}
        // Keep messenger-native dragging; no custom export dialogs.
        // Messenger metadata has a separate, constrained bridge.
        installMessengerObserver(config,index:index)
        let web = WKWebView(frame: container.bounds, configuration: config)
        web.navigationDelegate = self; web.uiDelegate = self
        portals[index] = web; if activate { display(web) } else {attachPortalView(web,foreground:false)}
        if let url = URL(string: portalURLs[index]!) {
            if index == 3 {
                // Read the actual engine UA in the empty view before making any remote request.
                web.evaluateJavaScript("navigator.userAgent") { result, error in
                    guard self.portals[index] === web else {return}
                    guard error == nil, let base = result as? String else {
                        self.banner.stringValue = "Не удалось подготовить WhatsApp. Выгрузите вкладку и повторите."
                        return
                    }
                    web.customUserAgent = PortalIdentity.whatsAppUserAgent(base: base, safariVersion: PortalIdentity.installedSafariVersion)
                    self.portalStarted[index] = PerfJournal.now()
                    web.load(URLRequest(url:self.portalDestinations.removeValue(forKey:index) ?? url))
                }
            } else {
                // The clock starts with the request itself, so nothing that finishes before it is taken for the page.
                portalStarted[index] = PerfJournal.now()
                if index==1 {web.load(URLRequest(url:url))}
                else { web.load(URLRequest(url:portalDestinations.removeValue(forKey:index) ?? url)) }
            }
        }
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        guard let index=portals.first(where:{$0.value === webView})?.key else {return}
        messengerStates[index]?.unload()
        if index == 1 { cancelPendingTelegram("Вкладка Telegram перезагрузилась. Сообщение не отправлено.") }
        if let state=messengerStates[index] {tabs.updateUnread(index:index,count:state.count,unit:state.unit,stale:true)}
    }
    func navigatePortal(_ web:WKWebView,index:Int,destination:URL) {
        if index==3 {
            if web.isLoading || web.customUserAgent==nil {portalDestinations[index]=destination;return}
            runWhatsAppNavigation(web,destination:destination)
            return
        }
        guard index==1,let fragment=destination.fragment,!fragment.isEmpty else {web.load(URLRequest(url:destination));return}
        // Telegram desktop opens chat rows on mousedown and may ignore hash-only
        // changes. Activate its exact route link after the list is ready.
        guard !web.isLoading,web.url?.host==destination.host,web.url?.path==destination.path else {
            portalDestinations[index]=destination
            if !web.isLoading {
                var base=URLComponents(url:destination,resolvingAgainstBaseURL:false)!;base.fragment=nil
                web.load(URLRequest(url:base.url!))
            }
            return
        }
        guard let source=Bundle.main.url(forResource:"portal-navigation",withExtension:"js"),let script=try? String(contentsOf:source,encoding:.utf8) else {
            banner.stringValue="Не найден модуль открытия диалога"
            failPendingTelegram(destination:destination,message:"Не найден модуль открытия диалога. Сообщение не отправлено.")
            return
        }
        let token = UUID().uuidString
        web.callAsyncJavaScript(script,arguments:["destination":destination.absoluteString,"token":token],in:nil,in:.defaultClient) { result in
            guard self.portals[index]===web else {return}
            if case .success(let raw)=result,let value=raw as? [String:Any],value["opened"] as? Bool==true {
                self.deliverPendingTelegram(on:web,destination:destination,token:token)
                return
            }
            if case .success(let raw)=result,let value=raw as? [String:Any],value["cancelled"] as? Bool==true {return}
            self.banner.stringValue="Чат не открыт. Войдите в Telegram, откройте диалог в списке и повторите переход."
            self.failPendingTelegram(destination:destination,message:"Чат не открыт. Сообщение не отправлено.")
        }
    }
    func runWhatsAppNavigation(_ web:WKWebView,destination:URL) {
        guard let source=Bundle.main.url(forResource:"whatsapp-navigation",withExtension:"js"),let script=try? String(contentsOf:source,encoding:.utf8) else {banner.stringValue="Не найден модуль открытия WhatsApp";return}
        web.callAsyncJavaScript(script,arguments:["destination":destination.absoluteString,"token":UUID().uuidString],in:nil,in:.page) { result in
            guard self.portals[3]===web else {return}
            if case .success(let raw)=result,let value=raw as? [String:Any] {
                if value["opened"] as? Bool==true || value["cancelled"] as? Bool==true {return}
            }
            if self.current===web {self.banner.stringValue="Не удалось переключить WhatsApp. Откройте чат вручную или выгрузите вкладку и повторите переход."}
        }
    }
    func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!) {
        if webView === workspace {
            if let started=pageStarted {PerfJournal.shared.record("app.page-loaded",since:started)}
        } else if let loaded=portals.first(where:{$0.value===webView})?.key,let started=portalStarted.removeValue(forKey:loaded) {
            PerfJournal.shared.record("portal."+PerfJournal.tabName(loaded)+".loaded",since:started)
        }
        guard let index=[1,3].first(where:{portals[$0]===webView}),let destination=portalDestinations.removeValue(forKey:index) else {return}
        navigatePortal(webView,index:index,destination:destination)
    }
    @objc func unloadPortal() {
        let index = tabs.selectedSegment
        guard index != 0 else { return }
        portals[index]?.stopLoading(); portals[index]?.removeFromSuperview(); portals.removeValue(forKey: index); portalDestinations.removeValue(forKey:index); portalStarted.removeValue(forKey:index)
        messengerStates[index]?.unload()
        if let state=messengerStates[index] {tabs.updateUnread(index:index,count:state.count,unit:state.unit,stale:true)}
        tabs.selectedSegment = 0; display(workspace); banner.stringValue = "Вкладка выгружена · уведомления приостановлены"
    }
    @objc func reloadPage() {
        if splitMode { portals[1]?.reload(); portals[2]?.reload(); return }
        if current === workspace { flush { success in if success { self.pageStarted = PerfJournal.now(); self.workspace.reload() } } }
        else { current?.reload() }
    }
    func telegramNavigation(_ action: WKNavigationAction, in web: WKWebView) -> TelegramWebPolicy.Action {
        guard let url = action.request.url else { return .cancel }
        let target: TelegramWebPolicy.Target = action.targetFrame.map { $0.isMainFrame ? .main : .frame } ?? .popup
        let source = action.sourceFrame
        let trusted = source.isMainFrame && telegramOrigin(source.securityOrigin) && TelegramWebPolicy.trusted(web.url)
        return TelegramWebPolicy.action(for: url, target: target, mainSource: source.isMainFrame,
                                        trustedSource: trusted, link: action.navigationType == .linkActivated,
                                        download: action.shouldPerformDownload)
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if webView === portals[1] {
            switch telegramNavigation(action, in: webView) {
            case .allow: decisionHandler(.allow)
            case .download: decisionHandler(.download)
            case .external:
                if let url = action.request.url { NSWorkspace.shared.open(url) }
                decisionHandler(.cancel)
            case .cancel: decisionHandler(.cancel)
            }
            return
        }
        if MessengerDownloadPolicy.shouldDownload(portal:webView !== workspace,pageHost:webView.url?.host,shouldPerformDownload:action.shouldPerformDownload,url:action.request.url) { decisionHandler(.download); return }
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if webView === workspace {
            if url.isFileURL, url.standardizedFileURL == Bundle.main.url(forResource: "workspace", withExtension: "html")?.standardizedFileURL { decisionHandler(.allow); return }
            if action.navigationType == .linkActivated, ["https", "http"].contains(url.scheme ?? "") { NSWorkspace.shared.open(url) }
            decisionHandler(.cancel)
        } else if PortalCapabilities.opensOutsideMessenger(pageHost: webView.url?.host, url: url) {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
        } else {
            guard url.scheme == "https" || url.absoluteString == "about:blank" else { decisionHandler(.cancel); return }
            decisionHandler(.allow)
        }
    }
    func webView(_ webView:WKWebView,runOpenPanelWith parameters:WKOpenPanelParameters,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping([URL]?)->Void) {
        let local=webView === workspace && frame.isMainFrame && frame.request.url?.isFileURL == true
        let remote=portals.values.contains(where:{$0 === webView}) && frame.securityOrigin.protocol == "https"
        guard local || remote else {completionHandler(nil);return}
        let panel=NSOpenPanel();panel.canChooseDirectories=false;panel.canChooseFiles=true;panel.allowsMultipleSelection=parameters.allowsMultipleSelection
        if webView === portals[1] {
            guard current === webView, TelegramWebPolicy.trusted(webView.url),
                  !frame.securityOrigin.host.isEmpty else { completionHandler(nil); return }
            panel.message = "Выберите файлы для сайта \(frame.securityOrigin.host)"
        }
        if local {panel.allowedContentTypes=[.image];panel.message="Выберите изображения для скриптов и библиотеки. До 20 МБ на файл, до 12 фото за один раз."}
        panel.beginSheetModal(for:window){answer in completionHandler(answer == .OK ? panel.urls:nil)}
    }
    func webView(_ webView: WKWebView, createWebViewWith config: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if webView === portals[1] {
            switch telegramNavigation(action, in: webView) {
            case .allow: webView.load(action.request)
            case .external:
                if let url = action.request.url { NSWorkspace.shared.open(url) }
            case .download: webView.startDownload(using: action.request) { $0.delegate = self }
            case .cancel: break
            }
            return nil
        }
        if webView !== workspace && MessengerDownloadPolicy.shouldDownload(portal:true,pageHost:webView.url?.host,shouldPerformDownload:action.shouldPerformDownload,url:action.request.url) {
            webView.startDownload(using:action.request) { download in download.delegate = self }
            return nil
        }
        if let url = action.request.url, PortalCapabilities.opensOutsideMessenger(pageHost: webView.url?.host, url: url) { NSWorkspace.shared.open(url); return nil }
        if webView !== workspace, let url = action.request.url, url.scheme == "https" { webView.load(URLRequest(url: url)) }
        return nil
    }
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = NSAlert(); alert.messageText = webView === portals[1] ? "Сайт: \(frame.securityOrigin.host)" : "Work Space"; alert.informativeText = message; alert.beginSheetModal(for: window) { _ in completionHandler() }
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert(); alert.messageText = webView === portals[1] ? "Подтвердите действие: \(frame.securityOrigin.host)" : "Подтвердите действие"; alert.informativeText = message; alert.addButton(withTitle: "Продолжить"); alert.addButton(withTitle: "Отмена")
        alert.beginSheetModal(for: window) { response in completionHandler(response == .alertFirstButtonReturn) }
    }
    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        let disposition=(response.response as? HTTPURLResponse)?.value(forHTTPHeaderField:"Content-Disposition")
        let save=MessengerDownloadPolicy.saveResponse(portal:webView !== workspace,mimeType:response.response.mimeType,disposition:disposition,canShow:response.canShowMIMEType)
        if webView === portals[1] {
            if response.isForMainFrame && !TelegramWebPolicy.trusted(response.response.url) {
                // Recheck the final origin after server redirects.
                decisionHandler(.cancel)
                return
            }
            if !response.isForMainFrame {
                // Render inline content (including PDFs), but don't let an
                // embedded site initiate an unsolicited native download.
                let inline = response.canShowMIMEType && disposition?.lowercased().hasPrefix("attachment") != true
                decisionHandler(inline ? .allow : .cancel)
                return
            }
        }
        decisionHandler(save ? .download : .allow)
    }
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }
    func download(_ download: WKDownload, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, decisionHandler: @escaping (WKDownload.RedirectPolicy) -> Void) {
        decisionHandler(MessengerDownloadPolicy.allowRedirect(request.url) ? .allow : .cancel)
    }
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        do {
            let directory = try FileManager.default.url(for: .downloadsDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
            completionHandler(messengerDownloads.reserve(download, name: MessengerDownloadPolicy.filename(suggested: suggestedFilename, mimeType: response.mimeType), directory: directory))
        } catch {
            completionHandler(nil)
            NSLog("Messenger download destination unavailable: %@", error.localizedDescription)
        }
    }
    func downloadDidFinish(_ download: WKDownload) { messengerDownloads.release(download) }
    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        messengerDownloads.release(download)
        NSLog("Messenger download failed: %@", error.localizedDescription)
    }

    func requireWorkspaceUnlocked(_ reply: @escaping (Any?, String?) -> Void, _ body: @escaping () -> Void) {
        workspace.evaluateJavaScript("typeof LOCK !== 'undefined' && !LOCK.locked") { value, error in
            guard error == nil, value as? Bool == true else { reply(nil, "Сначала разблокируйте Work Space."); return }
            body()
        }
    }
    func beginConfirmedTelegramSend(_ outgoing: TelegramOutgoing, reply: @escaping (Any?, String?) -> Void) {
        if let previous = pendingTelegramSend {
            pendingTelegramSend = nil
            previous.finish(nil, "Предыдущая отправка отменена. Сообщение не отправлено.")
        }
        let pending = PendingTelegramSend(text: outgoing.text, photos: outgoing.photos, destination: outgoing.url, reply: reply)
        pendingTelegramSend = pending
        portalDestinations[1] = outgoing.url
        banner.stringValue = "Открываю привязанный Telegram. Сообщение уйдёт только из этого подтверждения."
        tabs.selectedSegment = 1
        switchTab()
        DispatchQueue.main.asyncAfter(deadline: .now() + 50) { [weak self] in
            guard let self, self.pendingTelegramSend === pending else { return }
            self.pendingTelegramSend = nil
            pending.finish(nil, "Чат Telegram не открылся. Сообщение не отправлено.")
        }
    }
    func cancelPendingTelegram(_ message: String) {
        guard let pending = pendingTelegramSend else { return }
        pendingTelegramSend = nil
        pending.finish(nil, message)
    }
    func failPendingTelegram(destination: URL, message: String) {
        guard let pending = pendingTelegramSend, pending.destination.absoluteString == destination.absoluteString else { return }
        pendingTelegramSend = nil
        pending.finish(nil, message)
    }
    func deliverPendingTelegram(on web: WKWebView, destination: URL, token: String) {
        guard let pending = pendingTelegramSend, pending.destination.absoluteString == destination.absoluteString else { return }
        guard let source = Bundle.main.url(forResource: "telegram-compose", withExtension: "js"), let script = try? String(contentsOf: source, encoding: .utf8) else {
            pendingTelegramSend = nil
            pending.finish(nil, "Не найден модуль отправки в Telegram. Сообщение не отправлено.")
            return
        }
        web.callAsyncJavaScript(script, arguments: ["text": pending.text, "photos": pending.photos, "send": true,
                                                   "destination": destination.absoluteString, "token": token], in: nil, in: .defaultClient) { result in
            guard self.pendingTelegramSend === pending else { return }
            self.pendingTelegramSend = nil
            switch result {
            case .success(let raw):
                let value = raw as? [String: Any] ?? [:]
                if value["sent"] as? Bool == true { pending.finish(["sent": true, "attached": value["attached"] as? Int ?? 0], nil) }
                else { pending.finish(nil, self.telegramComposeFailure(value)) }
            case .failure(let error):
                pending.finish(nil, "Сообщение не отправлено: " + error.localizedDescription)
            }
        }
    }
    func telegramComposeFailure(_ value: [String: Any]) -> String {
        switch value["reason"] as? String {
        case "host": return "Открыта не вкладка Telegram. Сообщение не отправлено."
        case "route": return "Диалог Telegram изменился. Сообщение не отправлено."
        case "draft": return "В Telegram уже есть другой черновик. Сообщение не отправлено."
        case "composer": return "Текст не встал в поле сообщения Telegram. Сообщение не отправлено."
        case "photo": return "Фото скрипта не прикрепилось. Сообщение не отправлено."
        case "no-send": return "Кнопка отправки Telegram не найдена. Сообщение не отправлено."
        default: return "Сообщение не отправлено."
        }
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage, replyHandler original: @escaping (Any?, String?) -> Void) {
        guard message.webView === workspace, message.frameInfo.isMainFrame,
              message.frameInfo.request.url?.isFileURL == true,
              let body = message.body as? [String: Any], let action = body["action"] as? String else { original(nil, "Доступ запрещён"); return }
        // Every answer goes through here, so a slow native operation leaves a line in the performance journal.
        let received = PerfJournal.now()
        let replyHandler: (Any?, String?) -> Void = { value, error in
            if let name = PerfJournal.bridgeName(action) { PerfJournal.shared.record(name, since: received, slowOnly: true) }
            original(value, error)
        }
        switch action {
        case "candidateCall":
            workspace.evaluateJavaScript("typeof LOCK !== 'undefined' && !LOCK.locked"){value,error in
                guard error == nil,value as? Bool == true else{replyHandler(nil,"Сначала разблокируйте Work Space.");return}
                guard let number=body["number"] as? String, let url=CandidateCall.url(for:number) else{replyHandler(nil,"Проверьте международный номер.");return}
                guard NSWorkspace.shared.urlForApplication(withBundleIdentifier:"com.apple.mobilephone") != nil else{replyHandler(nil,"Приложение «Телефон» не найдено. Проверьте версию macOS и настройку звонков через iPhone.");return}
                let configuration=NSWorkspace.OpenConfiguration()
                configuration.activates=true
                configuration.addsToRecentItems=false
                NSWorkspace.shared.open(url,configuration:configuration){_,error in
                    if let error{replyHandler(nil,error.localizedDescription)}else{replyHandler(["message":"Номер передан в «Телефон». Если macOS запросит подтверждение звонка, подтвердите его там."],nil)}
                }
            }
        case "updateStatus":replyHandler(updater.state,nil)
        case "updateCancel":updater.cancel();replyHandler(updater.state,nil)
        case "updateCheck", "updateDownload":
            Task { @MainActor in
                do {let result=try await (action=="updateCheck" ? self.updater.check():self.updater.download());replyHandler(result,nil)}catch{replyHandler(nil,error.localizedDescription)}
            }
        case "updateFile":
            guard !updater.busy else {replyHandler(nil,"Дождитесь завершения загрузки.");return}
            let panel=NSOpenPanel();panel.canChooseDirectories=false;panel.allowsMultipleSelection=false;panel.allowedContentTypes=[.zip];panel.message="Выберите ZIP с новой подписанной версией Work Space."
            panel.beginSheetModal(for:window){answer in
                guard answer == .OK,let url=panel.url else {replyHandler(self.updater.state,nil);return}
                do {replyHandler(try self.updater.importArchive(url),nil)}catch{replyHandler(nil,error.localizedDescription)}
            }
        case "updateInstall":
            if UpdateInstallPrep.deferUntilWindowed(isFullscreen: window.styleMask.contains(.fullScreen)) {
                if let waiting = deferredUpdateInstall { waiting(nil, "Не удалось подтвердить сохранение. Приложение не заменено.") }
                deferredUpdateInstall = replyHandler
                window.toggleFullScreen(nil)
                return
            }
            continueUpdateInstall(replyHandler)
        case "fileBegin", "fileAppend", "fileFinish", "fileCancel", "fileAvailability", "fileLegacy":
            io.async {do {
                let store=try self.files();var result:[String:Any]=["ok":true]
                switch action {
                case "fileBegin":guard let name=body["name"] as? String,let size=body["bytes"] as? Int else {throw CloudFailure(message:"Нет сведений о файле.")};result=["job":try store.begin(name:name,bytes:size)]
                case "fileAppend":guard let job=body["job"] as? String,let raw=body["base64"] as? String,raw.count<=400000,let data=Data(base64Encoded:raw) else {throw CloudFailure(message:"Некорректная часть файла.")};try store.append(job,bytes:data)
                case "fileFinish":guard let job=body["job"] as? String else{throw CloudFailure(message:"Нет передачи.")};result=try store.finish(job)
                case "fileCancel":if let job=body["job"] as? String{store.cancel(job)}
                case "fileAvailability":guard let hashes=body["hashes"] as? [String],hashes.count<=10000 else{throw CloudFailure(message:"Некорректный список.")};result=["available":hashes.filter{store.has($0)}]
                case "fileLegacy":guard let raw=body["data"] as? String,raw.count<5*1024*1024,raw.hasPrefix("data:image/"),let encoded=raw.split(separator:",",maxSplits:1).last,let data=Data(base64Encoded:String(encoded)) else{throw CloudFailure(message:"Нет исходного файла на этом Mac.")};result=["sha256":try store.put(data),"name":body["name"] as? String ?? "Фото.jpg","bytes":data.count]
                default:break
                }
                DispatchQueue.main.async{replyHandler(result,nil)}
            }catch{DispatchQueue.main.async{replyHandler(nil,error.localizedDescription)}}}
        case "filePick":
            let panel=NSOpenPanel();panel.canChooseDirectories=false;panel.allowsMultipleSelection=true;panel.message="Фото, документы и видео — до 512 МБ каждый."
            panel.beginSheetModal(for:window){answer in guard answer == .OK else{replyHandler(["records":[]],nil);return};let urls=panel.urls
                self.io.async {do{guard urls.count<=20 else{throw CloudFailure(message:"За один раз — до 20 файлов.")};let store=try self.files(),records=try urls.map{try store.importURL($0)};DispatchQueue.main.async{replyHandler(["records":records],nil)}}catch{DispatchQueue.main.async{replyHandler(nil,error.localizedDescription)}}}
            }
        case "fileDownload", "fileClipboard", "fileDrag", "fileOpen":
            guard let records=body["records"] as? [[String:Any]],!records.isEmpty,records.count<=20,records.allSatisfy({($0["sha256"] as? String).map(FileStore.validHash)==true && $0["name"] is String}) else{replyHandler(nil,"Некорректные файлы.");return}
            if action=="fileDrag" {
                do {
                    guard let event=dragEvent,NSEvent.pressedMouseButtons & 1 == 1 else{throw CloudFailure(message:"Повторите перетаскивание, удерживая кнопку мыши.")}
                    let store=try files();let items=try records.enumerated().map{index,record -> NSDraggingItem in
                        let hash=record["sha256"] as! String;guard store.has(hash) else{throw CloudFailure(message:"Оригинал отсутствует на этом Mac.")}
                        let original=record["name"] as! String
                        let name=records.prefix(index).contains(where:{$0["name"] as? String==original}) ? "\(index+1)_"+original:original
                        let source=OriginalFilePromise(store:store,hash:hash,name:name,queue:dragQueue);dragSources.append(source)
                        let provider=NSFilePromiseProvider(fileType:UTType(filenameExtension:(name as NSString).pathExtension)?.identifier ?? UTType.data.identifier,delegate:source)
                        let item=NSDraggingItem(pasteboardWriter:provider);let location=workspace.convert(event.locationInWindow,from:nil)
                        item.setDraggingFrame(NSRect(x:location.x,y:location.y,width:48,height:48),contents:NSImage(systemSymbolName:"doc",accessibilityDescription:name));return item
                    }
                    workspace.beginDraggingSession(with:items,event:event,source:dragSources.last!);replyHandler(["ok":true],nil)
                }catch{replyHandler(nil,error.localizedDescription)}
            }else if action=="fileDownload" {
                guard records.count==1 else{replyHandler(nil,"Сохраняйте файлы по одному.");return};let record=records[0],panel=NSSavePanel();panel.nameFieldStringValue=FileStore.safeName(record["name"] as! String)
                panel.beginSheetModal(for:window){answer in guard answer == .OK,let url=panel.url else{replyHandler(["cancelled":true],nil);return}
                    self.io.async {do{let stagingURL=url.deletingLastPathComponent().appendingPathComponent(".work-space-"+UUID().uuidString);let staging=try self.files().export(record["sha256"] as! String,name:record["name"] as! String,to:stagingURL);defer{try? FileManager.default.removeItem(at:staging)};if FileManager.default.fileExists(atPath:url.path){_ = try FileManager.default.replaceItemAt(url,withItemAt:staging)}else{try FileManager.default.moveItem(at:staging,to:url)};DispatchQueue.main.async{replyHandler(["saved":true],nil)}}catch{DispatchQueue.main.async{replyHandler(nil,error.localizedDescription)}}}
                }
            }else {
                io.async {do{let store=try self.files(),urls=try records.map{try store.export($0["sha256"] as! String,name:$0["name"] as! String)};DispatchQueue.main.async{if action=="fileOpen"{urls.forEach{NSWorkspace.shared.open($0)};replyHandler(["ok":true],nil)}else{NSPasteboard.general.clearContents();replyHandler(["copied":NSPasteboard.general.writeObjects(urls as [NSURL])],nil)}}}catch{DispatchQueue.main.async{replyHandler(nil,error.localizedDescription)}}}
            }
        case "fileDocument":
            guard let record=body["record"] as? [String:Any] else{replyHandler(nil,"Нет документа.");return}
            io.async {do{let url=try self.documentStore().fileURL(record),result=try self.files().importURL(url);DispatchQueue.main.async{replyHandler(result,nil)}}catch{DispatchQueue.main.async{replyHandler(nil,error.localizedDescription)}}}
        case "documentsFromFiles":
            guard let records=body["records"] as? [[String:Any]],records.count<=20,let candidate=body["candidate"] as? String,let name=body["name"] as? String,let kind=body["kind"] as? String else{replyHandler(nil,"Некорректная карточка.");return}
            io.async {do{let store=try self.files(),urls=try records.map{record -> URL in guard let hash=record["sha256"] as? String,let title=record["name"] as? String else{throw CloudFailure(message:"Нет файла.")};return try store.export(hash,name:title)};defer{for url in urls{try? FileManager.default.removeItem(at:url.deletingLastPathComponent())}};let imported=try self.documentStore().importFiles(urls,candidate:candidate,name:name,kind:kind);DispatchQueue.main.async{replyHandler(["files":imported],nil)}}catch{DispatchQueue.main.async{replyHandler(nil,error.localizedDescription)}}}
        case "mediaDecode":
            guard let encoded=body["base64"] as? String,encoded.utf8.count<=28*1024*1024,let bytes=Data(base64Encoded:encoded),let name=body["name"] as? String else {replyHandler(nil,"Некорректное изображение.");return}
            io.async {do {let result=try MediaImporter.decode(bytes,name:name);DispatchQueue.main.async{replyHandler(result,nil)}}catch{DispatchQueue.main.async{replyHandler(nil,error.localizedDescription)}}}
        case "relayRegister", "relayProbe", "relayCleanup", "relayExchange", "relayAcknowledge":
            guard !cloudBusy else{replyHandler(nil,"Дождитесь завершения синхронизации.");return};cloudBusy=true
            Task { @MainActor in defer{self.cloudBusy=false}
                do {let relay=try await self.cloud.relay(files:self.files());var result:[String:Any]=[:]
                    if action=="relayRegister" {let clients=try await relay.register();result=["clients":clients.count,"compatible":clients.count==2 && clients.allSatisfy{($0.1.data["build"] as? Int ?? 0)>=135}]}
                    else if action=="relayProbe"{result=try await relay.probe()}
                    else if action=="relayCleanup"{result=["removedSnapshotParts":try await self.cloud.cleanupRelaySnapshots()]}
                    else if action=="relayExchange" {guard let raw=body["needs"] as? [[String:Any]],raw.count<=10000,let payloads=body["payloads"] as? [[String:Any]] else{throw CloudFailure(message:"Нет индекса обмена.")};result=try await relay.exchange(needs:raw.map{try RelayNeed($0)},payloads:payloads)}
                    else {guard let hashes=body["hashes"] as? [String],hashes.count<=10000 else{throw CloudFailure(message:"Нет подтверждения.")};result=try await relay.acknowledge(hashes);result["removedSnapshotParts"]=(try? await self.cloud.cleanupRelaySnapshots()) ?? 0}
                    replyHandler(result,nil)
                }catch{replyHandler(nil,error.localizedDescription)}
            }
        case "cloudValidate":
            do {guard let text=body["text"] as? String else {throw CloudFailure(message:"Нет данных.")};replyHandler(try DataCheck.validate(Data(text.utf8)),nil)} catch {replyHandler(nil,error.localizedDescription)}
        case "cloudStatus":
            do { try cloud.restore(); replyHandler(cloud.status(),nil) } catch {replyHandler(nil,error.localizedDescription)}
        case "cloudState":
            do {replyHandler(try cloud.state(),nil)} catch {replyHandler(nil,error.localizedDescription)}
        case "cloudStateSave":
            guard !cloudBusy,let version=body["version"] as? String,let text=body["text"] as? String else {replyHandler(nil,"Облако занято или данные некорректны.");return}
            do {try cloud.saveState(version:version,text:text);replyHandler(["ok":true],nil)} catch {replyHandler(nil,error.localizedDescription)}
        case "cloudLogin":
            Task { @MainActor in
                let credentials=await self.cloudCredentials()
                guard let (email,password)=credentials else {replyHandler(["cancelled":true],nil);return}
                guard !self.cloudBusy else {replyHandler(nil,"Дождитесь завершения синхронизации.");return}
                self.cloudBusy=true
                defer {self.cloudBusy=false}
                do {try await self.cloud.signIn(email:email,password:password);replyHandler(self.cloud.status(),nil)}
                catch {replyHandler(nil,error.localizedDescription)}
            }
        case "cloudConfigure", "cloudLogout", "cloudPull", "cloudPush", "cloudDiagnose":
            guard !cloudBusy else {replyHandler(nil,"Дождитесь завершения синхронизации.");return}
            cloudBusy=true
            Task { @MainActor in
                defer {self.cloudBusy=false}
                do {
                    var result:[String:Any]=["ok":true]
                    switch action {
                    case "cloudConfigure":
                        guard let project=body["projectId"] as? String,let key=body["apiKey"] as? String,let space=body["workspace"] as? String else {throw CloudFailure(message:"Заполните настройки Firebase.")}
                        try self.cloud.configure(CloudConfig(projectId:project,apiKey:key,workspace:space));result=self.cloud.status()
                    case "cloudLogout":try self.cloud.signOut();result=self.cloud.status()
                    case "cloudDiagnose":result=try await self.cloud.diagnose()
                    case "cloudPull":result=try await self.cloud.pull(known:body["version"] as? String)
                    case "cloudPush":
                        guard let text=body["text"] as? String else {throw CloudFailure(message:"Нет данных для синхронизации.")}
                        result=try await self.cloud.push(text:text,expected:body["version"] as? String)
                    default:break
                    }
                    replyHandler(result,nil)
                }catch {replyHandler(nil,error.localizedDescription)}
            }
        case "legacyRead":
            io.async {
                do {
                    let support=try FileManager.default.url(for:.applicationSupportDirectory,in:.userDomainMask,appropriateFor:nil,create:false)
                    let legacy=support.appendingPathComponent("Work Platform")
                    let bytes=try self.vault.decode(Data(contentsOf:legacy.appendingPathComponent("workspace.wpvault")))
                    _ = try DataCheck.validate(bytes)
                    DispatchQueue.main.async {replyHandler(["base64":bytes.base64EncodedString()],nil)}
                }catch {DispatchQueue.main.async {replyHandler(nil,"Не удалось прочитать локальную версию: "+error.localizedDescription)}}
            }
        case "legacyDocuments":
            io.async {
                do {
                    let support=try FileManager.default.url(for:.applicationSupportDirectory,in:.userDomainMask,appropriateFor:nil,create:false)
                    let source=support.appendingPathComponent("Work Platform/document-storage.plist")
                    if FileManager.default.fileExists(atPath:source.path){
                        let target=self.vault.directory.appendingPathComponent("document-storage.plist")
                        guard !FileManager.default.fileExists(atPath:target.path) else {throw CloudFailure(message:"Папки уже настроены в версии 1.0; настройки не заменены.")}
                        try Data(contentsOf:source).write(to:target,options:.atomic)
                        try FileManager.default.setAttributes([.posixPermissions:0o600],ofItemAtPath:target.path)
                    }
                    DispatchQueue.main.async {self.candidateDocuments=nil;replyHandler(["ok":true],nil)}
                }catch {DispatchQueue.main.async {replyHandler(nil,error.localizedDescription)}}
            }
        case "syncJournal", "syncJournalAdd":
            var rows=UserDefaults.standard.array(forKey:"workspaceSyncJournal") as? [[String:Any]] ?? []
            if action == "syncJournalAdd",let kind=body["kind"] as? String,["success","error","conflict"].contains(kind),let count=body["count"] as? Int,count>=0 {
                rows.append(["kind":kind,"count":min(count,1000000),"at":ISO8601DateFormatter().string(from:Date())]);rows=Array(rows.suffix(30));UserDefaults.standard.set(rows,forKey:"workspaceSyncJournal")
            }
            replyHandler(rows,nil)
        case "perfJournal":
            if let enabled=body["enabled"] as? Bool {UserDefaults.standard.set(enabled,forKey:PerfJournal.defaultsKey);PerfJournal.shared.setEnabled(enabled)}
            replyHandler(PerfJournal.shared.status(),nil)
        case "perfLog":
            replyHandler(["accepted":PerfJournal.shared.ingest(body["events"])],nil)
        case "perfReveal":
            showPerformanceJournal();replyHandler(["ok":true],nil)
        case "fotComposition":
            if let visible=body["visible"] as? Bool {UserDefaults.standard.set(visible,forKey:"workspaceFotComposition")}
            let visible=UserDefaults.standard.object(forKey:"workspaceFotComposition") as? Bool ?? true
            replyHandler(["visible":visible],nil)
        case "fotUi":
            var prefs=UserDefaults.standard.dictionary(forKey:"workspaceFotUi") ?? [:]
            if let periods=body["periods"] as? [String:Any] {
                var clean:[String:Bool]=[:]
                for (key,value) in periods {
                    if let flag=value as? Bool {clean[key]=flag}
                    else if let number=value as? NSNumber {clean[key]=number.boolValue}
                }
                prefs["periods"]=clean
            }
            if let chart=body["chart"] as? String, chart=="month" || chart=="period" {prefs["chart"]=chart}
            UserDefaults.standard.set(prefs,forKey:"workspaceFotUi")
            let stored=prefs["periods"] as? [String:Bool] ?? [:]
            let chart=(prefs["chart"] as? String)=="month" ? "month" : "period"
            replyHandler(["periods":stored,"chart":chart],nil)
        case "motionSettings", "motionSave":
            if action == "motionSave" {
                guard let effect=body["effect"] as? String,["none","reference","fade","slide"].contains(effect),let speed=body["speed"] as? String,["slow","normal","fast"].contains(speed) else {replyHandler(nil,"Некорректные настройки анимации");return}
                UserDefaults.standard.set(["effect":effect,"speed":speed],forKey:"workspaceMotion")
            }
            var motion=UserDefaults.standard.dictionary(forKey:"workspaceMotion") ?? ["effect":"reference","speed":"normal"]
            if motion["effect"] as? String != "none" {motion["effect"]="reference"}
            UserDefaults.standard.set(motion,forKey:"workspaceMotion")
            replyHandler(motion,nil)
        case "designSettings", "designSave":
            if action == "designSave" {
                guard let choice=ShellChoice.merged(stored:UserDefaults.standard.dictionary(forKey:ShellChoice.defaultsKey),request:body) else {replyHandler(nil,"Неизвестный интерфейс или тема");return}
                UserDefaults.standard.set(choice,forKey:ShellChoice.defaultsKey)
            }
            replyHandler(ShellChoice.clean(UserDefaults.standard.dictionary(forKey:ShellChoice.defaultsKey)),nil)
        case "appearance":
            guard let name=body["palette"] as? String,ShellChoice.chromePalettes.contains(name) else { replyHandler(nil,"Неизвестное оформление");return }
            applyChrome(name);replyHandler(["ok":true],nil)
        case "ready":
            workspaceReady = true
            if let started=pageStarted {PerfJournal.shared.record("app.base-ready",since:started)}
            replyHandler(["ok": true], nil)
        case "uiReady":
            if let started=pageStarted {
                PerfJournal.shared.record("app.ui-ready",since:started);pageStarted=nil
                if let megabytes=PerfJournal.residentMegabytes() {PerfJournal.shared.record("memory.app",["mb":megabytes])}
            }
            if !messengersStarted {
                messengersStarted=true
                for index in 1...3 {DispatchQueue.main.asyncAfter(deadline:.now()+Double(index)) {self.ensurePortal(index,activate:false)}}
            }
            interfaceReady = true; if let id = pendingReminder { pendingReminder = nil; openReminder(id) }; replyHandler(["ok": true], nil)
        case "load":
            io.async {
                do {
                    let data: Data
                    if let existing = try self.vault.read() { data = existing }
                    else if let path = Bundle.main.object(forInfoDictionaryKey: "WorkPlatformInitialImportPath") as? String, FileManager.default.fileExists(atPath: path) {
                        data = try Data(contentsOf: URL(fileURLWithPath: path)); _ = try self.vault.write(data)
                    } else { data = Data("{\"sheets\":[],\"cands\":[],\"fot\":[],\"staff\":[],\"scripts\":[],\"media\":[],\"cfg\":{}}".utf8) }
                    let counts = try DataCheck.validate(data)
                    let text = String(decoding: data, as: UTF8.self)
                    DispatchQueue.main.async { self.workspaceSnapshotText = text; self.recruiterBridge.noteSaved(text); replyHandler(["text": text, "counts": counts], nil) }
                } catch { DispatchQueue.main.async { replyHandler(nil, error.localizedDescription) } }
            }
        case "documentsStatus":
            io.async { do {let status=try self.documentStore().status();DispatchQueue.main.async{replyHandler(status,nil)}} catch {DispatchQueue.main.async{replyHandler(nil,error.localizedDescription)}} }
        case "documentsChooseRoot":
            let panel=NSOpenPanel();panel.canChooseFiles=false;panel.canChooseDirectories=true;panel.canCreateDirectories=true;panel.allowsMultipleSelection=false
            panel.message="Выберите локальную папку для документов кандидатов. Старые файлы не перемещаются. Документы сохраняются обычными файлами, отдельно от копий базы."
            panel.beginSheetModal(for:window){answer in
                guard answer == .OK,let url=panel.url else {replyHandler(["cancelled":true],nil);return}
                self.io.async {do {let result=try self.documentStore().select(url);DispatchQueue.main.async{replyHandler(result,nil)}} catch {DispatchQueue.main.async{replyHandler(nil,error.localizedDescription)}}}
            }
        case "documentsImport":
            guard let candidate=body["candidate"] as? String,let name=body["name"] as? String,let kind=body["kind"] as? String,DocumentStore.kinds.contains(kind) else {replyHandler(nil,"Некорректная карточка или документ");return}
            let panel=NSOpenPanel();panel.canChooseFiles=true;panel.canChooseDirectories=false;panel.allowsMultipleSelection=true
            panel.allowedContentTypes=kind=="bank" ? [.pdf] : [.pdf,.image]
            panel.message="Выберите PDF или изображения. Файлы будут скопированы в папку кандидата; оригиналы останутся на месте. До 50 МБ на файл, до 100 МБ за один раз."
            panel.beginSheetModal(for:window){answer in
                guard answer == .OK else {replyHandler(["files":[]],nil);return}
                let urls=panel.urls
                self.io.async {do {let files=try self.documentStore().importFiles(urls,candidate:candidate,name:name,kind:kind);DispatchQueue.main.async{replyHandler(["files":files],nil)}} catch {DispatchQueue.main.async{replyHandler(nil,error.localizedDescription)}}}
            }
        case "documentsInspect":
            guard let records=body["records"] as? [[String:Any]],records.count<=1000 else {replyHandler(nil,"Некорректный список документов");return}
            io.async {do {let result=try self.documentStore().inspect(records);DispatchQueue.main.async{replyHandler(result,nil)}} catch {DispatchQueue.main.async{replyHandler(nil,error.localizedDescription)}}}
        case "documentsReveal":
            guard let record=body["record"] as? [String:Any] else {replyHandler(nil,"Нет ссылки на документ");return}
            io.async {do {let url=try self.documentStore().fileURL(record);DispatchQueue.main.async{NSWorkspace.shared.activateFileViewerSelecting([url]);replyHandler(["ok":true],nil)}} catch {DispatchQueue.main.async{replyHandler(nil,error.localizedDescription)}}}
        case "documentsFolder":
            guard let candidate=body["candidate"] as? String,let name=body["name"] as? String else {replyHandler(nil,"Нет карточки кандидата");return}
            io.async {do {let url=try self.documentStore().folder(candidate:candidate,name:name);DispatchQueue.main.async{NSWorkspace.shared.open(url);replyHandler(["ok":true],nil)}} catch {DispatchQueue.main.async{replyHandler(nil,error.localizedDescription)}}}
        case "auditFot":
            io.async {
                do {
                    func rows(_ data: Data) throws -> [[String: Any]] {
                        let object = try JSONSerialization.jsonObject(with: data) as? [String: Any]
                        guard let result = object?["fot"] as? [[String: Any]] else { throw PlatformError.invalidData("ФОТ недоступен для сверки: разблокируйте дополнительное шифрование") }
                        return result
                    }
                    guard let current = try self.vault.read() else { throw PlatformError.invalidData("нет рабочей базы") }
                    let actual = try rows(current)
                    let path = Bundle.main.object(forInfoDictionaryKey: "WorkPlatformInitialImportPath") as? String
                    let original = try path.flatMap { FileManager.default.fileExists(atPath: $0) ? try rows(Data(contentsOf: URL(fileURLWithPath: $0))) : nil }
                    func compare(_ records: [[String: Any]]) -> [String: Any] {
                        var result: [String: Any] = ["count": records.count, "total": records.reduce(0.0) { $0 + (($1["fact"] as? NSNumber)?.doubleValue ?? 0) }]
                        if let original = original {
                            let index = Dictionary(uniqueKeysWithValues: records.map { ($0["id"] as! String, $0) })
                            result["missing"] = original.filter { index[$0["id"] as! String] == nil }.count
                            result["changed"] = original.filter { row in
                                guard let found = index[row["id"] as! String] else { return false }
                                return row.contains { name, value in !NSDictionary(dictionary: [name: value]).isEqual(to: [name: found[name] ?? NSNull()]) }
                            }.count
                            result["added"] = records.filter { item in !original.contains { $0["id"] as? String == item["id"] as? String } }.count
                        }
                        return result
                    }
                    let files = try FileManager.default.contentsOfDirectory(at: self.vault.backups, includingPropertiesForKeys: nil).filter { $0.pathExtension == "wpvault" }.sorted { $0.lastPathComponent < $1.lastPathComponent }
                    var copies = [[String: Any]]()
                    for file in files {
                        do { var report = compare(try rows(self.vault.decode(Data(contentsOf: file)))); report["file"] = file.lastPathComponent; copies.append(report) }
                        catch { copies.append(["file": file.lastPathComponent, "error": error.localizedDescription]) }
                    }
                    let report: [String: Any] = ["current": compare(actual), "sourceAvailable": original != nil, "sourceCount": original?.count ?? 0, "backups": copies]
                    DispatchQueue.main.async { replyHandler(report, nil) }
                } catch { DispatchQueue.main.async { replyHandler(nil, error.localizedDescription) } }
            }
        case "save":
            guard let text = body["text"] as? String, text.utf8.count <= 100 * 1024 * 1024 else { replyHandler(nil, "Слишком большой файл"); return }
            io.async {
                do { let counts = try self.vault.write(Data(text.utf8)); DispatchQueue.main.async { self.workspaceSnapshotText = text; self.recruiterBridge.noteSaved(text); replyHandler(["saved": true, "counts": counts], nil) } }
                catch { DispatchQueue.main.async { replyHandler(nil, error.localizedDescription) } }
            }
        case "snapshot":
            io.async {
                do { try self.vault.snapshot(); DispatchQueue.main.async { replyHandler(["ok": true], nil) } }
                catch { DispatchQueue.main.async { replyHandler(nil, error.localizedDescription) } }
            }
        case "telegramConfirmedSend":
            requireWorkspaceUnlocked(replyHandler) {
                do { self.beginConfirmedTelegramSend(try TelegramOutgoing.parse(body), reply: replyHandler) }
                catch { replyHandler(nil, error.localizedDescription) }
            }
        case "openMessenger":
            guard let index = body["index"] as? Int, (1...3).contains(index) else { replyHandler(nil, "Неизвестный мессенджер"); return }
            if let raw=body["url"] {
                guard let text=raw as? String else {replyHandler(nil,"Некорректная ссылка");return}
                do {portalDestinations[index]=try ChatLinkRules.destination(text,index:index)} catch {replyHandler(nil,error.localizedDescription);return}
            }
            tabs.selectedSegment = index; switchTab(); showPortalBanner(index); replyHandler(["ok": true], nil)
        case "messengerLocation":
            guard let index=body["index"] as? Int,let web=portals[index],let url=web.url else {replyHandler(nil,"Сначала откройте нужный диалог во вкладке мессенджера");return}
            do {_=try ChatLinkRules.destination(url.absoluteString,index:index);replyHandler(["url":url.absoluteString],nil)} catch {replyHandler(nil,"Вкладка не содержит адреса конкретного чата. Вставьте ссылку вручную; для WhatsApp можно указать международный номер.")}
        case "clipboard":
            guard let text = body["text"] as? String, text.utf8.count <= 1024 * 1024 else { replyHandler(nil, "Слишком большой текст"); return }
            NSPasteboard.general.clearContents()
            replyHandler(["copied": NSPasteboard.general.setString(text, forType: .string)], nil)
        case "clipboardImage":
            guard let encoded = body["base64"] as? String, encoded.utf8.count < 24 * 1024 * 1024,
                  let bytes = Data(base64Encoded: encoded), let image = NSImage(data: bytes) else { replyHandler(nil, "Некорректное изображение"); return }
            NSPasteboard.general.clearContents()
            replyHandler(["copied": NSPasteboard.general.writeObjects([image])], nil)
        case "download":
            guard let text = body["text"] as? String, let name = body["name"] as? String else { replyHandler(nil, "Нет данных"); return }
            savePanel(data: Data(text.utf8), name: name) { ok in replyHandler(["saved": ok], nil) }
        case "backups": showBackups(); replyHandler(["ok": true], nil)
        case "import": importData(); replyHandler(["ok": true], nil)
        case "vaultExport": exportVault(); replyHandler(["ok": true], nil)
        case "notificationAudio":
            guard let sound=body["sound"] as? String,let volume=body["volume"] as? Double else {replyHandler(nil,"Некорректные настройки звука");return}
            do {
                let audio=NotificationAudio();try audio.save(selection:sound,volume:volume)
                notificationPreview?.stop();notificationPreview=nil
                lastReminderSignature="";workspace.evaluateJavaScript("window.nativeScheduleReminders?.()",completionHandler:nil)
                replyHandler(audio.settings,nil)
            } catch {replyHandler(nil,error.localizedDescription)}
        case "notificationPreview":
            notificationPreview?.stop();notificationPreview=nil
            guard let url=NotificationAudio().file else {replyHandler(["muted":true],nil);return}
            guard let sound=NSSound(contentsOf:url,byReference:false),sound.play() else {replyHandler(nil,"Не удалось воспроизвести звук");return}
            notificationPreview=sound;replyHandler(["muted":false],nil)
        case "messengerSettings": messengerSettings(replyHandler)
        case "messengerAlerts":
            if let enabled=body["enabled"] as? Bool {UserDefaults.standard.set(enabled,forKey:"messengerAlerts");refreshMessengerPermission()}
            replyHandler(["ok":true],nil)
        case "messengerTest":
            guard messengerPermission == "granted",messengerAlerts else {replyHandler(nil,"Разрешите уведомления macOS и включите оповещения");return}
            testMessengerNotification(replyHandler)
        case "notifications": enableNotifications(); replyHandler(["ok": true], nil)
        case "reminders":
            guard let rows = body["items"] as? [[String: Any]], rows.count <= 100 else { replyHandler(nil, "Некорректные напоминания"); return }
            scheduleReminders(rows); replyHandler(["ok": true], nil)
        default: replyHandler(nil, "Неизвестное действие")
        }
    }
    @objc func importData() {
        flush { success in
            guard success else { return }
            let panel = NSOpenPanel(); panel.allowsMultipleSelection = false; panel.canChooseDirectories = false
            panel.message = "Выберите исходный JSON или защищённую копию .wpvault. Текущая версия будет сохранена перед заменой."
            panel.beginSheetModal(for: self.window) { response in
                guard response == .OK, let url = panel.url else { return }
                self.io.async {
                    do {
                        let bytes = try Data(contentsOf: url)
                        let data = bytes.starts(with: Vault.header) ? try self.vault.decode(bytes) : bytes
                        let counts = try DataCheck.validate(data)
                        DispatchQueue.main.async {
                            let alert = NSAlert(); alert.messageText = "Заменить рабочие данные?"
                            alert.informativeText = "В файле: кандидатов \(counts["cands"] ?? 0), штат \(counts["staff"] ?? 0), ФОТ \(counts["fot"] ?? 0). Текущие данные останутся в автоматической копии."
                            alert.addButton(withTitle: "Импортировать"); alert.addButton(withTitle: "Отмена")
                            alert.beginSheetModal(for: self.window) { answer in
                                guard answer == .alertFirstButtonReturn else { return }
                                self.io.async {
                                    do { try self.vault.snapshot(); DispatchQueue.main.async {
                                        let base64 = data.base64EncodedString()
                                        self.tabs.selectedSegment = 0; self.display(self.workspace)
                                        self.workspace.callAsyncJavaScript("return await window.nativeImport(base64)", arguments: ["base64": base64], in: nil, in: .page) { result in
                                            if case .failure(let error) = result { self.showError(error.localizedDescription) }
                                        }
                                    } } catch { DispatchQueue.main.async { self.showError(error.localizedDescription) } }
                                }
                            }
                        }
                    } catch { DispatchQueue.main.async { self.showError(error.localizedDescription) } }
                }
            }
        }
    }
    @objc func exportJSON() { workspace.evaluateJavaScript("window.nativeExportJSON()", completionHandler: nil) }
    @objc func exportVault() {
        flush { success in
            guard success else { return }
            self.io.async {
                do {
                    guard let plain = try self.vault.read() else { throw PlatformError.invalidData("пока нет сохранённых данных") }
                    let bytes = try self.vault.seal(plain)
                    DispatchQueue.main.async { self.savePanel(data: bytes, name: "work-platform-\(Self.day()).wpvault") { _ in } }
                } catch { DispatchQueue.main.async { self.showError(error.localizedDescription) } }
            }
        }
    }
    @MainActor func cloudCredentials() async -> (String,String)? {
        await withCheckedContinuation { continuation in
            let alert=NSAlert();alert.messageText="Вход в общую базу Work Space"
            alert.informativeText="Введите учётную запись, созданную владельцем в Firebase Authentication. Пароль передаётся только Google и не сохраняется."
            alert.addButton(withTitle:"Войти");alert.addButton(withTitle:"Отмена")
            let view=NSView(frame:NSRect(x:0,y:0,width:340,height:92))
            let mail=NSTextField(frame:NSRect(x:0,y:55,width:340,height:26));mail.placeholderString="Электронная почта"
            let password=NSSecureTextField(frame:NSRect(x:0,y:15,width:340,height:26));password.placeholderString="Пароль Firebase"
            view.addSubview(mail);view.addSubview(password);alert.accessoryView=view
            alert.beginSheetModal(for:window){answer in
                let value=answer == .alertFirstButtonReturn ? (mail.stringValue.trimmingCharacters(in:.whitespacesAndNewlines),password.stringValue) : nil
                password.stringValue="";continuation.resume(returning:value)
            }
            alert.window.initialFirstResponder=mail
        }
    }

    func savePanel(data: Data, name: String, completion: @escaping (Bool) -> Void) {
        let panel = NSSavePanel(); panel.nameFieldStringValue = URL(fileURLWithPath: name).lastPathComponent
        panel.beginSheetModal(for: window) { response in
            guard response == .OK, let url = panel.url else { completion(false); return }
            do { try data.write(to: url, options: .atomic); try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: url.path); completion(true) }
            catch { self.showError(error.localizedDescription); completion(false) }
        }
    }
    @objc func showBackups() { NSWorkspace.shared.open(vault.backups) }
    @objc func showPerformanceJournal() {
        PerfJournal.shared.drain()
        guard let file=PerfJournal.shared.fileURL,FileManager.default.fileExists(atPath:file.path) else {showError("Журнал производительности пока пуст. Он появится после первых записей.");return}
        NSWorkspace.shared.activateFileViewerSelecting([file])
    }
    @objc func enableNotifications() {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { granted, error in
            DispatchQueue.main.async {
                if let error = error { self.showError(error.localizedDescription) }
                else { self.refreshMessengerPermission(); self.workspace.evaluateJavaScript("window.nativeRefreshNotificationSettings?.()",completionHandler:nil); self.lastReminderSignature = ""; self.workspace.evaluateJavaScript("window.nativeScheduleReminders?.()", completionHandler: nil); self.banner.stringValue = granted ? "Уведомления разрешены" : "Уведомления не разрешены в macOS" }
            }
        }
    }
    func applicationDidBecomeActive(_ notification: Notification) { refreshMessengerPermission();workspace?.evaluateJavaScript("window.nativeRefreshNotificationSettings?.()",completionHandler:nil) }
    func scheduleReminders(_ rows: [[String: Any]]) {
        let signature = String(describing: rows)
        guard signature != lastReminderSignature else { return }; lastReminderSignature = signature
        let center = UNUserNotificationCenter.current()
        center.getNotificationSettings { settings in
            guard settings.authorizationStatus == .authorized else { return }
            center.getPendingNotificationRequests { existing in
                center.removePendingNotificationRequests(withIdentifiers: existing.filter { $0.identifier.hasPrefix("work-task-") }.map(\.identifier))
                for row in rows.prefix(60) {
                    guard let id = row["id"] as? String, let when = row["when"] as? Double, when / 1000 > Date().timeIntervalSince1970 + 5 else { continue }
                    let content = UNMutableNotificationContent(); content.userInfo = ["workReminderID": id]; content.title = "Work Space"; content.body = "Пора выполнить запланированное действие. Откройте раздел «Сегодня»."; content.sound = NotificationAudio().sound
                    let date = Date(timeIntervalSince1970: when / 1000)
                    let components = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: date)
                    center.add(UNNotificationRequest(identifier: "work-task-" + id, content: content, trigger: UNCalendarNotificationTrigger(dateMatching: components, repeats: false))) { _ in }
                }
            }
        }
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler completionHandler: @escaping () -> Void) {
        if let index=response.notification.request.content.userInfo["workMessenger"] as? Int,(1...3).contains(index) {
            DispatchQueue.main.async {self.tabs.selectedSegment=index;self.switchTab();self.window.makeKeyAndOrderFront(nil);NSApp.activate(ignoringOtherApps:true)}
        }
        if let id = response.notification.request.content.userInfo["workReminderID"] as? String {
            DispatchQueue.main.async {
                if self.interfaceReady { self.openReminder(id) } else { self.pendingReminder = id }
            }
        }
        completionHandler()
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .sound])
    }
    func openReminder(_ id: String) {
        tabs.selectedSegment = 0; display(workspace); window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true)
        workspace.callAsyncJavaScript("return window.nativeOpenReminder(id)", arguments: ["id": id], in: nil, in: .page, completionHandler: nil)
    }
    func windowDidResize(_ notification: Notification) {
        if splitMode { applySplitLayout(); return }
        guard tabs.selectedSegment==1 || tabs.selectedSegment==2, let web=portals[tabs.selectedSegment] else { return }
        pinFull(web)
    }
    func splitView(_ splitView: NSSplitView, constrainMinCoordinate proposedMinimumPosition: CGFloat, ofSubviewAt dividerIndex: Int) -> CGFloat {
        MessengerSplit.minimumPane
    }
    func splitView(_ splitView: NSSplitView, constrainMaxCoordinate proposedMaximumPosition: CGFloat, ofSubviewAt dividerIndex: Int) -> CGFloat {
        max(MessengerSplit.minimumPane, splitView.bounds.width - MessengerSplit.minimumPane - splitView.dividerThickness)
    }
    func splitView(_ splitView: NSSplitView, canCollapseSubview subview: NSView) -> Bool { false }
    func splitViewDidResizeSubviews(_ notification: Notification) {
        guard splitPairVisible, !splitAdjusting, let left = messengerSplit.arrangedSubviews.first else { return }
        let span = messengerSplit.bounds.width - messengerSplit.dividerThickness
        guard span > 0 else { return }
        splitFraction = left.bounds.width / span
    }
    func windowDidExitFullScreen(_ notification: Notification) {
        guard let reply = deferredUpdateInstall else { return }
        deferredUpdateInstall = nil
        continueUpdateInstall(reply)
    }
    func windowDidFailToExitFullScreen(_ window: NSWindow) {
        guard let reply = deferredUpdateInstall else { return }
        deferredUpdateInstall = nil
        reply(nil, "Не удалось подтвердить сохранение. Приложение не заменено.")
    }
    func continueUpdateInstall(_ replyHandler: @escaping (Any?, String?) -> Void) {
        guard !cloudBusy else {replyHandler(nil,"Дождитесь завершения облачного запроса и повторите установку.");return}
        workspace.callAsyncJavaScript("return await window.nativePrepareUpdate()",arguments:[:],in:nil,in:.page){result in
            guard case .success(let value)=result,value as? Bool==true else {self.workspace.evaluateJavaScript("window.nativeUpdateAborted?.()",completionHandler:nil);replyHandler(nil,"Не удалось подтвердить сохранение. Приложение не заменено.");return}
            self.io.async {
                do {
                    try self.vault.snapshot()
                    DispatchQueue.main.async {
                        do {let installer=try self.updater.installerProcess(target:Bundle.main.bundleURL,pid:ProcessInfo.processInfo.processIdentifier);try installer.run();replyHandler(["message":"Установка после завершения приложения…"],nil);NSApp.terminate(nil)}
                        catch {self.workspace.evaluateJavaScript("window.nativeUpdateAborted?.()",completionHandler:nil);replyHandler(nil,error.localizedDescription)}
                    }
                }catch {DispatchQueue.main.async{self.workspace.evaluateJavaScript("window.nativeUpdateAborted?.()",completionHandler:nil);replyHandler(nil,error.localizedDescription)}}
            }
        }
    }
    func flush(_ completion: @escaping (Bool) -> Void) {
        guard workspaceReady else { completion(true); return }
        workspace.callAsyncJavaScript("return await window.nativeFlush()", arguments: [:], in: nil, in: .page) { result in
            switch result {
            case .success(let value): completion((value as? Bool) == true)
            case .failure: self.showError("Не удалось подтвердить сохранение. Оставьте приложение открытым и попробуйте ещё раз."); completion(false)
            }
        }
    }
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        if exiting || workspace == nil { return .terminateNow }
        flush { success in
            if success { self.exiting = true; sender.reply(toApplicationShouldTerminate: true) }
            else { sender.reply(toApplicationShouldTerminate: false) }
        }
        return .terminateLater
    }
    func windowShouldClose(_ sender: NSWindow) -> Bool { NSApp.terminate(nil); return false }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool { window?.makeKeyAndOrderFront(nil); return true }
    func showError(_ message: String) { let alert = NSAlert(); alert.messageText = "Work Space"; alert.informativeText = message; alert.alertStyle = .warning; if let window = window { alert.beginSheetModal(for: window) } else { alert.runModal() } }
    func fatalAlert(_ message: String) { showError(message); NSApp.terminate(nil) }
    @objc func about() {
        showError("Work Space 1.3.6 для Apple Silicon. Функции v1.7, защищённое локальное хранение и задачи. Веб-вкладки мессенджеров ещё не синхронизируют переписку с карточками. Копии .wpvault привязаны к ключу этого Mac; для переноса используйте JSON с паролем.")
    }
    static func day() -> String { let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; return f.string(from: Date()) }
}

func selfTest() throws {
    let engineUA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)"
    let fixedUA = PortalIdentity.whatsAppUserAgent(base: engineUA, safariVersion: "27.2")
    guard fixedUA.contains("Version/27.2 Safari/605.1.15"), fixedUA.contains("AppleWebKit/605.1.15"), !fixedUA.contains("Chrome"), PortalIdentity.whatsAppUserAgent(base: fixedUA, safariVersion: "27.2") == fixedUA else { throw PlatformError.invalidData("browser identity regression") }

    let root = FileManager.default.temporaryDirectory.appendingPathComponent("work-platform-test-" + UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: root) }
    let key = SymmetricKey(size: .bits256)
    let vault = try Vault(directory: root, testKey: key)
    let original = Data("{\"cands\":[{\"id\":\"c1\",\"unknown\":\"сохраняется\"}],\"staff\":[],\"fot\":[],\"sheets\":[],\"media\":[],\"custom\":{\"version\":7}}".utf8)
    let counts = try vault.write(original)
    guard counts["cands"] == 1, try vault.read() == original else { throw PlatformError.corrupt }
    let encrypted = try Data(contentsOf: vault.file)
    guard !encrypted.contains(Data("сохраняется".utf8)), try vault.decode(encrypted) == original else { throw PlatformError.corrupt }
    var tampered = encrypted; tampered[tampered.count - 1] ^= 1
    do { _ = try vault.decode(tampered); throw PlatformError.invalidData("tampering accepted") } catch PlatformError.corrupt { }
    do { _ = try vault.write(Data("{}".utf8)); throw PlatformError.invalidData("invalid schema accepted") } catch PlatformError.invalidData(let reason) { guard reason != "invalid schema accepted" else { throw PlatformError.corrupt } }
    guard try vault.read() == original else { throw PlatformError.corrupt }
    try vault.snapshot()
    guard try FileManager.default.contentsOfDirectory(atPath: vault.backups.path).count == 1 else { throw PlatformError.corrupt }
    do { _ = try Vault(directory: root, testKey: key); throw PlatformError.invalidData("lock failed") } catch PlatformError.locked { }
    let identities = Data("{\"cands\":[{\"id\":\"c1\",\"desktopPersonId\":\"p1\"}],\"staff\":[],\"fot\":[],\"sheets\":[],\"desktopPeople\":{\"version\":1,\"people\":[{\"id\":\"p1\",\"name\":\"Test\"}],\"merges\":[]}}".utf8)
    _ = try vault.write(identities)
    let badIdentities = Data(String(decoding: identities, as: UTF8.self).replacingOccurrences(of: "\"desktopPersonId\":\"p1\"", with: "\"desktopPersonId\":\"missing\"").utf8)
    do { _ = try vault.write(badIdentities); throw PlatformError.corrupt } catch PlatformError.invalidData { }
    guard try vault.read() == identities else { throw PlatformError.corrupt }
    if let source = ProcessInfo.processInfo.environment["WORK_PLATFORM_TEST_SOURCE"] {
        let data = try Data(contentsOf: URL(fileURLWithPath: source)); let check = try vault.write(data)
        guard try vault.read() == data else { throw PlatformError.corrupt }
        print("Source round-trip: \(check.sorted { $0.key < $1.key })")
    }
    print("PASS: exact round-trip, AES-GCM, tampering rejection, invalid data preservation, snapshots, single-writer lock")
}

if CommandLine.arguments.contains("--self-test") {
    do { try selfTest() } catch { fputs("Self-test failed: \(error.localizedDescription)\n", stderr); exit(1) }
} else {
    let application = NSApplication.shared
    let delegate = AppDelegate()
    application.delegate = delegate
    application.setActivationPolicy(.regular)
    application.run()
}
