import Foundation
import ImageIO
import UniformTypeIdentifiers

struct MediaImporter {
    static let maxFileBytes=20*1024*1024
    static func decode(_ bytes:Data,name:String,maxPixels:Int=1600,quality:Double=0.82)throws->[String:Any] {
        guard !bytes.isEmpty,bytes.count<=maxFileBytes else {throw CloudFailure(message:"Изображение должно быть размером до 20 МБ.")}
        guard let source=CGImageSourceCreateWithData(bytes as CFData,nil),CGImageSourceGetCount(source)>0,
              let properties=CGImageSourceCopyPropertiesAtIndex(source,0,nil) as? [CFString:Any],
              let width=properties[kCGImagePropertyPixelWidth] as? Int,let height=properties[kCGImagePropertyPixelHeight] as? Int,
              width>0,height>0,width<=50000,height<=50000,Double(width)*Double(height)<=100_000_000 else {throw CloudFailure(message:"Не удалось прочитать изображение. Поддерживаются JPG, PNG, HEIC, WebP, GIF и TIFF.")}
        let options:[CFString:Any]=[kCGImageSourceCreateThumbnailFromImageAlways:true,kCGImageSourceThumbnailMaxPixelSize:maxPixels,kCGImageSourceCreateThumbnailWithTransform:true,kCGImageSourceShouldCacheImmediately:true]
        guard let image=CGImageSourceCreateThumbnailAtIndex(source,0,options as CFDictionary) else {throw CloudFailure(message:"Не удалось подготовить изображение.")}
        let output=NSMutableData()
        guard let destination=CGImageDestinationCreateWithData(output,UTType.jpeg.identifier as CFString,1,nil) else {throw CloudFailure(message:"Не удалось создать JPEG.")}
        CGImageDestinationAddImage(destination,image,[kCGImageDestinationLossyCompressionQuality:quality] as CFDictionary)
        guard CGImageDestinationFinalize(destination),output.length<=3*1024*1024 else {throw CloudFailure(message:"После обработки изображение слишком велико. Выберите изображение меньшего размера.")}
        let data=output as Data
        return ["data":"data:image/jpeg;base64,"+data.base64EncodedString(),"mime":"image/jpeg","w":image.width,"h":image.height,"bytes":data.count]
    }
}
