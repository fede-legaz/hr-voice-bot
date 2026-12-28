import Foundation
import Security

/// La sesión de la app, del cajón del llavero que comparten las dos (src/lib/store.ts).
enum Session {
  static func key() throws -> String {
    var item: CFTypeRef?
    let status = SecItemCopyMatching([
      kSecClass: kSecClassGenericPassword,
      kSecAttrService: "app:no-auth", // Así la guarda expo-secure-store.
      kSecAttrAccount: Data("hrbot.session".utf8),
      kSecMatchLimit: kSecMatchLimitOne,
      kSecReturnData: true,
    ] as CFDictionary, &item)
    if status == errSecInteractionNotAllowed { throw Refusal(text: "Desbloqueá el teléfono y probá de nuevo.") }
    guard status == errSecSuccess, let data = item as? Data, let key = String(data: data, encoding: .utf8), !key.isEmpty else {
      throw Refusal(text: "Abrí HRBOT una vez para usar esto desde los avisos.")
    }
    return key
  }
}
