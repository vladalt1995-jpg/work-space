import Cocoa
// Shared geometry with Resources/brand.svg; AppKit renders all icon sizes natively.
let output = CommandLine.arguments[1]
let image = NSImage(size: NSSize(width:1024,height:1024))
image.lockFocus()
let transform = NSAffineTransform(); transform.translateX(by:32,yBy:992); transform.scaleX(by:15,yBy:-15); transform.concat()
func color(_ r:CGFloat,_ g:CGFloat,_ b:CGFloat,_ a:CGFloat=1)->NSColor { NSColor(srgbRed:r/255,green:g/255,blue:b/255,alpha:a) }
let tile = NSBezierPath(roundedRect:NSRect(x:2,y:2,width:60,height:60),xRadius:18,yRadius:18)
NSGradient(starting:color(48,52,82),ending:color(20,25,41))!.draw(in:tile,angle:45)
color(255,255,255,0.12).setStroke();tile.lineWidth=0.65;tile.stroke()
func orbit(_ angle:CGFloat,_ light:NSColor,_ dark:NSColor) {
 NSGraphicsContext.saveGraphicsState()
 let t=NSAffineTransform();t.translateX(by:32,yBy:32);t.rotate(byDegrees:angle);t.translateX(by:-32,yBy:-32);t.concat()
 let frame=NSBezierPath(roundedRect:NSRect(x:14,y:20,width:36,height:24),xRadius:8,yRadius:8)
 light.withAlphaComponent(0.07).setFill();frame.fill()
 frame.lineWidth=4.5
 // Gradient fills the stroked rounded frame.
 let ctx=NSGraphicsContext.current!.cgContext
 ctx.saveGState()
 let path=CGPath(roundedRect:CGRect(x:14,y:20,width:36,height:24),cornerWidth:8,cornerHeight:8,transform:nil)
 ctx.addPath(path);ctx.setLineWidth(4.5);ctx.replacePathWithStrokedPath();ctx.clip()
 NSGradient(starting:light,ending:dark)!.draw(in:NSRect(x:10,y:16,width:44,height:32),angle:45)
 ctx.restoreGState()
 NSGraphicsContext.restoreGraphicsState()
}
orbit(-38,color(194,186,255),color(123,121,244));orbit(38,color(177,255,240),color(86,203,212))
NSGraphicsContext.saveGraphicsState()
let center=NSAffineTransform();center.translateX(by:32,yBy:32);center.rotate(byDegrees:45);center.translateX(by:-32,yBy:-32);center.concat()
color(238,252,252).setFill();NSBezierPath(roundedRect:NSRect(x:28.5,y:28.5,width:7,height:7),xRadius:2,yRadius:2).fill()
NSGraphicsContext.restoreGraphicsState()
image.unlockFocus()
let rep=NSBitmapImageRep(data:image.tiffRepresentation!)!
try rep.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:output))
