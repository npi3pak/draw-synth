import SwiftUI

public struct PianoView: View {
    @ObservedObject var vm: SynthViewModel
    let compact: Bool

    public init(vm: SynthViewModel, compact: Bool) {
        self.vm = vm
        self.compact = compact
    }

    private var baseMidi: Int { Notes.c3Midi + vm.octave * 12 }
    private var midis: [Int] { Array(baseMidi...(baseMidi + 24)) }
    private var whites: [Int] { midis.filter { !Notes.isSharp(midi: $0) } }

    public var body: some View {
        HStack(spacing: 4) {
            octaveButton("−") { vm.shiftOctave(-1) }
            GeometryReader { geo in
                let unit = geo.size.width / CGFloat(whites.count)
                ZStack(alignment: .topLeading) {
                    HStack(spacing: 1) {
                        ForEach(whites, id: \.self) { midi in
                            PianoKey(
                                midi: midi,
                                isBlack: false,
                                compact: compact,
                                active: vm.activeNotes.contains(midi),
                                noteOn: { vm.noteOn($0) },
                                noteOff: { vm.noteOff($0) }
                            )
                        }
                    }
                    ForEach(Array(whites.enumerated()), id: \.element) { index, midi in
                        let sharp = midi + 1
                        if Notes.isSharp(midi: sharp), sharp <= midis.last ?? 0 {
                            PianoKey(
                                midi: sharp,
                                isBlack: true,
                                compact: compact,
                                active: vm.activeNotes.contains(sharp),
                                noteOn: { vm.noteOn($0) },
                                noteOff: { vm.noteOff($0) }
                            )
                            .frame(width: unit * 0.62, height: geo.size.height * 0.6)
                            .offset(x: unit * CGFloat(index + 1) - unit * 0.31)
                        }
                    }
                }
            }
            octaveButton("+") { vm.shiftOctave(1) }
        }
        .padding(.horizontal, 8)
        .padding(.vertical, compact ? 2 : 6)
    }

    private func octaveButton(_ label: String, action: @escaping () -> Void) -> some View {
        Button(action: {
            action()
            Haptic.tap()
        }) {
            Text(label)
                .font(.system(size: 15, weight: .semibold, design: .monospaced))
                .foregroundColor(Theme.muted)
                .frame(width: 30)
                .frame(maxHeight: .infinity)
                .background(
                    RoundedRectangle(cornerRadius: 4)
                        .stroke(Theme.panelLine, lineWidth: 1)
                )
        }
        .buttonStyle(.plain)
    }
}

private struct PianoKey: View {
    let midi: Int
    let isBlack: Bool
    let compact: Bool
    let active: Bool
    let noteOn: (Int) -> Void
    let noteOff: (Int) -> Void

    @State private var pressed = false

    var body: some View {
        ZStack(alignment: .bottom) {
            RoundedRectangle(cornerRadius: 3)
                .fill(fillGradient)
                .overlay(
                    RoundedRectangle(cornerRadius: 3)
                        .stroke(isBlack ? Color.black.opacity(0.6) : Theme.panelLine, lineWidth: 1)
                )
                .shadow(color: active ? Theme.hot.opacity(0.5) : .clear, radius: active ? 8 : 0)
            if !isBlack && !compact {
                Text(Notes.label(midi: midi))
                    .font(.system(size: 8, design: .monospaced))
                    .foregroundColor(Theme.muted.opacity(0.7))
                    .padding(.bottom, 3)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .zIndex(isBlack ? 1 : 0)
        .gesture(
            DragGesture(minimumDistance: 0)
                .onChanged { _ in
                    if !pressed {
                        pressed = true
                        noteOn(midi)
                        Haptic.tap()
                    }
                }
                .onEnded { _ in
                    pressed = false
                    noteOff(midi)
                }
        )
    }

    private var fillGradient: LinearGradient {
        if active {
            return LinearGradient(
                colors: [Theme.hot, Color(hex: 0x8A6321)],
                startPoint: .top,
                endPoint: .bottom
            )
        }
        if isBlack {
            return LinearGradient(
                colors: [Color(hex: 0x060708), Color(hex: 0x13161B)],
                startPoint: .top,
                endPoint: .bottom
            )
        }
        return LinearGradient(
            colors: [Color(hex: 0x171A1F), Color(hex: 0x0D0F12)],
            startPoint: .top,
            endPoint: .bottom
        )
    }
}
