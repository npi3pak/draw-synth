import SwiftUI

public enum CanvasPad {
    public static let inset: CGFloat = 16
}

public func normalizedPoint(_ location: CGPoint, in size: CGSize) -> CGPoint {
    let pad = CanvasPad.inset
    let innerW = max(size.width - 2 * pad, 1)
    let innerH = max(size.height - 2 * pad, 1)
    let x = (location.x - pad) / innerW
    let y = (location.y - pad) / innerH
    return CGPoint(x: min(max(x, 0), 1), y: min(max(y, 0), 1))
}

public func samplesPath(_ samples: [Float], in size: CGSize) -> Path {
    let pad = CanvasPad.inset
    let innerW = size.width - 2 * pad
    let innerH = size.height - 2 * pad
    var path = Path()
    guard samples.count > 1, innerW > 1, innerH > 1 else { return path }
    let steps = max(Int(innerW), 2)
    for i in 0...steps {
        let t = Double(i) / Double(steps)
        let v = CurveMath.sampleAt(samples, t)
        let x = pad + CGFloat(t) * innerW
        let y = pad + CGFloat(1 - v) * innerH
        if i == 0 {
            path.move(to: CGPoint(x: x, y: y))
        } else {
            path.addLine(to: CGPoint(x: x, y: y))
        }
    }
    return path
}

public extension GraphicsContext {
    func strokeGlow(_ path: Path, color: Color, lineWidth: CGFloat, glowRadius: CGFloat) {
        drawLayer { layer in
            layer.addFilter(.shadow(color: color.opacity(0.9), radius: glowRadius))
            layer.stroke(path, with: .color(color), style: StrokeStyle(lineWidth: lineWidth, lineCap: .round, lineJoin: .round))
        }
    }
}

struct PanelChip: View {
    let label: String
    let active: Bool
    var activeColor: Color = Theme.accent
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(label)
                .font(.system(size: 11, weight: .medium, design: .monospaced))
                .foregroundColor(active ? activeColor : Theme.muted)
                .padding(.horizontal, 8)
                .padding(.vertical, 4)
                .background(
                    RoundedRectangle(cornerRadius: 4)
                        .stroke(active ? activeColor : Theme.panelLine, lineWidth: 1)
                )
        }
        .buttonStyle(.plain)
    }
}

struct IconChip: View {
    let systemName: String
    var active = false
    var activeColor: Color = Theme.accent
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: systemName)
                .font(.system(size: 12, weight: .medium))
                .foregroundColor(active ? activeColor : Theme.muted)
                .frame(width: 28, height: 24)
                .background(
                    RoundedRectangle(cornerRadius: 4)
                        .stroke(active ? activeColor : Theme.panelLine, lineWidth: 1)
                )
        }
        .buttonStyle(.plain)
    }
}

struct DragValue: View {
    let label: String
    let value: Double
    let format: String
    let range: ClosedRange<Double>
    let step: Double
    let onChange: (Double) -> Void

    @State private var dragStart: Double?

    var body: some View {
        HStack(spacing: 4) {
            Text(label)
                .font(.system(size: 10, design: .monospaced))
                .foregroundColor(Theme.muted)
            Text(String(format: format, value))
                .font(.system(size: 11, weight: .semibold, design: .monospaced))
                .foregroundColor(Theme.accent)
                .frame(minWidth: 52)
                .padding(.vertical, 4)
                .padding(.horizontal, 6)
                .background(
                    RoundedRectangle(cornerRadius: 4)
                        .stroke(Theme.panelLine, lineWidth: 1)
                )
                .gesture(
                    DragGesture(minimumDistance: 1)
                        .onChanged { g in
                            let start = dragStart ?? value
                            if dragStart == nil { dragStart = value }
                            let delta = Double(g.translation.width) * step
                            onChange(min(max(start + delta, range.lowerBound), range.upperBound))
                        }
                        .onEnded { _ in dragStart = nil }
                )
        }
    }
}
