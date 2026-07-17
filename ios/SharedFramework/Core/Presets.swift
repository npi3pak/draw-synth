import Foundation

public enum EnvPreset: String, CaseIterable {
    case kick
    case pluck
    case pad

    public func render() -> SynthEnvelope {
        let n = SynthLimits.stageResolution
        switch self {
        case .kick:
            return SynthEnvelope(
                attack: StageCurve(ms: 2, samples: StageTemplate.rise(n)),
                decay: StageCurve(ms: 280, samples: StageTemplate.expFall(n)),
                sustainLevel: 0,
                release: StageCurve(ms: 60, samples: StageTemplate.expFall(n))
            )
        case .pluck:
            return SynthEnvelope(
                attack: StageCurve(ms: 3, samples: StageTemplate.rise(n)),
                decay: StageCurve(ms: 200, samples: StageTemplate.expFall(n)),
                sustainLevel: 0.05,
                release: StageCurve(ms: 160, samples: StageTemplate.expFall(n))
            )
        case .pad:
            return SynthEnvelope(
                attack: StageCurve(ms: 700, samples: StageTemplate.expRise(n)),
                decay: StageCurve(ms: 500, samples: StageTemplate.fall(n)),
                sustainLevel: 0.85,
                release: StageCurve(ms: 900, samples: StageTemplate.expFall(n))
            )
        }
    }
}

public enum LfoShapePreset: String, CaseIterable {
    case sine
    case triangle
    case rampUp = "ramp up"
    case rampDown = "ramp down"
    case square
    case pulse

    public func render() -> [Float] {
        let n = SynthLimits.lfoResolution
        switch self {
        case .sine:
            return CurveMath.createSamples(n) { 0.5 + 0.5 * sin($0 * 2 * .pi) }
        case .triangle:
            return CurveMath.createSamples(n) { $0 < 0.5 ? $0 * 2 : 2 - $0 * 2 }
        case .rampUp:
            return CurveMath.createSamples(n) { $0 }
        case .rampDown:
            return CurveMath.createSamples(n) { 1 - $0 }
        case .square:
            return CurveMath.createSamples(n) { $0 < 0.5 ? 1 : 0 }
        case .pulse:
            return CurveMath.createSamples(n) { $0 < 0.25 ? 1 : 0 }
        }
    }
}

public enum PatchFactory {
    static func wave(_ template: WaveTemplate, semitones: Int = 0, gain: Double = 0.8) -> DrawnWave {
        DrawnWave(samples: template.render(SynthLimits.waveResolution), semitones: semitones, gain: gain)
    }

    static func base(waves: [DrawnWave], amp: ModLane? = nil, morph: ModLane? = nil) -> SynthPatch {
        SynthPatch(
            bpm: 120,
            waves: waves,
            ampLane: amp ?? Modulation.makeLane(target: .amp, mode: .env, active: true),
            morphLane: morph ?? Modulation.makeLane(target: .morph, mode: .lfo, active: false),
            filterMorphLane: Modulation.makeLane(target: .filterMorph, mode: .lfo, active: false),
            filter1Lane: Modulation.makeLane(target: .filter1, mode: .lfo, active: false),
            filter2Lane: Modulation.makeLane(target: .filter2, mode: .lfo, active: false),
            filter1: FilterMath.defaultFilter(),
            filter2: FilterMath.defaultFilter()
        )
    }

    static func ampEnv(_ preset: EnvPreset, decayMs: Double? = nil) -> ModLane {
        var lane = Modulation.makeLane(target: .amp, mode: .env, active: true)
        lane.env = preset.render()
        if let decayMs { lane.env.decay.ms = decayMs }
        return lane
    }

    public static func makeDefault() -> SynthPatch {
        base(waves: [wave(.sine)])
    }

    public static let presetNames = ["INIT", "808 BASS", "PLUCK", "PAD", "MORPH LEAD", "KICK"]

    public static func build(name: String) -> SynthPatch {
        switch name {
        case "808 BASS":
            return base(waves: [wave(.tr808, semitones: -12, gain: 0.95)], amp: ampEnv(.kick, decayMs: 650))
        case "PLUCK":
            return base(waves: [wave(.saw, gain: 0.7)], amp: ampEnv(.pluck))
        case "PAD":
            return base(waves: [wave(.sine), wave(.triangle, semitones: 12, gain: 0.6)], amp: ampEnv(.pad))
        case "MORPH LEAD":
            var morph = Modulation.makeLane(target: .morph, mode: .lfo, active: true)
            morph.lfo.sync = .quarter
            return base(waves: [wave(.saw), wave(.square)], morph: morph)
        case "KICK":
            return base(waves: [wave(.tr808, semitones: -12, gain: 0.95)], amp: ampEnv(.kick))
        default:
            return makeDefault()
        }
    }
}
