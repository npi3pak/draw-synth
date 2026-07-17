import Foundation

public enum FilterMath {
    public static let bands = 24
    public static let rangeDb: Double = 48
    public static let fMin: Double = 30
    public static let fMax: Double = 18000
    public static let bandQ: Double = 1.4

    public static func bandFreq(_ i: Int) -> Double {
        fMin * pow(fMax / fMin, Double(i) / Double(bands - 1))
    }

    static func smoothstep(_ a: Double, _ b: Double, _ x: Double) -> Double {
        if x <= a { return 0 }
        if x >= b { return 1 }
        let t = (x - a) / (b - a)
        return t * t * (3 - 2 * t)
    }

    public enum ShapePreset: String, CaseIterable {
        case ms20lp = "MS-20 LP"
        case ms20hp = "MS-20 HP"
        case bp = "BP"
        case notch = "notch"

        public func render(_ n: Int) -> [Float] {
            switch self {
            case .ms20lp:
                return CurveMath.createSamples(n) { 1 - smoothstep(0.42, 0.72, $0) }
            case .ms20hp:
                return CurveMath.createSamples(n) { smoothstep(0.28, 0.58, $0) }
            case .bp:
                return CurveMath.createSamples(n) { CurveMath.clamp01(1 - abs($0 - 0.5) / 0.2) }
            case .notch:
                return CurveMath.createSamples(n) { CurveMath.clamp01(abs($0 - 0.5) / 0.18) }
            }
        }
    }

    public static func defaultFilter() -> FilterPatch {
        FilterPatch(
            enabled: false,
            shapes: [ShapePreset.ms20lp.render(SynthLimits.filterResolution)],
            cutoff: 0.55
        )
    }

    public static func curveAt(_ shapes: [[Float]], _ position: Double) -> [Float] {
        if shapes.count <= 1 { return shapes[0] }
        let clamped = max(0, min(position, Double(shapes.count - 1)))
        let i = Int(clamped)
        let j = min(i + 1, shapes.count - 1)
        return CurveMath.morph(shapes[i], shapes[j], clamped - Double(i))
    }

    public static func shiftedValue(_ curve: [Float], _ x: Double, cutoff: Double) -> Double {
        CurveMath.sampleAt(curve, CurveMath.clamp01(x - (cutoff - 0.5) * 1.2))
    }

    public static func responseDb(_ curve: [Float], cutoff: Double, band: Int) -> Double {
        let x = Double(band) / Double(bands - 1)
        return (shiftedValue(curve, x, cutoff: cutoff) - 1) * rangeDb
    }
}
