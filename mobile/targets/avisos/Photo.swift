import Foundation
import ImageIO
import UniformTypeIdentifiers

enum Photo {
  /// Dónde está la foto. Solo por conexión segura.
  static func address(in userInfo: [AnyHashable: Any]) -> URL? {
    guard let body = userInfo["body"] as? [String: Any],
          let rich = body["_richContent"] as? [String: Any],
          let text = rich["image"] as? String,
          let url = URL(string: text), url.scheme == "https" else { return nil }
    return url
  }

  /// La pasa a JPEG chico y derecho: los avisos no aceptan WebP, y esta pieza tiene muy poca memoria.
  static func shrink(_ file: URL, side: Int = 900) -> URL? {
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: side,
    ]
    let target = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".jpg")
    guard let source = CGImageSourceCreateWithURL(file as CFURL, nil),
          let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary),
          let output = CGImageDestinationCreateWithURL(target as CFURL, UTType.jpeg.identifier as CFString, 1, nil) else { return nil }
    CGImageDestinationAddImage(output, image, [kCGImageDestinationLossyCompressionQuality: 0.8] as CFDictionary)
    return CGImageDestinationFinalize(output) ? target : nil
  }
}
