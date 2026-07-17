import Foundation

public enum CurveMath {
    public static func clamp01(_ v: Double) -> Double {
        if v < 0 { return 0 }
        if v > 1 { return 1 }
        return v
    }

    public static func clamp01f(_ v: Float) -> Float {
        if v < 0 { return 0 }
        if v > 1 { return 1 }
        return v
    }

    public static func createSamples(_ n: Int, _ fn: (Double) -> Double) -> [Float] {
        var out = [Float](repeating: 0, count: n)
        for i in 0..<n {
            let t = n == 1 ? 0 : Double(i) / Double(n - 1)
            out[i] = Float(clamp01(fn(t)))
        }
        return out
    }

    public static func createCycle(_ n: Int, _ fn: (Double) -> Double) -> [Float] {
        var out = [Float](repeating: 0, count: n)
        for i in 0..<n {
            out[i] = Float(clamp01(fn(Double(i) / Double(n))))
        }
        return out
    }

    public static func sampleAt(_ samples: [Float], _ t: Double) -> Double {
        let n = samples.count
        if n == 0 { return 0 }
        if n == 1 { return Double(samples[0]) }
        let x = clamp01(t) * Double(n - 1)
        let i0 = Int(x)
        let i1 = min(i0 + 1, n - 1)
        let frac = x - Double(i0)
        return Double(samples[i0]) * (1 - frac) + Double(samples[i1]) * frac
    }

    public static func morph(_ a: [Float], _ b: [Float], _ t: Double) -> [Float] {
        let n = max(a.count, b.count)
        var out = [Float](repeating: 0, count: n)
        for i in 0..<n {
            let x = n == 1 ? 0 : Double(i) / Double(n - 1)
            let av = sampleAt(a, x)
            let bv = sampleAt(b, x)
            out[i] = Float(av * (1 - t) + bv * t)
        }
        return out
    }

    public static func paintLine(
        _ samples: [Float],
        _ x0: Double,
        _ y0: Double,
        _ x1: Double,
        _ y1: Double
    ) -> [Float] {
        let n = samples.count
        var out = samples
        let cx0 = clamp01(x0)
        let cx1 = clamp01(x1)
        let a = min(cx0, cx1)
        let b = max(cx0, cx1)
        let ya = cx0 <= cx1 ? y0 : y1
        let yb = cx0 <= cx1 ? y1 : y0
        let ia = Int((a * Double(n - 1)).rounded())
        let ib = Int((b * Double(n - 1)).rounded())
        if ia == ib {
            out[ia] = Float(clamp01(y1))
            return out
        }
        for i in ia...ib {
            let frac = Double(i - ia) / Double(ib - ia)
            out[i] = Float(clamp01(ya * (1 - frac) + yb * frac))
        }
        return out
    }
}

public enum WaveTemplate: String, CaseIterable, Sendable {
    case sine = "sin"
    case saw
    case square = "sqr"
    case triangle = "tri"
    case tr808 = "808"

    public func render(_ n: Int) -> [Float] {
        switch self {
        case .sine:
            return CurveMath.createCycle(n) { 0.5 + 0.5 * sin($0 * 2 * .pi) }
        case .saw:
            return CurveMath.createCycle(n) { 1 - $0 }
        case .square:
            return CurveMath.createCycle(n) { $0 < 0.5 ? 1 : 0 }
        case .triangle:
            return CurveMath.createCycle(n) { $0 < 0.5 ? $0 * 2 : 2 - $0 * 2 }
        case .tr808:
            let k = 2.4
            return CurveMath.createCycle(n) { 0.5 + 0.5 * tanh(k * sin($0 * 2 * .pi)) / tanh(k) }
        }
    }
}

public enum StageTemplate {
    public static func rise(_ n: Int) -> [Float] {
        CurveMath.createSamples(n) { $0 }
    }

    public static func fall(_ n: Int) -> [Float] {
        CurveMath.createSamples(n) { 1 - $0 }
    }

    public static func expFall(_ n: Int) -> [Float] {
        CurveMath.createSamples(n) { pow(1 - $0, 2.2) }
    }

    public static func expRise(_ n: Int) -> [Float] {
        CurveMath.createSamples(n) { 1 - pow(1 - $0, 2.2) }
    }
}
