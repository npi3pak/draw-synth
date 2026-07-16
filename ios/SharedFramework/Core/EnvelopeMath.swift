import Foundation

public enum EnvelopeMath {
    public static func makeDefault() -> SynthEnvelope {
        let n = SynthLimits.stageResolution
        return SynthEnvelope(
            attack: StageCurve(ms: 120, samples: StageTemplate.expRise(n)),
            decay: StageCurve(ms: 260, samples: StageTemplate.expFall(n)),
            sustainLevel: 0.6,
            release: StageCurve(ms: 400, samples: StageTemplate.expFall(n))
        )
    }

    public static func attackValue(_ env: SynthEnvelope, _ phase: Double) -> Double {
        CurveMath.sampleAt(env.attack.samples, phase)
    }

    public static func decayValue(_ env: SynthEnvelope, _ phase: Double) -> Double {
        let s = env.sustainLevel
        return s + (1 - s) * CurveMath.sampleAt(env.decay.samples, phase)
    }

    public static func releaseValue(_ env: SynthEnvelope, _ phase: Double, _ startLevel: Double) -> Double {
        startLevel * CurveMath.sampleAt(env.release.samples, phase)
    }

    public static func stateAt(
        _ env: SynthEnvelope,
        elapsedSec: Double,
        releaseElapsedSec: Double?,
        releaseLevel: Double
    ) -> EnvelopeState {
        let a = env.attack.ms / 1000
        let d = env.decay.ms / 1000
        let r = env.release.ms / 1000
        if let rel = releaseElapsedSec {
            if rel >= r { return .idle }
            let p = r == 0 ? 1 : rel / r
            return EnvelopeState(phase: .stage(.release), value: releaseValue(env, p, releaseLevel), progress: p)
        }
        if elapsedSec < a {
            let p = a == 0 ? 1 : elapsedSec / a
            return EnvelopeState(phase: .stage(.attack), value: attackValue(env, p), progress: p)
        }
        if elapsedSec < a + d {
            let p = d == 0 ? 1 : (elapsedSec - a) / d
            return EnvelopeState(phase: .stage(.decay), value: decayValue(env, p), progress: p)
        }
        return EnvelopeState(phase: .stage(.sustain), value: env.sustainLevel, progress: 0)
    }
}

public enum Modulation {
    public static func lfoRateHz(bpm: Double, sync: LfoSync) -> Double {
        bpm / 60 / sync.beats
    }

    public static func lfoPhase(timeSec: Double, bpm: Double, sync: LfoSync) -> Double {
        let p = timeSec * lfoRateHz(bpm: bpm, sync: sync)
        return p - p.rounded(.down)
    }

    public static func defaultLfoShape(for target: ModTarget) -> [Float] {
        let n = SynthLimits.lfoResolution
        if target == .amp {
            return CurveMath.createSamples(n) { 0.5 + 0.5 * sin($0 * 2 * .pi) }
        }
        return CurveMath.createSamples(n) { $0 < 0.5 ? $0 * 2 : 2 - $0 * 2 }
    }

    public static func makeLane(target: ModTarget, mode: ModMode, active: Bool) -> ModLane {
        ModLane(
            target: target,
            mode: mode,
            active: active,
            env: EnvelopeMath.makeDefault(),
            lfo: LfoConfig(
                shape: defaultLfoShape(for: target),
                sync: target == .amp ? .quarter : .half,
                depth: 1
            )
        )
    }
}

public enum Notes {
    public static let c3Midi = 48
    public static let names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]

    public static func frequency(midi: Int) -> Double {
        440 * pow(2, (Double(midi) - 69) / 12)
    }

    public static func isSharp(midi: Int) -> Bool {
        names[midi % 12].contains("#")
    }

    public static func label(midi: Int) -> String {
        let octave = midi / 12 - 1
        return "\(names[midi % 12])\(octave)"
    }
}

public enum PatchFactory {
    public static func makeDefault() -> SynthPatch {
        SynthPatch(
            bpm: 120,
            waves: [
                DrawnWave(
                    samples: WaveTemplate.sine.render(SynthLimits.waveResolution),
                    semitones: 0,
                    gain: 0.8
                ),
            ],
            ampLane: Modulation.makeLane(target: .amp, mode: .env, active: true),
            morphLane: Modulation.makeLane(target: .morph, mode: .lfo, active: false)
        )
    }
}
