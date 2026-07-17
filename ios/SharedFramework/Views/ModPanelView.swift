import SwiftUI

public struct ModPanelView: View {
    @ObservedObject var vm: SynthViewModel

    @State private var lastPoint: CGPoint?

    public init(vm: SynthViewModel) {
        self.vm = vm
    }

    private var isExpanded: Bool { vm.expandedPanel == .mod }
    private var lane: ModLane { vm.selectedLane }

    private static let sustainFraction: CGFloat = 0.22

    public var body: some View {
        VStack(spacing: 0) {
            header
            Rectangle().fill(Theme.panelLine).frame(height: 1)
            controls
            Rectangle().fill(Theme.panelLine).frame(height: 1)
            canvas
        }
        .background(Theme.panel.opacity(0.4))
    }

    // MARK: — Header

    private var header: some View {
        HStack(spacing: 5) {
            Text("MOD")
                .font(.system(size: 10, weight: .semibold, design: .monospaced))
                .tracking(2)
                .foregroundColor(Theme.muted)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 4) {
                    ForEach(ModTarget.allCases, id: \.self) { target in
                        PanelChip(label: target.label, active: vm.selectedTarget == target) {
                            vm.selectedTarget = target
                            Haptic.select()
                        }
                    }
                }
            }
            if vm.selectedTarget != .amp {
                PanelChip(label: lane.active ? "on" : "off", active: lane.active, activeColor: Theme.hot) {
                    vm.updateLane { $0.active.toggle() }
                    Haptic.tap()
                }
            }
            PanelChip(label: "ENV", active: lane.mode == .env) {
                vm.updateLane { $0.mode = .env }
            }
            PanelChip(label: "LFO", active: lane.mode == .lfo) {
                vm.updateLane { $0.mode = .lfo }
            }
            IconChip(
                systemName: vm.modLocked ? "lock.fill" : "lock.open",
                active: vm.modLocked,
                activeColor: Theme.hot
            ) {
                vm.modLocked.toggle()
                Haptic.tap()
            }
            IconChip(
                systemName: isExpanded ? "arrow.down.right.and.arrow.up.left" : "arrow.up.left.and.arrow.down.right",
                active: isExpanded
            ) {
                withAnimation(.easeInOut(duration: 0.15)) {
                    vm.expandedPanel = isExpanded ? nil : .mod
                }
                Haptic.tap()
            }
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 6)
    }

    // MARK: — Controls row

    @ViewBuilder
    private var controls: some View {
        if lane.mode == .env {
            envControls
        } else {
            lfoControls
        }
    }

    private var envControls: some View {
        HStack(spacing: 6) {
            ForEach(EnvelopeStage.allCases, id: \.self) { stage in
                PanelChip(
                    label: String(stage.rawValue.prefix(1)).uppercased(),
                    active: vm.selectedStage == stage
                ) {
                    vm.selectedStage = stage
                    Haptic.select()
                }
            }
            if vm.selectedStage != .sustain {
                DragValue(
                    label: "\(vm.selectedStage.rawValue) ms",
                    value: stageMs,
                    format: "%.0f",
                    range: SynthLimits.minStageMs...SynthLimits.maxStageMs,
                    step: 4
                ) { vm.setStageMs($0) }
            }
            if vm.selectedStage == .sustain {
                Text(String(format: "level %.2f — drag", lane.env.sustainLevel))
                    .font(.system(size: 10, design: .monospaced))
                    .foregroundColor(Theme.muted)
            }
            Spacer(minLength: 0)
            Menu {
                ForEach(EnvPreset.allCases, id: \.self) { preset in
                    Button(preset.rawValue) { vm.applyEnvPreset(preset) }
                }
            } label: {
                presetMenuLabel("preset ▾")
            }
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 5)
    }

    private func presetMenuLabel(_ title: String) -> some View {
        Text(title)
            .font(.system(size: 11, design: .monospaced))
            .foregroundColor(Theme.muted)
            .padding(.horizontal, 8)
            .padding(.vertical, 4)
            .background(
                RoundedRectangle(cornerRadius: 4)
                    .stroke(Theme.panelLine, lineWidth: 1)
            )
    }

    private var stageMs: Double {
        switch vm.selectedStage {
        case .attack: return lane.env.attack.ms
        case .decay: return lane.env.decay.ms
        case .release: return lane.env.release.ms
        case .sustain: return 0
        }
    }

    private var lfoControls: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            lfoControlsRow.padding(.horizontal, 10)
        }
        .frame(height: 32)
    }

    private var lfoControlsRow: some View {
        HStack(spacing: 4) {
            ForEach(LfoSync.allCases, id: \.self) { sync in
                PanelChip(label: sync.rawValue, active: lane.lfo.sync == sync) {
                    vm.updateLane { $0.lfo.sync = sync }
                    Haptic.select()
                }
            }
            Slider(
                value: Binding(
                    get: { lane.lfo.depth },
                    set: { value in vm.updateLane { $0.lfo.depth = value } }
                ),
                in: 0...1
            )
            .tint(Theme.accent)
            .frame(maxWidth: 90)
            Text(String(format: "%.2f Hz", Modulation.lfoRateHz(bpm: vm.patch.bpm, sync: lane.lfo.sync)))
                .font(.system(size: 10, design: .monospaced))
                .foregroundColor(Theme.muted)
            Menu {
                ForEach(LfoShapePreset.allCases, id: \.self) { preset in
                    Button(preset.rawValue) { vm.applyLfoShapePreset(preset) }
                }
            } label: {
                presetMenuLabel("shape ▾")
            }
        }
        .padding(.vertical, 5)
    }

    // MARK: — Canvas

    private var canvas: some View {
        GeometryReader { geo in
            TimelineView(.animation) { _ in
                Canvas { context, size in
                    if lane.mode == .env {
                        drawEnvelope(context: context, size: size)
                    } else {
                        drawLfo(context: context, size: size)
                    }
                    if vm.modLocked {
                        let text = Text(Image(systemName: "lock.fill")).font(.system(size: 11))
                        context.draw(
                            context.resolve(text.foregroundColor(Theme.hot.opacity(0.7))),
                            at: CGPoint(x: size.width - 18, y: 16)
                        )
                    }
                }
            }
            .contentShape(Rectangle())
            .gesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { g in
                        guard !vm.modLocked else { return }
                        handleDrag(g.location, size: geo.size)
                    }
                    .onEnded { _ in lastPoint = nil }
            )
        }
        .background(Theme.void.opacity(0.6))
        .opacity(vm.selectedTarget != .amp && !lane.active ? 0.45 : 1)
    }

    private func handleDrag(_ location: CGPoint, size: CGSize) {
        let point = normalizedPoint(location, in: size)
        if lane.mode == .lfo {
            let from = lastPoint ?? point
            vm.paintLfo(from: from, to: point)
            lastPoint = point
            return
        }
        if vm.selectedStage == .sustain {
            vm.paintStage(from: point, to: point)
            return
        }
        let segs = segments(env: lane.env, width: 1)
        let seg = segs[vm.selectedStage.segmentIndex]
        guard seg.width > 0.001 else { return }
        let localX = min(max((point.x - seg.origin) / seg.width, 0), 1)
        let local = CGPoint(x: localX, y: point.y)
        let fromLocal: CGPoint
        if let last = lastPoint {
            let lastLocalX = min(max((last.x - seg.origin) / seg.width, 0), 1)
            fromLocal = CGPoint(x: lastLocalX, y: last.y)
        } else {
            fromLocal = local
        }
        vm.paintStage(from: fromLocal, to: local)
        lastPoint = point
    }

    // MARK: — Envelope geometry

    private struct Segment {
        var origin: CGFloat
        var width: CGFloat
    }

    private func segments(env: SynthEnvelope, width: CGFloat) -> [Segment] {
        let a = CGFloat(env.attack.ms)
        let d = CGFloat(env.decay.ms)
        let r = CGFloat(env.release.ms)
        let timed = max(a + d + r, 1)
        let usable = width * (1 - Self.sustainFraction)
        let aw = a / timed * usable
        let dw = d / timed * usable
        let sw = width * Self.sustainFraction
        let rw = r / timed * usable
        return [
            Segment(origin: 0, width: aw),
            Segment(origin: aw, width: dw),
            Segment(origin: aw + dw, width: sw),
            Segment(origin: aw + dw + sw, width: rw),
        ]
    }

    private func envelopeValue(env: SynthEnvelope, at x: CGFloat, segs: [Segment]) -> Double {
        let s = env.sustainLevel
        if x < segs[1].origin {
            let p = segs[0].width == 0 ? 1 : Double((x - segs[0].origin) / segs[0].width)
            return CurveMath.sampleAt(env.attack.samples, p)
        }
        if x < segs[2].origin {
            let p = segs[1].width == 0 ? 1 : Double((x - segs[1].origin) / segs[1].width)
            return s + (1 - s) * CurveMath.sampleAt(env.decay.samples, p)
        }
        if x < segs[3].origin {
            return s
        }
        let p = segs[3].width == 0 ? 1 : Double((x - segs[3].origin) / segs[3].width)
        return s * CurveMath.sampleAt(env.release.samples, p)
    }

    private func drawEnvelope(context: GraphicsContext, size: CGSize) {
        let pad = CanvasPad.inset
        let innerW = size.width - 2 * pad
        let innerH = size.height - 2 * pad
        guard innerW > 1, innerH > 1 else { return }
        let env = lane.env
        let segs = segments(env: env, width: innerW)

        for seg in segs {
            var line = Path()
            line.move(to: CGPoint(x: pad + seg.origin, y: pad))
            line.addLine(to: CGPoint(x: pad + seg.origin, y: pad + innerH))
            context.stroke(line, with: .color(Color.white.opacity(0.04)), lineWidth: 1)
        }

        var curve = Path()
        let steps = max(Int(innerW), 2)
        for i in 0...steps {
            let x = CGFloat(i) / CGFloat(steps) * innerW
            let v = envelopeValue(env: env, at: x, segs: segs)
            let point = CGPoint(x: pad + x, y: pad + (1 - CGFloat(v)) * innerH)
            if i == 0 {
                curve.move(to: point)
            } else {
                curve.addLine(to: point)
            }
        }

        let selectedSeg = segs[vm.selectedStage.segmentIndex]
        let highlight = CGRect(
            x: pad + selectedSeg.origin,
            y: pad,
            width: selectedSeg.width,
            height: innerH
        )
        context.fill(Path(highlight), with: .color(Theme.accent.opacity(0.08)))

        if vm.selectedTarget == .amp {
            drawAmpPlayhead(context: context, segs: segs, pad: pad, innerW: innerW, innerH: innerH)
        }

        context.strokeGlow(curve, color: Theme.accent, lineWidth: 2.5, glowRadius: 6)
    }

    private func drawAmpPlayhead(context: GraphicsContext, segs: [Segment], pad: CGFloat, innerW: CGFloat, innerH: CGFloat) {
        let state = vm.audio.state
        let phase = SynthDSP.uiPhase(fromRaw: state.uiAmpPhaseRaw)
        guard case .stage(let stage) = phase else { return }
        let seg = segs[stage.segmentIndex]
        let progress = CGFloat(state.uiAmpProgress)
        let x = stage == .sustain ? seg.origin + seg.width / 2 : seg.origin + progress * seg.width
        let y = (1 - CGFloat(state.uiAmpValue)) * innerH

        let fill = CGRect(x: pad + seg.origin, y: pad, width: seg.width, height: innerH)
        context.fill(Path(fill), with: .color(Theme.hot.opacity(0.12)))

        var line = Path()
        line.move(to: CGPoint(x: pad + x, y: pad))
        line.addLine(to: CGPoint(x: pad + x, y: pad + innerH))
        context.stroke(line, with: .color(Theme.hot.opacity(0.4)), lineWidth: 1)

        let dot = Path(ellipseIn: CGRect(x: pad + x - 4, y: pad + y - 4, width: 8, height: 8))
        context.drawLayer { layer in
            layer.addFilter(.shadow(color: Theme.hot.opacity(0.9), radius: 8))
            layer.fill(dot, with: .color(Theme.hot))
        }
    }

    private func drawLfo(context: GraphicsContext, size: CGSize) {
        let pad = CanvasPad.inset
        let innerW = size.width - 2 * pad
        let innerH = size.height - 2 * pad
        guard innerW > 1, innerH > 1 else { return }

        var center = Path()
        center.move(to: CGPoint(x: pad, y: pad + innerH / 2))
        center.addLine(to: CGPoint(x: pad + innerW, y: pad + innerH / 2))
        context.stroke(center, with: .color(Color.white.opacity(0.05)), lineWidth: 1)

        context.strokeGlow(
            samplesPath(lane.lfo.shape, in: size),
            color: Theme.accent,
            lineWidth: 2.5,
            glowRadius: 6
        )

        let state = vm.audio.state
        let phase = Modulation.lfoPhase(timeSec: state.uiClock, bpm: vm.patch.bpm, sync: lane.lfo.sync)
        let value = CurveMath.sampleAt(lane.lfo.shape, phase)
        let x = pad + CGFloat(phase) * innerW
        let y = pad + CGFloat(1 - value) * innerH

        var line = Path()
        line.move(to: CGPoint(x: x, y: pad))
        line.addLine(to: CGPoint(x: x, y: pad + innerH))
        context.stroke(line, with: .color(Theme.hot.opacity(0.4)), lineWidth: 1)

        let dot = Path(ellipseIn: CGRect(x: x - 4, y: y - 4, width: 8, height: 8))
        context.drawLayer { layer in
            layer.addFilter(.shadow(color: Theme.hot.opacity(0.9), radius: 8))
            layer.fill(dot, with: .color(Theme.hot))
        }
    }
}

extension EnvelopeStage {
    var segmentIndex: Int {
        switch self {
        case .attack: return 0
        case .decay: return 1
        case .sustain: return 2
        case .release: return 3
        }
    }
}
