import AppKit
import QuartzCore

struct ChromePalette {
    let background: NSColor, surface: NSColor, border: NSColor, text: NSColor, muted: NSColor, accent: NSColor, selection: NSColor
    let dark: Bool
    static func color(_ hex: UInt32) -> NSColor { NSColor(srgbRed: CGFloat((hex >> 16) & 255)/255, green: CGFloat((hex >> 8) & 255)/255, blue: CGFloat(hex & 255)/255, alpha: 1) }
    static func named(_ name: String) -> Self {
        if name == "light" { return Self(background:color(0xf3f0e9),surface:color(0xfaf7f0),border:color(0xd8d4cd),text:color(0x252c36),muted:color(0x64717e),accent:color(0x527eaf),selection:color(0xe5e7e6),dark:false) }
        // Stripe shell colours from Resources/glass.css; the selected tab uses the hover accent for contrast.
        if name == "stripe-light" { return Self(background:color(0xf6f9fc),surface:color(0xffffff),border:color(0xe3e8ee),text:color(0x0a2540),muted:color(0x425466),accent:color(0x5147e5),selection:color(0xeef2f6),dark:false) }
        if name == "stripe-dark" { return Self(background:color(0x0a1628),surface:color(0x122033),border:color(0x24344a),text:color(0xf6f9fc),muted:color(0xc1c9d2),accent:color(0x918bff),selection:color(0x1c2e48),dark:true) }
        let colors: (UInt32,UInt32)
        switch name {
        case "amber": colors=(0xe6c38b,0x514735)
        case "emerald": colors=(0x92d8b1,0x35483c)
        case "indigo": colors=(0xb3a7eb,0x443e52)
        default: colors=(0x8cbdfd,0x3c4652)
        }
        return Self(background:color(0x302e2c),surface:color(0x3a3836),border:color(0x4b4844),text:color(0xfffaf3),muted:color(0xc3bcb4),accent:color(colors.0),selection:color(colors.1),dark:true)
    }
}

// NSButton retains keyboard and accessibility behavior; drawing follows the workspace palette.
final class ChromeButton: NSButton {
    var palette=ChromePalette.named("light") { didSet { needsDisplay=true } }
    var selected=false { didSet { needsDisplay=true; setAccessibilityValue(selected ? 1 : 0) } }
    var symbol: String?
    var outlined=false
    var reservesBadge=false
    var unread:Int?
    var unreadStale=false
    private var hover=false
    override var isEnabled: Bool { didSet { needsDisplay=true } }
    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        trackingAreas.forEach(removeTrackingArea)
        addTrackingArea(NSTrackingArea(rect:.zero,options:[.mouseEnteredAndExited,.activeInKeyWindow,.inVisibleRect],owner:self,userInfo:nil))
    }
    override func mouseEntered(with event: NSEvent) { hover=true; needsDisplay=true }
    override func mouseExited(with event: NSEvent) { hover=false; needsDisplay=true }
    override func draw(_ dirtyRect: NSRect) {
        let background=selected ? palette.selection : hover && isEnabled ? palette.surface : palette.background
        let shape=NSBezierPath(roundedRect:bounds.insetBy(dx:0.5,dy:0.5),xRadius:17,yRadius:17)
        background.setFill();shape.fill()
        if outlined || selected { palette.border.setStroke();shape.lineWidth=1;shape.stroke() }
        let ink=(selected ? palette.accent : palette.text).withAlphaComponent(isEnabled ? 1 : 0.35)
        let font=NSFont.systemFont(ofSize:12,weight:.semibold)
        let attributes:[NSAttributedString.Key:Any]=[.font:font,.foregroundColor:ink]
        let size=(title as NSString).size(withAttributes:attributes)
        // A fixed icon cell and text baseline keep all tabs aligned, even when
        // selection or unread counts change. SF Symbols retain their proportions.
        let iconWidth:CGFloat=symbol == nil ? 0 : 30
        let x:CGFloat=title.isEmpty ? (bounds.width-22)/2 : 12
        if let symbol=symbol,let icon=NSImage(systemSymbolName:symbol,accessibilityDescription:nil)?.withSymbolConfiguration(NSImage.SymbolConfiguration(pointSize:14,weight:.medium).applying(NSImage.SymbolConfiguration(paletteColors:[ink]))) {
            let scale=min(22/icon.size.width,14/icon.size.height)
            let width=icon.size.width*scale,height=icon.size.height*scale
            icon.draw(in:NSRect(x:x+(22-width)/2,y:(bounds.height-height)/2,width:width,height:height))
        }
        (title as NSString).draw(at:NSPoint(x:x+iconWidth,y:(bounds.height-size.height)/2),withAttributes:attributes)
        if let count=unread,count>0 {
            let text=count>99 ? "99+" : String(count)
            let rect=NSRect(x:bounds.width-39,y:(bounds.height-19)/2,width:27,height:19)
            (unreadStale ? palette.muted : NSColor.systemRed).setFill()
            NSBezierPath(roundedRect:rect,xRadius:17,yRadius:17).fill()
            let attrs:[NSAttributedString.Key:Any]=[.font:NSFont.systemFont(ofSize:10,weight:.bold),.foregroundColor:NSColor.white]
            let size=(text as NSString).size(withAttributes:attrs)
            (text as NSString).draw(at:NSPoint(x:rect.midX-size.width/2,y:rect.midY-size.height/2),withAttributes:attrs)
        }
        if window?.firstResponder === self {
            palette.accent.setStroke();let ring=NSBezierPath(roundedRect:bounds.insetBy(dx:2,dy:2),xRadius:7,yRadius:7);ring.lineWidth=2;ring.stroke()
        }
    }
    init(title:String,symbol:String?=nil,target:AnyObject?,action:Selector?,badge:Bool=false,width:CGFloat?=nil) {
        self.symbol=symbol;self.reservesBadge=badge;super.init(frame:.zero)
        self.title=title;self.target=target;self.action=action;isBordered=false;focusRingType = .none
        translatesAutoresizingMaskIntoConstraints=false
        NSLayoutConstraint.activate([heightAnchor.constraint(equalToConstant:34),widthAnchor.constraint(equalToConstant:width ?? (ceil((title as NSString).size(withAttributes:[.font:NSFont.systemFont(ofSize:12,weight:.semibold)]).width)+(symbol == nil ? 24 : 54)+(badge ? 35 : 0)))])
        setAccessibilityLabel(title)
    }
    required init?(coder:NSCoder) { fatalError("init(coder:) has not been implemented") }
}

