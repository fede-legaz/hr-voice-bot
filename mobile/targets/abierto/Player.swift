import AVFoundation
import SwiftUI

/// La entrevista. Se baja recién al tocar, y se borra del teléfono al cerrar el aviso.
@MainActor
final class Player: NSObject, ObservableObject, AVAudioPlayerDelegate {
  enum State { case idle, loading, ready }
  static let speeds: [Float] = [1, 1.5, 2]

  @Published private(set) var state = State.idle
  @Published private(set) var playing = false
  @Published private(set) var problem = ""
  @Published private(set) var length: Double = 0
  @Published var position: Double = 0
  @Published var speed: Float = 1 { didSet { audio?.rate = speed } }

  private var audio: AVAudioPlayer?
  private var file: URL?
  private var clock: Timer?
  private var loading: Task<Void, Never>?

  func toggle(_ call: String) {
    switch state {
    case .loading: return
    case .ready: playing ? pause() : play()
    case .idle:
      state = .loading
      problem = ""
      loading = Task {
        do {
          try open(try await Server.audio(call))
          state = .ready
          play()
        } catch is CancellationError {
        } catch {
          state = .idle
          problem = (error as? Refusal)?.text ?? "No se pudo abrir el audio."
        }
      }
    }
  }

  private func open(_ data: Data) throws {
    try Task.checkCancellation()
    // Sin la terminación correcta, iPhone puede no reconocer el audio.
    let kind = data.starts(with: Data("RIFF".utf8)) ? "wav" : "mp3"
    let target = FileManager.default.temporaryDirectory.appendingPathComponent("\(UUID().uuidString).\(kind)")
    try data.write(to: target, options: .completeFileProtection)
    file = target
    let player = try AVAudioPlayer(contentsOf: target)
    player.enableRate = true
    player.delegate = self
    guard player.prepareToPlay() else { throw Refusal(text: "No se pudo abrir el audio.") }
    audio = player
    length = player.duration
  }

  private func play() {
    guard let audio else { return }
    // Que se escuche aunque el iPhone esté en silencio.
    try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
    try? AVAudioSession.sharedInstance().setActive(true)
    if position >= length - 0.3 { seek(0) }
    playing = audio.play()
    audio.rate = speed
    clock?.invalidate()
    clock = Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { [weak self] _ in
      MainActor.assumeIsolated { self?.tick() }
    }
  }

  private func pause() {
    audio?.pause()
    playing = false
    clock?.invalidate()
  }

  /// Mientras se arrastra la barra manda el dedo.
  var dragging = false { didSet { if oldValue, !dragging { seek(position) } } }
  private func tick() {
    guard let audio, playing, !dragging else { return }
    position = audio.currentTime
  }

  func seek(_ to: Double) {
    let place = max(0, min(length, to))
    audio?.currentTime = place
    position = place
  }

  func close() {
    loading?.cancel()
    pause()
    audio = nil
    state = .idle
    if let file { try? FileManager.default.removeItem(at: file) }
    file = nil
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }

  nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully: Bool) {
    Task { @MainActor in
      pause()
      position = length
    }
  }
}

struct PlayerView: View {
  @ObservedObject var player: Player
  let audio: Notice.Audio

  private var total: Double { player.length > 0 ? player.length : audio.seconds ?? 0 }
  private var ready: Bool { player.state == .ready }

  var body: some View {
    VStack(spacing: 10) {
      HStack(spacing: 14) {
        Button { player.toggle(audio.id) } label: {
          ZStack {
            Circle().fill(Tint.main)
            if player.state == .loading { ProgressView().tint(.white) } else {
              Image(systemName: player.playing ? "pause.fill" : "play.fill").font(.system(size: 22, weight: .bold)).foregroundColor(.white).offset(x: player.playing ? 0 : 2)
            }
          }.frame(width: 54, height: 54)
        }
        .accessibilityLabel(player.playing ? "Pausar la entrevista" : "Escuchar la entrevista")
        VStack(spacing: 0) {
          Slider(value: $player.position, in: 0...max(total, 1)) { player.dragging = $0 }.tint(Tint.main).disabled(!ready)
            .accessibilityLabel("Por dónde va")
          HStack {
            Text(ready ? Self.time(player.position) : player.state == .loading ? "Bajando el audio…" : "Escuchar la entrevista")
            Spacer()
            Text(total > 0 ? Self.time(total) : "")
          }.font(.footnote.weight(.semibold).monospacedDigit()).foregroundColor(.secondary)
        }
      }
      HStack(spacing: 8) {
        jump(-15, "gobackward.15", "Atrás 15 segundos")
        ForEach(Player.speeds, id: \.self) { speed in
          let on = player.speed == speed
          Button { player.speed = speed } label: {
            Text(speed == 1.5 ? "1.5×" : "\(Int(speed))×").font(.subheadline.weight(.bold).monospacedDigit())
              .frame(maxWidth: .infinity, minHeight: 40)
              .foregroundColor(on ? .white : .primary).background(Capsule().fill(on ? Tint.main : Tint.soft))
          }.accessibilityLabel("Velocidad \(speed == 1.5 ? "1.5" : "\(Int(speed))")").accessibilityAddTraits(on ? .isSelected : [])
        }
        jump(15, "goforward.15", "Adelante 15 segundos")
      }
      if !player.problem.isEmpty { Line(text: player.problem, tone: .bad) }
    }
    .buttonStyle(.plain)
    .padding(14)
    .background(RoundedRectangle(cornerRadius: 22, style: .continuous).fill(Tint.sunk))
  }

  private func jump(_ seconds: Double, _ icon: String, _ label: String) -> some View {
    Button { player.seek(player.position + seconds) } label: {
      Image(systemName: icon).font(.system(size: 19, weight: .semibold)).frame(width: 46, height: 40).contentShape(Rectangle())
    }.disabled(!ready).opacity(ready ? 1 : 0.35).accessibilityLabel(label)
  }

  static func time(_ seconds: Double) -> String {
    let whole = Int(seconds.rounded())
    return "\(whole / 60):" + String(format: "%02d", whole % 60)
  }
}
