import SwiftUI

public struct OscilloscopeView: View {
    let state: SynthState

    public init(state: SynthState) {
        self.state = state
    }

    public var body: some View {
        TimelineView(.animation) { _ in
            Canvas { context, size in
                var center = Path()
                center.move(to: CGPoint(x: 0, y: size.height / 2))
                center.addLine(to: CGPoint(x: size.width, y: size.height / 2))
                context.stroke(center, with: .color(Color.white.opacity(0.05)), lineWidth: 1)

                let points = 128
                let ringSize = state.scopeSize
                let start = (state.scopeWrite - ringSize + ringSize * 2) % ringSize
                var path = Path()
                for i in 0..<points {
                    let ringIndex = (start + i * ringSize / points) % ringSize
                    let v = CGFloat(state.scope[ringIndex])
                    let x = CGFloat(i) / CGFloat(points - 1) * size.width
                    let y = size.height / 2 - v * size.height * 0.45
                    if i == 0 {
                        path.move(to: CGPoint(x: x, y: y))
                    } else {
                        path.addLine(to: CGPoint(x: x, y: y))
                    }
                }
                context.drawLayer { layer in
                    layer.addFilter(.shadow(color: Theme.accent.opacity(0.8), radius: 4))
                    layer.stroke(path, with: .color(Theme.accent), lineWidth: 1.2)
                }
            }
        }
        .background(Theme.void.opacity(0.7))
        .overlay(
            RoundedRectangle(cornerRadius: 3)
                .stroke(Theme.panelLine, lineWidth: 1)
        )
        .clipShape(RoundedRectangle(cornerRadius: 3))
    }
}
