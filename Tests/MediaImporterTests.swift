import Foundation
import AppKit
import ImageIO
@main struct MediaTests {
 static func main()throws {
  let image=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:2400,pixelsHigh:1200,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
  image.setColor(.red,atX:0,y:0)
  let data=image.representation(using:.png,properties:[:])!
  let result=try MediaImporter.decode(data,name:"Тест.png")
  guard result["mime"] as? String=="image/jpeg",result["w"] as? Int==1600,result["h"] as? Int==800,(result["data"] as? String)?.hasPrefix("data:image/jpeg;base64,")==true else {fatalError("image import")}
  for bytes in [Data(),Data("not an image".utf8),Data(repeating:0,count:MediaImporter.maxFileBytes+1)] {do {_ = try MediaImporter.decode(bytes,name:"bad.png");fatalError("invalid accepted")}catch is CloudFailure{}}
  print("PASS: native PNG decode, bounded 1600px thumbnail, JPEG payload, malformed/empty/oversized rejection")
 }
}
