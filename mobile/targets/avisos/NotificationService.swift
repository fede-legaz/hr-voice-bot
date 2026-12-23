import Foundation
import UserNotifications

/// Baja la foto que manda el servidor y la pega al aviso. Si algo falla o tarda, el aviso sale igual, sin foto.
final class NotificationService: UNNotificationServiceExtension {
  private let lock = NSLock()
  private var deliver: ((UNNotificationContent) -> Void)?
  private var original: UNNotificationContent?
  private var task: URLSessionTask?

  override func didReceive(_ request: UNNotificationRequest, withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void) {
    lock.withLock {
      deliver = contentHandler
      original = request.content
    }
    guard let url = Photo.address(in: request.content.userInfo) else { return finish(nil) }
    // Sin guardar nada en el teléfono: la foto queda solo en el aviso, y se va con él.
    let download = URLSession(configuration: .ephemeral).downloadTask(with: URLRequest(url: url, timeoutInterval: 20)) { [weak self] file, response, _ in
      guard let file, (response as? HTTPURLResponse)?.statusCode == 200,
            let small = Photo.shrink(file),
            let picture = try? UNNotificationAttachment(identifier: "foto", url: small),
            let content = request.content.mutableCopy() as? UNMutableNotificationContent else { self?.finish(nil); return }
      content.attachments = [picture]
      self?.finish(content)
    }
    lock.withLock { task = download }
    download.resume()
  }

  override func serviceExtensionTimeWillExpire() {
    lock.withLock { task }?.cancel()
    finish(nil)
  }

  /// Una sola vez, venga de donde venga.
  private func finish(_ content: UNNotificationContent?) {
    let (send, plain) = lock.withLock {
      defer { deliver = nil }
      return (deliver, original)
    }
    if let send, let result = content ?? plain { send(result) }
  }
}
