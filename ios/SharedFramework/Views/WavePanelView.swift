import SwiftUI

public struct WavePanelView: View {
    @ObservedObject var vm: SynthViewModel

    @State private var lastPoint: CGPoint?

    public init(vm: SynthViewModel) {
        self.vm = vm
    }

    private var isExpanded: Bool { vm.expandedPanel == .wave }
    private var canMorphView: Bool { vm.oscWaves.count > 1 }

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
        HStack(spacing: 5) {
            PanelChip(label: "wave", active: true) {}
            PanelChip(label: "filter", active: false) { vm.leftView = .filter }
            PanelChip(label: "morph", active: vm.morphView) {
                if canMorphView { vm.morphView.toggle() }
            }
            .opacity(canMorphView ? 1 : 0.3)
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
        .padding(.horizontal, 8)
        .padding(.vertical, 6)
    }

    private var tools: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 5) {
                PanelChip(label: "draw", active: vm.tool == .draw) { vm.tool = .draw }
                PanelChip(label: "erase", active: vm.tool == .erase) { vm.tool = .erase }
                PanelChip(label: "clear", active: false) { vm.clearWave() }

                Rectangle().fill(Theme.panelLine).frame(width: 1, height: 14)

                ForEach(WaveTemplate.allCases, id: \.self) { template in
                    PanelChip(label: template.rawValue, active: false) {
                        vm.applyWaveTemplate(template)
                    }
                }
                PanelChip(label: "noise", active: vm.selectedWave.type == .noise) {
                    vm.setWaveNoise()
                }

                Rectangle().fill(Theme.panelLine).frame(width: 1, height: 14)

                Text("vol")
                    .font(.system(size: 10, design: .monospaced))
                    .foregroundColor(Theme.muted)
                Slider(
                    value: Binding(
                        get: { vm.selectedWave.gain },
                        set: { vm.setWaveGain($0) }
                    ),
                    in: 0...1
                )
                .tint(Theme.accent)
                .frame(width: 70)

                Rectangle().fill(Theme.panelLine).frame(width: 1, height: 14)

                PanelChip(label: "oct−", active: false) { vm.shiftSemitones(-12) }
                IconChip(systemName: "minus") { vm.shiftSemitones(-1) }
                Text(semitoneLabel)
                    .font(.system(size: 11, weight: .semibold, design: .monospaced))
                    .foregroundColor(Theme.text)
                    .frame(minWidth: 42)
                IconChip(systemName: "plus") { vm.shiftSemitones(1) }
                PanelChip(label: "oct+", active: false) { vm.shiftSemitones(12) }
                if vm.patch.waves.count > 1 {
                    IconChip(systemName: "trash") { vm.removeSelectedWave() }
                }
            }
            .padding(.horizontal, 8)
        }
        .frame(height: 32)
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
                            guard !vm.waveLocked, !vm.morphView else { return }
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

    @ViewBuilder
    private var canvasBody: some View {
        if vm.morphView {
            TimelineView(.animation) { _ in
                Canvas { context, size in
                    drawMorphView(context: context, size: size)
                }
            }
        } else {
            Canvas { context, size in
                drawStatic(context: context, size: size)
            }
        }
    }

    private func drawMorphView(context: GraphicsContext, size: CGSize) {
        for wave in vm.oscWaves {
            context.stroke(
                samplesPath(wave.samples, in: size),
                with: .color(Theme.muted.opacity(0.3)),
                style: StrokeStyle(lineWidth: 1.5)
            )
        }
        if let live = vm.morphViewSamples() {
            context.strokeGlow(samplesPath(live, in: size), color: Theme.accent, lineWidth: 2.5, glowRadius: 6)
        }
        let label = Text("morph preview").font(.system(size: 9, design: .monospaced))
        context.draw(context.resolve(label.foregroundColor(Theme.muted)), at: CGPoint(x: size.width / 2, y: 12))
    }

    private func drawStatic(context: GraphicsContext, size: CGSize) {
        let pad = CanvasPad.inset
        var center = Path()
        center.move(to: CGPoint(x: pad, y: size.height / 2))
        center.addLine(to: CGPoint(x: size.width - pad, y: size.height / 2))
        context.stroke(center, with: .color(Color.white.opacity(0.05)), lineWidth: 1)

        if vm.selectedWave.type == .noise {
            var path = Path()
            var seed: UInt32 = 0x9E3779B9
            let innerW = size.width - 2 * pad
            let innerH = size.height - 2 * pad
            var x: CGFloat = 0
            while x <= innerW {
                seed ^= seed << 13
                seed ^= seed >> 17
                seed ^= seed << 5
                let r = CGFloat(seed) / CGFloat(UInt32.max)
                let y = pad + (0.5 + (r - 0.5) * 0.9) * innerH
                if x == 0 { path.move(to: CGPoint(x: pad, y: y)) } else { path.addLine(to: CGPoint(x: pad + x, y: y)) }
                x += 3
            }
            context.strokeGlow(path, color: Theme.accent, lineWidth: 1.2, glowRadius: 4)
            let label = Text("NOISE").font(.system(size: 10, weight: .bold, design: .monospaced))
            context.draw(context.resolve(label.foregroundColor(Theme.muted)), at: CGPoint(x: size.width / 2, y: 14))
            return
        }

        let template = WaveTemplate.sine.render(SynthLimits.waveResolution)
        context.stroke(
            samplesPath(template, in: size),
            with: .color(Theme.template),
            style: StrokeStyle(lineWidth: 1.5)
        )

        for (index, wave) in vm.patch.waves.enumerated() where index != vm.selectedWaveIndex && wave.type == .osc {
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
