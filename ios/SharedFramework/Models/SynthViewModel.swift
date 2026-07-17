import SwiftUI
import Combine

public enum ExpandedPanel: Equatable {
    case wave
    case mod
}

public enum LeftView: Equatable {
    case wave
    case filter
}

public enum DrawTool: Equatable {
    case draw
    case erase
}

@MainActor
public final class SynthViewModel: ObservableObject {
    public let audio: AudioEngine
    public let store: StoreManager
    private let displayLink = DisplayLink()

    @Published public var patch: SynthPatch
    @Published public var selectedWaveIndex = 0
    @Published public var selectedStage: EnvelopeStage = .attack
    @Published public var selectedTarget: ModTarget = .amp
    @Published public var tool: DrawTool = .draw
    @Published public var leftView: LeftView = .wave
    @Published public var morphView = false
    @Published public var selectedFilterId: FilterId = .f1
    @Published public var selectedShapeIndex = 0
    @Published public var octave = 0
    @Published public var activeNotes: Set<Int> = []
    @Published public var expandedPanel: ExpandedPanel?
    @Published public var waveLocked = false
    @Published public var modLocked = false
    @Published public var isRecording = false
    @Published public var recElapsed: TimeInterval = 0
    @Published public var showRecordingModal = false
    @Published public var showShareSheet = false
    @Published public var presetIndex = 0
    @Published public var presetSlots: [(name: String, patch: SynthPatch)]

    private var recStartDate: Date?
    private var lastPublishedPatch: SynthPatch
    private var lastSnapshot: PatchSnapshot
    private var hasSetup = false

    public convenience init() {
        self.init(audio: AudioEngine(), store: StoreManager())
    }

    public init(audio: AudioEngine, store: StoreManager) {
        self.audio = audio
        self.store = store
        let initial = PatchFactory.makeDefault()
        patch = initial
        lastPublishedPatch = initial
        lastSnapshot = SynthState.buildSnapshot(patch: initial)
        presetSlots = PatchFactory.presetNames.map { ($0, PatchFactory.build(name: $0)) }
    }

    public func setup() {
        guard !hasSetup else { return }
        hasSetup = true
        audio.setup()
        audio.state.publish(snapshot: lastSnapshot)
        displayLink.onFrame = { [weak self] _ in
            self?.frameTick()
        }
        displayLink.start()
        Task { await store.start() }
    }

    private func frameTick() {
        audio.state.pruneRetired()
        if isRecording, let start = recStartDate {
            recElapsed = Date().timeIntervalSince(start)
            if recElapsed >= 180 { stopRecording() }
        }
    }

    // MARK: — Patch mutation → render snapshot

    private func publishPatch() {
        let snapshot = SynthState.buildSnapshot(
            patch: patch,
            reusing: lastSnapshot,
            previousPatch: lastPublishedPatch
        )
        lastSnapshot = snapshot
        lastPublishedPatch = patch
        audio.state.publish(snapshot: snapshot)
    }

    public var selectedWave: DrawnWave {
        patch.waves[min(selectedWaveIndex, patch.waves.count - 1)]
    }

    public var selectedLane: ModLane {
        patch.lane(selectedTarget)
    }

    public var selectedFilter: FilterPatch {
        patch.filter(selectedFilterId)
    }

    public func updateLane(_ transform: (inout ModLane) -> Void) {
        var lane = patch.lane(selectedTarget)
        transform(&lane)
        patch.setLane(selectedTarget, lane)
        publishPatch()
    }

    public func updateFilter(_ transform: (inout FilterPatch) -> Void) {
        var filter = patch.filter(selectedFilterId)
        transform(&filter)
        patch.setFilter(selectedFilterId, filter)
        publishPatch()
    }

    // MARK: — Waves

    public func paintWave(from: CGPoint, to: CGPoint) {
        let index = min(selectedWaveIndex, patch.waves.count - 1)
        guard patch.waves[index].type == .osc else { return }
        let value0 = tool == .erase ? 0.5 : 1 - from.y
        let value1 = tool == .erase ? 0.5 : 1 - to.y
        patch.waves[index].samples = CurveMath.paintLine(
            patch.waves[index].samples,
            from.x, value0, to.x, value1
        )
        publishPatch()
    }

    public func clearWave() {
        let index = min(selectedWaveIndex, patch.waves.count - 1)
        patch.waves[index].samples = [Float](repeating: 0.5, count: SynthLimits.waveResolution)
        publishPatch()
    }

    public func applyWaveTemplate(_ template: WaveTemplate) {
        let index = min(selectedWaveIndex, patch.waves.count - 1)
        patch.waves[index].type = .osc
        patch.waves[index].samples = template.render(SynthLimits.waveResolution)
        publishPatch()
    }

    public func setWaveNoise() {
        let index = min(selectedWaveIndex, patch.waves.count - 1)
        patch.waves[index].type = .noise
        publishPatch()
    }

    public func setWaveGain(_ gain: Double) {
        let index = min(selectedWaveIndex, patch.waves.count - 1)
        patch.waves[index].gain = CurveMath.clamp01(gain)
        publishPatch()
    }

    public func addWave() {
        guard patch.waves.count < SynthLimits.maxWaves else { return }
        let prev = patch.waves.last
        patch.waves.append(
            DrawnWave(
                samples: WaveTemplate.saw.render(SynthLimits.waveResolution),
                semitones: prev?.semitones ?? 0,
                gain: 0.8
            )
        )
        selectedWaveIndex = patch.waves.count - 1
        publishPatch()
    }

    public func removeSelectedWave() {
        guard patch.waves.count > 1 else { return }
        patch.waves.remove(at: min(selectedWaveIndex, patch.waves.count - 1))
        selectedWaveIndex = 0
        publishPatch()
    }

