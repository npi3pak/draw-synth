import SwiftUI

public struct WavePanelView: View {
    @ObservedObject var vm: SynthViewModel

    @State private var lastPoint: CGPoint?

    public init(vm: SynthViewModel) {
        self.vm = vm
    }

    private var isExpanded: Bool { vm.expandedPanel == .wave }

    public var body: some View {
        VStack(spacing: 0) {
            header
            Rectangle().fill(Theme.panelLine).frame(height: 1)
            tools
            Rectangle().fill(Theme.panelLine).frame(height: 1)
            canvas
        }
        .background(Theme.panel.opacity(0.4))
    }

    private var header: some View {
        HStack(spacing: 6) {
            Text("WAVE")
                .font(.system(size: 10, weight: .semibold, design: .monospaced))
                .tracking(2)
                .foregroundColor(Theme.muted)
            ForEach(Array(vm.patch.waves.enumerated()), id: \.element.id) { index, _ in
                PanelChip(label: "\(index + 1)", active: index == vm.selectedWaveIndex) {
                    vm.selectedWaveIndex = index
                    Haptic.select()
                }
            }
            if vm.patch.waves.count < SynthLimits.maxWaves {
                IconChip(systemName: "plus") {
                    vm.addWave()
                    Haptic.tap()
                }
            }
            Spacer(minLength: 0)
            IconChip(
                systemName: vm.waveLocked ? "lock.fill" : "lock.open",
                active: vm.waveLocked,
                activeColor: Theme.hot
            ) {
                vm.waveLocked.toggle()
                Haptic.tap()
            }
            IconChip(
                systemName: isExpanded ? "arrow.down.right.and.arrow.up.left" : "arrow.up.left.and.arrow.down.right",
                active: isExpanded
            ) {
                withAnimation(.easeInOut(duration: 0.15)) {
                    vm.expandedPanel = isExpanded ? nil : .wave
                }
                Haptic.tap()
            }
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 6)
    }

    private var tools: some View {
        HStack(spacing: 6) {
            PanelChip(label: "draw", active: vm.tool == .draw) { vm.tool = .draw }
            PanelChip(label: "erase", active: vm.tool == .erase) { vm.tool = .erase }
            PanelChip(label: "clear", active: false) { vm.clearWave() }
            PanelChip(label: "sine", active: false) { vm.resetWaveToSine() }
            Spacer(minLength: 0)
            IconChip(systemName: "minus") { vm.shiftSemitones(-1) }
            Text(semitoneLabel)
                .font(.system(size: 11, weight: .semibold, design: .monospaced))
                .foregroundColor(Theme.text)
                .frame(minWidth: 44)
            IconChip(systemName: "plus") { vm.shiftSemitones(1) }
            if vm.patch.waves.count > 1 {
                IconChip(systemName: "trash") { vm.removeSelectedWave() }
            }
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 5)
    }

    private var semitoneLabel: String {
        let st = vm.selectedWave.semitones
        return st > 0 ? "+\(st) st" : "\(st) st"
    }

    private var canvas: some View {
        GeometryReader { geo in
            canvasBody
                .contentShape(Rectangle())
                .gesture(
                    DragGesture(minimumDistance: 0)
                        .onChanged { g in
                            guard !vm.waveLocked else { return }
                            let point = normalizedPoint(g.location, in: geo.size)
                            let from = lastPoint ?? point
                            vm.paintWave(from: from, to: point)
                            lastPoint = point
                        }
                        .onEnded { _ in lastPoint = nil }
                )
        }
        .background(Theme.void.opacity(0.6))
    }

    private var canvasBody: some View {
        Canvas { context, size in
            let pad = CanvasPad.inset
            var center = Path()
            center.move(to: CGPoint(x: pad, y: size.height / 2))
            center.addLine(to: CGPoint(x: size.width - pad, y: size.height / 2))
            context.stroke(center, with: .color(Color.white.opacity(0.05)), lineWidth: 1)

            let template = WaveTemplate.sine.render(SynthLimits.waveResolution)
            context.stroke(
                samplesPath(template, in: size),
                with: .color(Theme.template),
                style: StrokeStyle(lineWidth: 1.5)
            )

            for (index, wave) in vm.patch.waves.enumerated() where index != vm.selectedWaveIndex {
                context.stroke(
                    samplesPath(wave.samples, in: size),
                    with: .color(Theme.muted.opacity(0.4)),
                    style: StrokeStyle(lineWidth: 1.5)
                )
            }

            context.strokeGlow(
                samplesPath(vm.selectedWave.samples, in: size),
                color: Theme.accent,
                lineWidth: 2.5,
                glowRadius: 6
            )

            if vm.waveLocked {
                let text = Text(Image(systemName: "lock.fill")).font(.system(size: 11))
                context.draw(
                    context.resolve(text.foregroundColor(Theme.hot.opacity(0.7))),
                    at: CGPoint(x: size.width - 18, y: 16)
                )
            }
        }
    }
}