final class ChromeTabs: NSStackView {
    var selectedSegment=0 { didSet { updateSelection() } }
    var onSelect:(()->Void)?
    private var buttons=[ChromeButton]()
    init(labels:[String]) {
        super.init(frame:.zero);orientation = .horizontal;spacing=4
        let messengerWidth=labels.dropFirst().map {ceil(($0 as NSString).size(withAttributes:[.font:NSFont.systemFont(ofSize:12,weight:.semibold)]).width)+89}.max() ?? 150
        for (index,label) in labels.enumerated() {
            let button=ChromeButton(title:label,symbol:["square.grid.2x2","paperplane","bubble.left.and.bubble.right","phone.bubble"][index],target:self,action:#selector(selectTab(_:)),badge:index != 0,width:index == 0 ? nil : messengerWidth)
            button.tag=index;button.toolTip=(index == 0 ? "Рабочее пространство" : label+" · веб-версия")+" · "+TabShortcut.hint(tab:index)
            buttons.append(button);addArrangedSubview(button)
        }
        setAccessibilityLabel("Рабочее пространство и мессенджеры");updateSelection()
    }
    func updateUnread(index:Int,count:Int?,unit:String,stale:Bool) {
        guard buttons.indices.contains(index) else {return}
        let button=buttons[index];button.unread=count;button.unreadStale=stale;button.needsDisplay=true
        let label=unit == "chats" ? "непрочитанных чатов" : unit == "messages" ? "непрочитанных сообщений" : "непрочитано"
        let text=button.title+(index == 1 ? " · папка «Новые» · " : index == 2 ? " · папка «Новые сообщения» · " : " · ")+(count.map {"\($0) \(label)"} ?? "счётчик ещё не получен")+(stale ? " · нет актуального подключения" : "")
        button.toolTip=text+" · "+TabShortcut.hint(tab:index);button.setAccessibilityLabel(text)
    }
    func apply(_ palette:ChromePalette) { buttons.forEach { $0.palette=palette } }
    private func updateSelection() { for (index,button) in buttons.enumerated() { button.selected=index == selectedSegment } }
    @objc private func selectTab(_ sender:NSButton) { selectedSegment=sender.tag;onSelect?() }
    required init?(coder:NSCoder) { fatalError("init(coder:) has not been implemented") }
}


