import SwiftUI

enum Tint {
  static let main = Color(red: 0, green: 0.52, blue: 0.34)
  static let sunk = Color(uiColor: .tertiarySystemFill)
  static let soft = Color(uiColor: .secondarySystemFill)
}

enum Tone { case good, bad, busy, ask }

/// Lo que se está mostrando. Cada cambio de acá puede cambiar el alto del aviso; el del reproductor, no.
@MainActor
final class Shown: ObservableObject {
  @Published var photo: UIImage?
  @Published var audio: Notice.Audio?
  @Published var text = ""
  @Published var tone = Tone.good
}

struct Line: View {
  let text: String
  let tone: Tone

  var body: some View {
    HStack(spacing: 10) {
      switch tone {
      case .busy: ProgressView()
      case .good: Image(systemName: "phone.badge.checkmark").foregroundColor(Tint.main)
      case .ask: Image(systemName: "clock.badge.questionmark").foregroundColor(Tint.main)
      case .bad: Image(systemName: "exclamationmark.circle.fill").foregroundColor(.red)
      }
      Text(text).font(.subheadline.weight(.semibold)).fixedSize(horizontal: false, vertical: true)
      Spacer(minLength: 0)
    }
    .accessibilityElement(children: .combine)
  }
}

struct OpenNotice: View {
  @ObservedObject var shown: Shown
  let player: Player
  let openPerson: () -> Void

  var body: some View {
    VStack(spacing: 0) {
      if let photo = shown.photo {
        Button(action: openPerson) {
          // Con audio, más baja: que el reproductor y el resumen entren sin deslizar.
          Color.clear.frame(height: shown.audio == nil ? 300 : 230)
            .overlay(Image(uiImage: photo).resizable().scaledToFill())
            .clipped()
        }.buttonStyle(.plain).accessibilityLabel("Abrir la ficha")
      }
      if shown.audio != nil || !shown.text.isEmpty {
        VStack(spacing: 12) {
          if !shown.text.isEmpty { Line(text: shown.text, tone: shown.tone).padding(.horizontal, 4) }
          if let audio = shown.audio { PlayerView(player: player, audio: audio) }
        }.padding(12)
      }
    }
  }
}
