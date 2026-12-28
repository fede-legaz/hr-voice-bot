import SwiftUI
import UserNotifications
import UserNotificationsUI

/// El aviso abierto. Los botones se atienden acá mismo, hablando con HRBOT: la app no se abre.
final class NotificationViewController: UIViewController, UNNotificationContentExtension {
  private let shown = Shown()
  private let player = Player()
  private lazy var host = UIHostingController(rootView: OpenNotice(shown: shown, player: player) { [weak self] in
    self?.extensionContext?.performNotificationDefaultAction()
  })

  /// De quién es este aviso. No cambia aunque llegue otro mientras está abierto.
  private var about: About?
  private var notice: Notice?
  private var work: Task<Void, Never>?

  override func viewDidLoad() {
    super.viewDidLoad()
    host.view.backgroundColor = .clear
    host.safeAreaRegions = []
    addChild(host)
    view.addSubview(host.view)
    host.didMove(toParent: self)
  }

  override func viewDidLayoutSubviews() {
    super.viewDidLayoutSubviews()
    host.view.frame = view.bounds
    fit()
  }

  override func viewDidDisappear(_ animated: Bool) {
    super.viewDidDisappear(animated)
    player.close()
  }

  /// El alto justo. Se mide después de que la pantalla tomó el cambio: antes, mediría lo de recién y cortaría el texto.
  private func fitSoon() { DispatchQueue.main.async { [weak self] in self?.fit() } }

  private func fit() {
    guard view.bounds.width > 0 else { return }
    host.view.layoutIfNeeded()
    let height = max(1, host.sizeThatFits(in: CGSize(width: view.bounds.width, height: 5000)).height.rounded(.up))
    if abs(preferredContentSize.height - height) > 0.5 { preferredContentSize = CGSize(width: view.bounds.width, height: height) }
  }

  // MARK: - Lo que se ve

  func didReceive(_ notification: UNNotification) {
    guard about == nil else { return }
    let content = notification.request.content
    about = About(id: notification.request.identifier, content: content)
    if let file = content.attachments.first?.url {
      let open = file.startAccessingSecurityScopedResource()
      shown.photo = (try? Data(contentsOf: file)).flatMap(UIImage.init(data:))
      if open { file.stopAccessingSecurityScopedResource() }
    }
    offerMain()
    fitSoon()
    Task { await look() }
  }

  /// En qué está la persona. El audio de una entrevista recién terminada puede tardar unos segundos.
  private func look() async {
    guard let about, let person = about.person else { return }
    for turn in 0..<6 {
      if turn > 0 { try? await Task.sleep(nanoseconds: 3_000_000_000) }
      // Sin conexión o sin sesión, el aviso se ve igual: el motivo se dice al tocar un botón.
      guard work == nil, let fresh = try? await Server.notice(person, call: about.call) else { return }
      let first = notice == nil
      notice = fresh
      guard work == nil else { return }
      shown.audio = fresh.audio
      if first, !asking { offerMain() }
      if first, !asking { say(fresh.status) }
      fitSoon()
      if about.call == nil || fresh.audio != nil { return }
    }
  }

  private func say(_ text: String, _ tone: Tone = .good) {
    shown.text = text
    shown.tone = tone
    fitSoon()
  }

  // MARK: - Botones

  private var asking = false

  private func offer(_ actions: [UNNotificationAction]) { extensionContext?.notificationActions = actions }

  private func offerMain() {
    asking = false
    guard let about else { return }
    var list: [UNNotificationAction] = []
    if about.canAnswer { list.append(.make("responder", "Responder", "arrowshape.turn.up.left", opensApp: true)) }
    if about.person != nil, about.canCall {
      if notice?.can_call ?? true { list.append(.make("llamar", "Que llame HRBOT", "phone")) }
      if notice?.can_schedule ?? true { list.append(.make("programar", "Programar la llamada", "calendar.badge.clock")) }
    }
    if about.hasCv { list.append(.make("cv", "Ver el CV", "doc.text", opensApp: true)) }
    offer(list)
  }

  private func offerSure() {
    asking = true
    offer([.make("llamar-igual", "Sí, que llame ahora", "phone"), .make("programar", "Programar la llamada", "calendar.badge.clock"), .make("volver", "Volver", "chevron.backward")])
  }

