import Foundation
import os

public enum SynthCommand {
    case noteOn(Int)
    case noteOff(Int)
    case allNotesOff
}

public final class WaveTableSet {
    public let mips: [[Float]]
    public let semitoneRatio: Double
    public let gain: Float

    public init(mips: [[Float]], semitones: Int, gain: Double) {
        self.mips = mips
        self.semitoneRatio = pow(2, Double(semitones) / 12)
        self.gain = Float(gain)
    }
}

public final class LaneSnapshot {
    public let mode: ModMode
    public let active: Bool
    public let attackSamples: [Float]
    public let attackSec: Double
    public let decaySamples: [Float]
    public let decaySec: Double
    public let sustain: Double
    public let releaseSamples: [Float]
    public let releaseSec: Double
    public let lfoShape: [Float]
    public let lfoBeats: Double
    public let lfoDepth: Double

    public init(lane: ModLane) {
        mode = lane.mode
        active = lane.active
        attackSamples = lane.env.attack.samples
        attackSec = max(lane.env.attack.ms, 0.5) / 1000
        decaySamples = lane.env.decay.samples
        decaySec = max(lane.env.decay.ms, 0.5) / 1000
        sustain = lane.env.sustainLevel
        releaseSamples = lane.env.release.samples
        releaseSec = max(lane.env.release.ms, 0.5) / 1000
        lfoShape = lane.lfo.shape
        lfoBeats = lane.lfo.sync.beats
        lfoDepth = lane.lfo.depth
    }
}

public final class PatchSnapshot {
    public let waves: [WaveTableSet]
    public let amp: LaneSnapshot
    public let morph: LaneSnapshot
    public let bpm: Double

    public init(waves: [WaveTableSet], amp: LaneSnapshot, morph: LaneSnapshot, bpm: Double) {
        self.waves = waves
        self.amp = amp
        self.morph = morph
        self.bpm = bpm
    }
}

struct Voice {
    var active = false
    var midi = 0
    var freq: Double = 0
    var phases = SIMD4<Double>(repeating: 0)
    var elapsed: Double = 0
    var releaseElapsed: Double = -1
    var ampReleaseLevel: Double = 0
    var morphReleaseLevel: Double = 0
    var morphPos: Double = 0
    var smoothedAmp: Float = 0
    var killFadeFrames: Int = 0
    var killFadeTotal: Int = 1
    var startOrder: UInt64 = 0
}

public final class SynthState: @unchecked Sendable {
    // MARK: — Render-thread owned
    var snapshot: PatchSnapshot
    var voices: ContiguousArray<Voice>
    public var sampleRate: Double = 44100
    var sampleClock: Double = 0
    var noteCounter: UInt64 = 0
    var masterGain: Float = 0.7

    // MARK: — Scope ring (render writes, UI reads torn — acceptable)
    public let scopeSize = 2048
    public let scope: UnsafeMutablePointer<Float>
    public var scopeWrite: Int = 0

    // MARK: — Render scratch (render-thread only)
    public static let scratchSize = 4096
    let scratchAmp: UnsafeMutablePointer<Float>

    // MARK: — UI feedback (render writes, UI reads)
    public var uiAmpPhaseRaw: Int = 0
    public var uiAmpValue: Float = 0
    public var uiAmpProgress: Float = 0
    public var uiMorphValue: Float = 0
    public var uiClock: Double = 0
    public var uiVoiceCount: Int = 0

    // MARK: — Control section (lock; render uses trylock only)
    private let lock: UnsafeMutablePointer<os_unfair_lock_s>
    var ctlPendingSnapshot: PatchSnapshot?
    var ctlCommands: ContiguousArray<SynthCommand> = []
    var retiredSnapshot: PatchSnapshot?

    public init(patch: SynthPatch = PatchFactory.makeDefault()) {
        snapshot = SynthState.buildSnapshot(patch: patch)
        voices = ContiguousArray(repeating: Voice(), count: SynthLimits.maxVoices)
        scope = .allocate(capacity: scopeSize)
        scope.initialize(repeating: 0, count: scopeSize)
        scratchAmp = .allocate(capacity: SynthState.scratchSize)
        scratchAmp.initialize(repeating: 0, count: SynthState.scratchSize)
        lock = .allocate(capacity: 1)
        lock.initialize(to: os_unfair_lock_s())
        ctlCommands.reserveCapacity(64)
    }

    deinit {
        scope.deallocate()
        scratchAmp.deallocate()
        lock.deallocate()
    }

    public static func buildSnapshot(
        patch: SynthPatch,
        reusing previous: PatchSnapshot? = nil,
        previousPatch: SynthPatch? = nil
    ) -> PatchSnapshot {
        var waves: [WaveTableSet] = []
        waves.reserveCapacity(patch.waves.count)
        for (index, wave) in patch.waves.enumerated() {
            if let prev = previous,
               let prevPatch = previousPatch,
               index < prevPatch.waves.count,
               index < prev.waves.count,
               prevPatch.waves[index].id == wave.id,
               prevPatch.waves[index].samples == wave.samples {
                if prevPatch.waves[index].semitones == wave.semitones,
                   prevPatch.waves[index].gain == wave.gain {
                    waves.append(prev.waves[index])
                    continue
                }
                waves.append(WaveTableSet(mips: prev.waves[index].mips, semitones: wave.semitones, gain: wave.gain))
                continue
            }
            waves.append(WaveTableSet(mips: Wavetable.renderMips(wave.samples), semitones: wave.semitones, gain: wave.gain))
        }
        return PatchSnapshot(
            waves: waves,
            amp: LaneSnapshot(lane: patch.ampLane),
            morph: LaneSnapshot(lane: patch.morphLane),
            bpm: patch.bpm
        )
    }

    // MARK: — Control API (UI thread)

    public func publish(snapshot: PatchSnapshot) {
        os_unfair_lock_lock(lock)
        ctlPendingSnapshot = snapshot
        os_unfair_lock_unlock(lock)
    }

    public func push(_ command: SynthCommand) {
        os_unfair_lock_lock(lock)
        ctlCommands.append(command)
        os_unfair_lock_unlock(lock)
    }

    public func pruneRetired() {
        os_unfair_lock_lock(lock)
        retiredSnapshot = nil
        os_unfair_lock_unlock(lock)
    }

    // MARK: — Render API

    func tryLockControl() -> Bool {
        os_unfair_lock_trylock(lock)
    }

    func unlockControl() {
        os_unfair_lock_unlock(lock)
    }
}
