import Foundation

public enum SynthLimits {
    public static let waveResolution = 512
    public static let stageResolution = 256
    public static let lfoResolution = 256
    public static let maxWaves = 4
    public static let maxVoices = 12
    public static let maxHarmonics = 128
    public static let mipLevels = 8
    public static let minStageMs: Double = 1
    public static let maxStageMs: Double = 8000
    public static let minBpm: Double = 20
    public static let maxBpm: Double = 300
}

public enum ModTarget: String, CaseIterable, Codable, Sendable {
    case amp
    case morph
}

public enum ModMode: String, CaseIterable, Codable, Sendable {
    case env
    case lfo
}

public enum LfoSync: String, CaseIterable, Codable, Sendable {
    case whole = "1/1"
    case half = "1/2"
    case quarter = "1/4"
    case eighth = "1/8"
    case sixteenth = "1/16"
    case quarterTriplet = "1/4T"
    case eighthTriplet = "1/8T"

    public var beats: Double {
        switch self {
        case .whole: return 4
        case .half: return 2
        case .quarter: return 1
        case .eighth: return 0.5
        case .sixteenth: return 0.25
        case .quarterTriplet: return 2.0 / 3.0
        case .eighthTriplet: return 1.0 / 3.0
        }
    }
}

public enum EnvelopeStage: String, CaseIterable, Codable, Sendable {
    case attack
    case decay
    case sustain
    case release
}

public enum EnvelopePhase: Equatable, Sendable {
    case idle
    case stage(EnvelopeStage)
    case lfo
}

public struct EnvelopeState: Sendable {
    public var phase: EnvelopePhase
    public var value: Double
    public var progress: Double

    public init(phase: EnvelopePhase, value: Double, progress: Double) {
        self.phase = phase
        self.value = value
        self.progress = progress
    }

    public static let idle = EnvelopeState(phase: .idle, value: 0, progress: 0)
}

public struct StageCurve: Codable, Sendable {
    public var ms: Double
    public var samples: [Float]

    public init(ms: Double, samples: [Float]) {
        self.ms = ms
        self.samples = samples
    }
}

public struct SynthEnvelope: Codable, Sendable {
    public var attack: StageCurve
    public var decay: StageCurve
    public var sustainLevel: Double
    public var release: StageCurve

    public init(attack: StageCurve, decay: StageCurve, sustainLevel: Double, release: StageCurve) {
        self.attack = attack
        self.decay = decay
        self.sustainLevel = sustainLevel
        self.release = release
    }
}

public struct LfoConfig: Codable, Sendable {
    public var shape: [Float]
    public var sync: LfoSync
    public var depth: Double

    public init(shape: [Float], sync: LfoSync, depth: Double) {
        self.shape = shape
        self.sync = sync
        self.depth = depth
    }
}

public struct ModLane: Codable, Sendable {
    public var target: ModTarget
    public var mode: ModMode
    public var active: Bool
    public var env: SynthEnvelope
    public var lfo: LfoConfig

    public init(target: ModTarget, mode: ModMode, active: Bool, env: SynthEnvelope, lfo: LfoConfig) {
        self.target = target
        self.mode = mode
        self.active = active
        self.env = env
        self.lfo = lfo
    }
}

public struct DrawnWave: Codable, Sendable, Identifiable {
    public var id: UUID
    public var samples: [Float]
    public var semitones: Int
    public var gain: Double

    public init(id: UUID = UUID(), samples: [Float], semitones: Int, gain: Double) {
        self.id = id
        self.samples = samples
        self.semitones = semitones
        self.gain = gain
    }
}

public struct SynthPatch: Codable, Sendable {
    public var bpm: Double
    public var waves: [DrawnWave]
    public var ampLane: ModLane
    public var morphLane: ModLane

    public init(bpm: Double, waves: [DrawnWave], ampLane: ModLane, morphLane: ModLane) {
        self.bpm = bpm
        self.waves = waves
        self.ampLane = ampLane
        self.morphLane = morphLane
    }
}