  /// Se tocó Programar antes de que HRBOT contestara.
  private func findSlots(_ person: String, _ call: String?) {
    guard work == nil else { return }
    offer([])
    say("Buscando horarios…", .busy)
    work = Task {
      do {
        notice = try await Server.notice(person, call: call)
        shown.audio = notice?.audio
        offerSlots()
      } catch {
        say((error as? Refusal)?.text ?? "No se pudo completar. Probá de nuevo.", .bad)
        offerMain()
      }
      work = nil
    }
  }

  private func offerSlots() {
    asking = true
    let slots = notice?.slots ?? []
    say(slots.isEmpty ? "Elegí la hora en la app." : "¿Cuándo llama HRBOT?", .ask)
    offer(slots.enumerated().map { .make("hora:\($0.offset)", $0.element.label, "clock") } + [
      .make("otra-hora", "Elegir otra hora", "calendar", opensApp: true),
      .make("volver", "Volver", "chevron.backward"),
    ])
  }

  func didReceive(_ response: UNNotificationResponse, completionHandler completion: @escaping (UNNotificationContentExtensionResponseOption) -> Void) {
    // El botón vale para la persona de ESE aviso, y solo si es la que se está viendo.
    guard let about, about.id == response.notification.request.identifier, let person = about.person else { return completion(.dismissAndForwardAction) }
    let action = response.actionIdentifier
    switch action {
    case "llamar":
      completion(.doNotDismiss)
      run("Llamando…") { try await Server.call(person) }
    case "llamar-igual":
      completion(.doNotDismiss)
      run("Llamando…") { try await Server.call(person, sure: true) }
    case "programar":
      completion(.doNotDismiss)
      if notice == nil { findSlots(person, about.call) } else { offerSlots() }
    case "volver":
      completion(.doNotDismiss)
      say(notice?.status ?? "")
      offerMain()
    case _ where action.hasPrefix("hora:"):
      completion(.doNotDismiss)
      guard let slots = notice?.slots, let index = Int(action.dropFirst(5)), slots.indices.contains(index) else { return offerSlots() }
      run("Programando…") { try await Server.schedule(person, at: slots[index].at) }
    default:
      completion(.dismissAndForwardAction)
    }
  }

  /// Una cosa por vez, y sin botones mientras tanto: dos toques no pueden llamar dos veces.
  private func run(_ doing: String, _ job: @escaping () async throws -> String) {
    guard work == nil else { return }
    offer([])
    say(doing, .busy)
    work = Task {
      do {
        say(try await job())
        try? await Task.sleep(nanoseconds: 2_800_000_000)
        extensionContext?.dismissNotificationContentExtension()
      } catch {
        let refusal = error as? Refusal ?? Refusal(text: "No se pudo completar. Probá de nuevo.")
        say(refusal.text, refusal.asks ? .ask : .bad)
        refusal.asks ? offerSure() : offerMain()
      }
      work = nil
    }
  }
}

/// Lo que dice el aviso. Solo estos datos, y revisados: nunca se usa una dirección que venga adentro.
struct About {
  let id: String
  let person: String?
  let call: String?
  let canCall: Bool
  let canAnswer: Bool
  let hasCv: Bool

  init(id: String, content: UNNotificationContent) {
    let data = content.userInfo["body"] as? [String: Any]
    func clean(_ key: String) -> String? {
      guard let text = data?[key] as? String, text.range(of: "^[A-Za-z0-9_-]{1,80}$", options: .regularExpression) != nil else { return nil }
      return text
    }
    self.id = id
    person = clean("person_id")
    call = clean("call_id")
    let group = content.categoryIdentifier
    canAnswer = group == "mensaje"
    canCall = canAnswer || group.contains("llamar")
    hasCv = group.hasPrefix("cv")
  }
}

extension UNNotificationAction {
  /// Con el teléfono bloqueado, iPhone pide desbloquearlo antes.
  static func make(_ id: String, _ title: String, _ icon: String, opensApp: Bool = false) -> UNNotificationAction {
    UNNotificationAction(identifier: id, title: title, options: opensApp ? [.foreground] : [.authenticationRequired], icon: UNNotificationActionIcon(systemImageName: icon))
  }
}