    public func shiftSemitones(_ delta: Int) {
        let index = min(selectedWaveIndex, patch.waves.count - 1)
        patch.waves[index].semitones += delta
        publishPatch()
    }

    public func setBpm(_ bpm: Double) {
        patch.bpm = min(max(bpm, SynthLimits.minBpm), SynthLimits.maxBpm)
        publishPatch()
    }

    public var oscWaves: [DrawnWave] {
        patch.waves.filter { $0.type == .osc }
    }

    public func morphViewSamples() -> [Float]? {
        let osc = oscWaves
        guard osc.count > 1 else { return nil }
        let pos = Double(audio.state.uiMorphValue) * Double(osc.count - 1)
        let i = min(Int(pos), osc.count - 2)
        return CurveMath.morph(osc[i].samples, osc[i + 1].samples, pos - Double(i))
    }

    // MARK: — Filters

    public func paintFilterShape(from: CGPoint, to: CGPoint) {
        let index = min(selectedShapeIndex, selectedFilter.shapes.count - 1)
        updateFilter { filter in
            filter.shapes[index] = CurveMath.paintLine(
                filter.shapes[index],
                from.x, 1 - from.y, to.x, 1 - to.y
            )
        }
    }

    public func addFilterShape() {
        guard selectedFilter.shapes.count < SynthLimits.maxFilterShapes else { return }
        let index = min(selectedShapeIndex, selectedFilter.shapes.count - 1)
        updateFilter { $0.shapes.append($0.shapes[index]) }
        selectedShapeIndex = selectedFilter.shapes.count - 1
    }

    public func removeFilterShape() {
        guard selectedFilter.shapes.count > 1 else { return }
        let index = min(selectedShapeIndex, selectedFilter.shapes.count - 1)
        updateFilter { $0.shapes.remove(at: index) }
        selectedShapeIndex = 0
    }

    public func applyFilterShapePreset(_ preset: FilterMath.ShapePreset) {
        let index = min(selectedShapeIndex, selectedFilter.shapes.count - 1)
        updateFilter { $0.shapes[index] = preset.render(SynthLimits.filterResolution) }
    }

    // MARK: — Envelope / LFO editing

    public func paintStage(from: CGPoint, to: CGPoint) {
        let stage = selectedStage
        updateLane { lane in
            if stage == .sustain {
                lane.env.sustainLevel = CurveMath.clamp01(1 - to.y)
                return
            }
            let sustain = lane.env.sustainLevel
            let v0 = Self.shapeValue(stage: stage, sustain: sustain, pointerY: from.y)
            let v1 = Self.shapeValue(stage: stage, sustain: sustain, pointerY: to.y)
            switch stage {
            case .attack:
                lane.env.attack.samples = CurveMath.paintLine(lane.env.attack.samples, from.x, v0, to.x, v1)
            case .decay:
                lane.env.decay.samples = CurveMath.paintLine(lane.env.decay.samples, from.x, v0, to.x, v1)
            case .release:
                lane.env.release.samples = CurveMath.paintLine(lane.env.release.samples, from.x, v0, to.x, v1)
            case .sustain:
                break
            }
        }
    }

    static func shapeValue(stage: EnvelopeStage, sustain: Double, pointerY: Double) -> Double {
        let value = CurveMath.clamp01(1 - pointerY)
        if stage == .attack { return value }
        if stage == .decay {
            return sustain >= 1 ? 1 : CurveMath.clamp01((value - sustain) / (1 - sustain))
        }
        return sustain <= 0 ? 0 : CurveMath.clamp01(value / sustain)
    }

    public func paintLfo(from: CGPoint, to: CGPoint) {
        updateLane { lane in
            lane.lfo.shape = CurveMath.paintLine(lane.lfo.shape, from.x, 1 - from.y, to.x, 1 - to.y)
        }
    }

    public func setStageMs(_ ms: Double) {
        let stage = selectedStage
        let clamped = min(max(ms, SynthLimits.minStageMs), SynthLimits.maxStageMs)
        updateLane { lane in
            switch stage {
            case .attack: lane.env.attack.ms = clamped
            case .decay: lane.env.decay.ms = clamped
            case .release: lane.env.release.ms = clamped
            case .sustain: break
            }
        }
    }

    public func applyEnvPreset(_ preset: EnvPreset) {
        updateLane { $0.env = preset.render() }
    }

    public func applyLfoShapePreset(_ preset: LfoShapePreset) {
        updateLane { $0.lfo.shape = preset.render() }
    }

    // MARK: — Patch presets

    public func loadPreset(_ index: Int) {
        guard presetSlots.indices.contains(index) else { return }
        presetIndex = index
        patch = presetSlots[index].patch
        selectedWaveIndex = 0
        selectedShapeIndex = 0
        audio.allNotesOff()
        publishPatch()
    }

    public func savePreset() {
        guard presetSlots.indices.contains(presetIndex) else { return }
        presetSlots[presetIndex].patch = patch
    }

    // MARK: — Notes

    public func noteOn(_ midi: Int) {
        audio.noteOn(midi)
        activeNotes.insert(midi)
    }

    public func noteOff(_ midi: Int) {
        audio.noteOff(midi)
        activeNotes.remove(midi)
    }

    public func shiftOctave(_ delta: Int) {
        octave = min(max(octave + delta, -3), 3)
    }

    // MARK: — Recording

    public func startRecording() {
        audio.startRecording()
        isRecording = true
        recElapsed = 0
        recStartDate = Date()
    }

    public func stopRecording() {
        audio.stopRecording()
        isRecording = false
        recStartDate = nil
        showRecordingModal = true
    }

    public func discardRecording() {
        audio.clearRecording()
        showRecordingModal = false
    }
}
