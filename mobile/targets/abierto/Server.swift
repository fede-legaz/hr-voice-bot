import Foundation

/// Algo que no se pudo hacer, dicho para la persona. `asks`: no es un no, HRBOT pide que lo confirme.
struct Refusal: Error { let text: String; var asks = false }

/// GET /app/people/:id/notice
struct Notice: Decodable {
  struct Slot: Decodable { let at: String; let label: String }
  struct Audio: Decodable, Equatable { let id: String; let seconds: Double? }
  let status: String
  let can_call: Bool
  let can_schedule: Bool
  let slots: [Slot]
  let audio: Audio?
}

/// Lo mismo que le pide la app a HRBOT, con la misma sesión: qué puede hacer cada uno lo decide el servidor.
enum Server {
  private struct Answer: Decodable { let said: String? }
  private struct Failure: Decodable { let error: String?; let question: String? }

  static func notice(_ person: String, call: String?) async throws -> Notice {
    let extra = call.map { "?call=\($0)" } ?? ""
    return try read(try await send("/app/people/\(person)/notice\(extra)"))
  }

  /// `sure`: ya se le preguntó.
  static func call(_ person: String, sure: Bool = false) async throws -> String {
    let answer: Answer = try read(try await send("/app/people/\(person)/call", body: sure ? ["from_notice": "1", "sure": "1"] : ["from_notice": "1"]))
    return answer.said ?? "HRBOT está llamando."
  }

  static func schedule(_ person: String, at: String) async throws -> String {
    let answer: Answer = try read(try await send("/app/people/\(person)/schedule-call", body: ["at": at]))
    return answer.said ?? "Listo, quedó programada."
  }

  static func audio(_ call: String) async throws -> Data {
    try await send("/admin/calls/\(call)/audio", timeout: 90)
  }

  private static func read<T: Decodable>(_ data: Data) throws -> T {
    do { return try JSONDecoder().decode(T.self, from: data) } catch { throw Refusal(text: busy) }
  }

  // Sin guardar nada en el teléfono.
  private static let web = URLSession(configuration: .ephemeral)
  private static let busy = "HRBOT está tardando en contestar. Probá de nuevo en un rato."

  private static func send(_ path: String, body: [String: String]? = nil, timeout: TimeInterval = 30) async throws -> Data {
    guard let base = Bundle.main.object(forInfoDictionaryKey: "HRBOTServer") as? String, let url = URL(string: base + path) else { throw Refusal(text: busy) }
    var request = URLRequest(url: url, timeoutInterval: timeout)
    request.setValue("Bearer \(try Session.key())", forHTTPHeaderField: "Authorization")
    if let body {
      request.httpMethod = "POST"
      request.setValue("application/json", forHTTPHeaderField: "Content-Type")
      request.httpBody = try JSONEncoder().encode(body)
    }
    let data: Data, response: URLResponse
    do {
      (data, response) = try await web.data(for: request)
    } catch {
      // Pudo haberse hecho igual: que lo mire antes de repetir.
      throw Refusal(text: body == nil ? "Sin conexión con HRBOT. Revisá la señal." : "Se cortó la conexión. Abrí la ficha para ver si quedó hecho.")
    }
    guard let status = (response as? HTTPURLResponse)?.statusCode, status == 200 else {
      let failure = try? JSONDecoder().decode(Failure.self, from: data)
      if let question = failure?.question { throw Refusal(text: question, asks: true) }
      throw Refusal(text: reasons[failure?.error ?? ""] ?? busy)
    }
    return data
  }

  // Las mismas palabras que usa la app (src/lib/words.ts).
  private static let reasons = [
    "session_expired": "Se cerró tu sesión. Abrí HRBOT y entrá de nuevo.",
    "forbidden": "Tu usuario no tiene permiso para esto.",
    "brand_not_allowed": "Es de un local que no tenés asignado.",
    "not_found": "No lo encontramos. Puede que lo hayan borrado.",
    "call_in_progress": "Ya hay una llamada en curso con esta persona.",
    "calls_unavailable": "Las llamadas no están configuradas en HRBOT.",
    "call_failed": "La llamada no salió. Probá de nuevo en un rato.",
    "missing_phone": "No tiene un teléfono cargado.",
    "missing_cv_text": "No hay datos de esta persona para que HRBOT la entreviste.",
    "bad_time": "Esa hora ya no se puede. Elegí otra.",
    "no_audio": "Esta entrevista no tiene audio.",
  ]
}
