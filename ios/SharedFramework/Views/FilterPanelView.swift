import SwiftUI

public struct FilterPanelView: View {
    @ObservedObject var vm: SynthViewModel

    @State private var lastPoint: CGPoint?

    public init(vm: SynthViewModel) {
        self.vm = vm
    }

    private var isExpanded: Bool { vm.expandedPanel == .wave }
    private var filter: FilterPatch { vm.selectedFilter }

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
            PanelChip(label: "wave", active: false) { vm.leftView = .wave }
            PanelChip(label: "filter", active: true) {}
            ForEach(FilterId.allCases, id: \.self) { id in
                PanelChip(label: id == .f1 ? "1" : "2", active: vm.selectedFilterId == id) {
                    vm.selectedFilterId = id
                    vm.selectedShapeIndex = 0
                    Haptic.select()
                }
            }
            PanelChip(label: filter.enabled ? "on" : "off", active: filter.enabled, activeColor: Theme.hot) {
                vm.updateFilter { $0.enabled.toggle() }
                Haptic.tap()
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
                ForEach(Array(filter.shapes.enumerated()), id: \.offset) { index, _ in
                    PanelChip(label: "\(index + 1)", active: index == min(vm.selectedShapeIndex, filter.shapes.count - 1)) {
                        vm.selectedShapeIndex = index
                        Haptic.select()
                    }
                }
                if filter.shapes.count < SynthLimits.maxFilterShapes {
                    IconChip(systemName: "plus") { vm.addFilterShape() }
                }
                if filter.shapes.count > 1 {
                    IconChip(systemName: "xmark") { vm.removeFilterShape() }
                }

                Rectangle().fill(Theme.panelLine).frame(width: 1, height: 14)

                Text("freq")
                    .font(.system(size: 10, design: .monospaced))
                    .foregroundColor(Theme.muted)
                Slider(
                    value: Binding(
                        get: { filter.cutoff },
                        set: { value in vm.updateFilter { $0.cutoff = value } }
                    ),
                    in: 0...1
                )
                .tint(Theme.accent)
                .frame(width: 90)

                Rectangle().fill(Theme.panelLine).frame(width: 1, height: 14)

                Menu {
                    ForEach(FilterMath.ShapePreset.allCases, id: \.self) { preset in
                        Button(preset.rawValue) { vm.applyFilterShapePreset(preset) }
                    }
                } label: {
                    Text("shape ▾")
                        .font(.system(size: 11, design: .monospaced))
                        .foregroundColor(Theme.muted)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(
                            RoundedRectangle(cornerRadius: 4)
                                .stroke(Theme.panelLine, lineWidth: 1)
                        )
                }

                Text("mod → Flt mrph · Flt\(vm.selectedFilterId == .f1 ? "1" : "2")")
                    .font(.system(size: 9, design: .monospaced))
                    .foregroundColor(Theme.muted.opacity(0.7))
            }
            .padding(.horizontal, 8)
        }
        .frame(height: 32)
    }

    private var canvas: some View {
        GeometryReader { geo in
            TimelineView(.animation) { _ in
                Canvas { context, size in
                    drawFilter(context: context, size: size)
                }
            }
            .contentShape(Rectangle())
            .gesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { g in
                        guard !vm.waveLocked else { return }
                        let point = normalizedPoint(g.location, in: geo.size)
                        let from = lastPoint ?? point
                        vm.paintFilterShape(from: from, to: point)
                        lastPoint = point
                    }
                    .onEnded { _ in lastPoint = nil }
            )
        }
        .background(Theme.void.opacity(0.6))
        .opacity(filter.enabled ? 1 : 0.55)
    }

    private func drawFilter(context: GraphicsContext, size: CGSize) {
        let pad = CanvasPad.inset
        let innerW = size.width - 2 * pad
        let innerH = size.height - 2 * pad
        guard innerW > 1, innerH > 1 else { return }

        for t in [0.25, 0.5, 0.75] {
            var line = Path()
            line.move(to: CGPoint(x: pad + CGFloat(t) * innerW, y: pad))
            line.addLine(to: CGPoint(x: pad + CGFloat(t) * innerW, y: pad + innerH))
            context.stroke(line, with: .color(Color.white.opacity(0.04)), lineWidth: 1)
        }

        let selected = min(vm.selectedShapeIndex, filter.shapes.count - 1)
        for (index, shape) in filter.shapes.enumerated() where index != selected {
            context.stroke(
                samplesPath(shape, in: size),
                with: .color(Theme.muted.opacity(0.3)),
                style: StrokeStyle(lineWidth: 1.5)
            )
        }

        context.strokeGlow(
            samplesPath(filter.shapes[selected], in: size),
            color: Theme.accent,
            lineWidth: 2.5,
            glowRadius: 6
        )

        if filter.enabled {
            let state = vm.audio.state
            let cutoff = Double(vm.selectedFilterId == .f1 ? state.uiCutoff1 : state.uiCutoff2)
            let morphValue = Double(state.uiFilterMorph)
            let curve = FilterMath.curveAt(filter.shapes, morphValue * Double(filter.shapes.count - 1))
            var live = Path()
            let steps = max(Int(innerW), 2)
            for i in 0...steps {
                let t = Double(i) / Double(steps)
                let v = FilterMath.shiftedValue(curve, t, cutoff: cutoff)
                let point = CGPoint(x: pad + CGFloat(t) * innerW, y: pad + CGFloat(1 - v) * innerH)
                if i == 0 { live.move(to: point) } else { live.addLine(to: point) }
            }
            context.strokeGlow(live, color: Theme.hot, lineWidth: 1.5, glowRadius: 4)
        }

        if vm.waveLocked {
            let text = Text(Image(systemName: "lock.fill")).font(.system(size: 11))
            context.draw(
                context.resolve(text.foregroundColor(Theme.hot.opacity(0.7))),
                at: CGPoint(x: size.width - 18, y: 16)
            )
        }
    }
}
