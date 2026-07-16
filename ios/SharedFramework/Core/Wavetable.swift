import Foundation

public enum Wavetable {
    public static let tableSize = SynthLimits.waveResolution
    public static let mipBaseFreq: Double = 27.5
    public static let conservativeNyquist: Double = 22050

    public struct Harmonics {
        public var real: [Float]
        public var imag: [Float]
    }

    public static func computeHarmonics(_ samples: [Float], maxHarmonics: Int = SynthLimits.maxHarmonics) -> Harmonics {
        let n = samples.count
        let harmonics = min(n / 2, maxHarmonics)
        var signal = [Float](repeating: 0, count: n)
        for i in 0..<n {
            signal[i] = samples[i] * 2 - 1
        }
        var cosT = [Float](repeating: 0, count: n)
        var sinT = [Float](repeating: 0, count: n)
        for j in 0..<n {
            let phase = 2 * Double.pi * Double(j) / Double(n)
            cosT[j] = Float(cos(phase))
            sinT[j] = Float(sin(phase))
        }
        var real = [Float](repeating: 0, count: harmonics + 1)
        var imag = [Float](repeating: 0, count: harmonics + 1)
        let norm = Float(2) / Float(n)
        for k in 1...max(harmonics, 1) where k <= harmonics {
            var re: Float = 0
            var im: Float = 0
            for i in 0..<n {
                let idx = (k * i) % n
                re += signal[i] * cosT[idx]
                im += signal[i] * sinT[idx]
            }
            real[k] = norm * re
            imag[k] = norm * im
        }
        return Harmonics(real: real, imag: imag)
    }

    public static func harmonicCap(mipLevel: Int) -> Int {
        let topFreq = mipBaseFreq * pow(2, Double(mipLevel + 1))
        let cap = Int(conservativeNyquist / topFreq)
        return max(1, min(SynthLimits.maxHarmonics, cap))
    }

    public static func mipLevel(forFrequency freq: Double) -> Int {
        if freq <= mipBaseFreq { return 0 }
        let level = Int(log2(freq / mipBaseFreq))
        return max(0, min(SynthLimits.mipLevels - 1, level))
    }

    public static func renderMips(_ samples: [Float]) -> [[Float]] {
        let n = tableSize
        let h = computeHarmonics(samples)
        var cosT = [Float](repeating: 0, count: n)
        var sinT = [Float](repeating: 0, count: n)
        for j in 0..<n {
            let phase = 2 * Double.pi * Double(j) / Double(n)
            cosT[j] = Float(cos(phase))
            sinT[j] = Float(sin(phase))
        }
        var mips: [[Float]] = []
        mips.reserveCapacity(SynthLimits.mipLevels)
        var normFactor: Float = 1
        for level in 0..<SynthLimits.mipLevels {
            let cap = min(harmonicCap(mipLevel: level), h.real.count - 1)
            var table = [Float](repeating: 0, count: n + 1)
            for i in 0..<n {
                var v: Float = 0
                for k in 1...max(cap, 1) where k <= cap {
                    let idx = (k * i) % n
                    v += h.real[k] * cosT[idx] + h.imag[k] * sinT[idx]
                }
                table[i] = v
            }
            if level == 0 {
                var peak: Float = 0
                for i in 0..<n {
                    peak = max(peak, abs(table[i]))
                }
                normFactor = peak > 0.0001 ? 1 / peak : 1
            }
            for i in 0..<n {
                table[i] *= normFactor
            }
            table[n] = table[0]
            mips.append(table)
        }
        return mips
    }
}
