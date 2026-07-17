import SwiftUI

public struct TopBarView: View {
    @ObservedObject var vm: SynthViewModel
    let showsRecording: Bool

    public init(vm: SynthViewModel, showsRecording: Bool) {
        self.vm = vm
        self.showsRecording = showsRecording
    }

    public var body: some View {
        HStack(spacing: 10) {
            Text("DRAW")
                .font(.system(size: 12, weight: .bold, design: .monospaced))
                .tracking(3)
                .foregroundColor(Theme.text)
            + Text("SYNTH")
                .font(.system(size: 12, weight: .bold, design: .monospaced))
                .tracking(3)
                .foregroundColor(Theme.accent)

            Menu {
                ForEach(Array(vm.presetSlots.enumerated()), id: \.offset) { index, slot in
                    Button(slot.name) { vm.loadPreset(index) }
                }
            } label: {
                HStack(spacing: 4) {
                    Text(vm.presetSlots[vm.presetIndex].name)
                        .font(.system(size: 10, weight: .semibold, design: .monospaced))
                        .foregroundColor(Theme.text)
                    Image(systemName: "chevron.down")
                        .font(.system(size: 7))
                        .foregroundColor(Theme.muted)
                }
                .padding(.horizontal, 8)
                .padding(.vertical, 5)
                .background(
                    RoundedRectangle(cornerRadius: 4)
                        .stroke(Theme.panelLine, lineWidth: 1)
                )
            }
            Button(action: {
                vm.savePreset()
                Haptic.press()
            }) {
                Text("SAVE")
                    .font(.system(size: 9, weight: .semibold, design: .monospaced))
                    .foregroundColor(Theme.muted)
                    .padding(.horizontal, 7)
                    .padding(.vertical, 5)
                    .background(
                        RoundedRectangle(cornerRadius: 4)
                            .stroke(Theme.panelLine, lineWidth: 1)
                    )
            }
            .buttonStyle(.plain)

            Spacer(minLength: 4)

            OscilloscopeView(state: vm.audio.state)
                .frame(width: 130, height: 26)

            Spacer(minLength: 4)

            Text("OCT [\(vm.octave > 0 ? "+\(vm.octave)" : "\(vm.octave)")]")
                .font(.system(size: 10, design: .monospaced))
                .foregroundColor(Theme.muted)

            DragValue(
                label: "BPM",
                value: vm.patch.bpm,
                format: "%.0f",
                range: SynthLimits.minBpm...SynthLimits.maxBpm,
                step: 0.5
            ) { vm.setBpm($0) }

            if showsRecording {
                recButton
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 5)
    }

    private var recButton: some View {
        Button(action: {
            if vm.isRecording {
                vm.stopRecording()
            } else {
                vm.startRecording()
            }
            Haptic.press()
        }) {
            HStack(spacing: 5) {
                Circle()
                    .fill(Color(hex: 0xE83535))
                    .frame(width: 7, height: 7)
                    .opacity(vm.isRecording ? (Int(vm.recElapsed * 2) % 2 == 0 ? 1 : 0.3) : 1)
                Text(vm.isRecording ? String(format: "%.0fs", vm.recElapsed) : "REC")
                    .font(.system(size: 10, weight: .semibold, design: .monospaced))
                    .foregroundColor(vm.isRecording ? Theme.hot : Theme.muted)
            }
            .padding(.horizontal, 8)
            .padding(.vertical, 5)
            .background(
                RoundedRectangle(cornerRadius: 4)
                    .stroke(vm.isRecording ? Theme.hot : Theme.panelLine, lineWidth: 1)
            )
        }
        .buttonStyle(.plain)
    }
}
