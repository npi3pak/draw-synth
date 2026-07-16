import Foundation
import AVFoundation

public enum SynthDSP {
    static let killFadeSeconds = 0.005
    static let lfoGateReleaseSec = 0.04

    // MARK: — Render-thread note entry points (for AU MIDI events)

    public static func renderNoteOn(_ state: SynthState, midi: Int) {
        noteOn(state, midi: midi)
    }

    public static func renderNoteOff(_ state: SynthState, midi: Int) {
        noteOff(state, midi: midi)
    }

    public static func renderAllNotesOff(_ state: SynthState) {
        allNotesOff(state)
    }

    // MARK: — Note handling (render thread)

    static func noteOn(_ state: SynthState, midi: Int) {
        let now = state.noteCounter
        state.noteCounter += 1
        var slot = -1
        for i in 0..<state.voices.count where state.voices[i].active && state.voices[i].midi == midi && state.voices[i].killFadeFrames == 0 {
            startKill(state, index: i)
        }
        for i in 0..<state.voices.count where !state.voices[i].active {
            slot = i
            break
        }
        if slot < 0 {
            var oldest: UInt64 = .max
            for i in 0..<state.voices.count where state.voices[i].startOrder < oldest && state.voices[i].killFadeFrames == 0 {
                oldest = state.voices[i].startOrder
                slot = i
            }
            if slot < 0 { slot = 0 }
        }
        var voice = Voice()
        voice.active = true
        voice.midi = midi
        voice.freq = Notes.frequency(midi: midi)
        voice.elapsed = 0
        voice.releaseElapsed = -1
        voice.startOrder = now
        state.voices[slot] = voice
    }

    static func noteOff(_ state: SynthState, midi: Int) {
        let snap = state.snapshot
        for i in 0..<state.voices.count where state.voices[i].active && state.voices[i].midi == midi && state.voices[i].releaseElapsed < 0 && state.voices[i].killFadeFrames == 0 {
            state.voices[i].ampReleaseLevel = laneValueNow(snap.amp, voice: state.voices[i])
            state.voices[i].morphReleaseLevel = laneValueNow(snap.morph, voice: state.voices[i])
            state.voices[i].releaseElapsed = 0
        }
    }

    static func allNotesOff(_ state: SynthState) {
        for i in 0..<state.voices.count where state.voices[i].active {
            startKill(state, index: i)
        }
    }

    static func startKill(_ state: SynthState, index: Int) {
        let frames = max(16, Int(killFadeSeconds * state.sampleRate))
        state.voices[index].killFadeFrames = frames
        state.voices[index].killFadeTotal = frames
    }

    @inline(__always)
    static func laneValueNow(_ lane: LaneSnapshot, voice: Voice) -> Double {
        let (v, _) = envValue(
            lane,
            elapsed: voice.elapsed,
            releaseElapsed: voice.releaseElapsed,
            releaseLevel: 0
        )
        return v
    }

    // MARK: — Control drain

    static func drainControl(_ state: SynthState) {
        guard state.tryLockControl() else { return }
        if let pending = state.ctlPendingSnapshot {
            state.retiredSnapshot = state.snapshot
            state.snapshot = pending
            state.ctlPendingSnapshot = nil
        }
        let commands = state.ctlCommands
        state.ctlCommands.removeAll(keepingCapacity: true)
        state.unlockControl()

        for command in commands {
            switch command {
            case .noteOn(let midi): noteOn(state, midi: midi)
            case .noteOff(let midi): noteOff(state, midi: midi)
            case .allNotesOff: allNotesOff(state)
            }
        }
    }

    // MARK: — Envelope evaluation (render)

    @inline(__always)
    static func envValue(_ lane: LaneSnapshot, elapsed: Double, releaseElapsed: Double, releaseLevel: Double) -> (value: Double, done: Bool) {
        if releaseElapsed >= 0 {
            if releaseElapsed >= lane.releaseSec { return (0, true) }
            let p = releaseElapsed / lane.releaseSec
            return (releaseLevel * CurveMath.sampleAt(lane.releaseSamples, p), false)
        }
        if elapsed < lane.attackSec {
            return (CurveMath.sampleAt(lane.attackSamples, elapsed / lane.attackSec), false)
        }
        let decayT = elapsed - lane.attackSec
        if decayT < lane.decaySec {
            let s = lane.sustain
            return (s + (1 - s) * CurveMath.sampleAt(lane.decaySamples, decayT / lane.decaySec), false)
        }
        return (lane.sustain, false)
    }

    @inline(__always)
    static func readTable(_ table: [Float], _ phase: Double) -> Float {
        let n = table.count - 1
        let x = phase * Double(n)
        let i = Int(x)
        let frac = Float(x - Double(i))
        return table[i] * (1 - frac) + table[i + 1] * frac
    }

    // MARK: — Main render

    public static func process(
        state: SynthState,
        frameCount: Int,
        bufferList: UnsafeMutableAudioBufferListPointer
    ) {
        drainControl(state)

        var outL: UnsafeMutablePointer<Float>?
        var outR: UnsafeMutablePointer<Float>?
        if bufferList.count > 0 {
            outL = bufferList[0].mData?.assumingMemoryBound(to: Float.self)
        }
        if bufferList.count > 1 {
            outR = bufferList[1].mData?.assumingMemoryBound(to: Float.self)
        }
        guard let left = outL else { return }

        var offset = 0
        while offset < frameCount {
            let chunk = min(frameCount - offset, SynthState.scratchSize)
            renderChunk(state, frames: chunk, out: left + offset)
            offset += chunk
        }

        if let right = outR {
            for f in 0..<frameCount {
                right[f] = left[f]
            }
        }

        updateUIFeedback(state)
    }

    static func renderChunk(_ state: SynthState, frames: Int, out: UnsafeMutablePointer<Float>) {
        let snap = state.snapshot
        let sr = state.sampleRate
        let dt = 1.0 / sr
        let waveCount = snap.waves.count
        let morphActive = snap.morph.active && waveCount > 1
        let scratch = state.scratchAmp

        for f in 0..<frames {
            out[f] = 0
        }

        // Morph position per voice (per chunk)
        let morphLfoRate = snap.bpm / 60 / snap.morph.lfoBeats
        let morphLfoPhase = (state.sampleClock * morphLfoRate).truncatingRemainder(dividingBy: 1)
        let globalMorphLfoValue = CurveMath.sampleAt(snap.morph.lfoShape, morphLfoPhase)
        if morphActive {
            for i in 0..<state.voices.count where state.voices[i].active {
                var value = globalMorphLfoValue
                if snap.morph.mode == .env {
                    let (v, _) = envValue(
                        snap.morph,
                        elapsed: state.voices[i].elapsed,
                        releaseElapsed: state.voices[i].releaseElapsed,
                        releaseLevel: state.voices[i].morphReleaseLevel
                    )
                    value = v
                }
                state.voices[i].morphPos = CurveMath.clamp01(value * snap.morph.lfoDepth) * Double(waveCount - 1)
            }
        }

        let ampLfoRate = snap.bpm / 60 / snap.amp.lfoBeats
        let ampLfoPhaseStart = (state.sampleClock * ampLfoRate).truncatingRemainder(dividingBy: 1)
        let ampLfoInc = ampLfoRate * dt

        for vi in 0..<state.voices.count where state.voices[vi].active {
            var voice = state.voices[vi]
            var activeFrames = frames
            var done = false

            // Pass 1 — amplitude curve into scratch
            if snap.amp.mode == .env {
                for f in 0..<frames {
                    let (v, d) = envValue(
                        snap.amp,
                        elapsed: voice.elapsed,
                        releaseElapsed: voice.releaseElapsed,
                        releaseLevel: voice.ampReleaseLevel
                    )
                    voice.smoothedAmp += (Float(v) - voice.smoothedAmp) * 0.05
                    var a = voice.smoothedAmp
                    if voice.killFadeFrames > 0 {
                        a *= Float(voice.killFadeFrames) / Float(voice.killFadeTotal)
                        voice.killFadeFrames -= 1
                        if voice.killFadeFrames == 0 {
                            scratch[f] = a
                            activeFrames = f + 1
                            done = true
                            break
                        }
                    }
                    scratch[f] = a
                    voice.elapsed += dt
                    if voice.releaseElapsed >= 0 { voice.releaseElapsed += dt }
                    if d {
                        activeFrames = f + 1
                        done = true
                        break
                    }
                }
            } else {
                var phase = ampLfoPhaseStart
                let depth = snap.amp.lfoDepth
                for f in 0..<frames {
                    let shape = CurveMath.sampleAt(snap.amp.lfoShape, phase)
                    var gate: Double = 1
                    if voice.releaseElapsed >= 0 {
                        gate = max(0, 1 - voice.releaseElapsed / lfoGateReleaseSec)
                    } else {
                        gate = min(1, voice.elapsed / killFadeSeconds)
                    }
                    let v = (1 - depth + depth * shape) * gate
                    voice.smoothedAmp += (Float(v) - voice.smoothedAmp) * 0.05
                    var a = voice.smoothedAmp
                    if voice.killFadeFrames > 0 {
                        a *= Float(voice.killFadeFrames) / Float(voice.killFadeTotal)
                        voice.killFadeFrames -= 1
                        if voice.killFadeFrames == 0 {
                            scratch[f] = a
                            activeFrames = f + 1
                            done = true
                            break
                        }
                    }
                    scratch[f] = a
                    phase += ampLfoInc
                    if phase >= 1 { phase -= 1 }
                    voice.elapsed += dt
                    if voice.releaseElapsed >= 0 {
                        voice.releaseElapsed += dt
                        if voice.releaseElapsed >= lfoGateReleaseSec {
                            activeFrames = f + 1
                            done = true
                            break
                        }
                    }
                }
            }

            // Pass 2 — oscillators, tables hoisted per chunk
            if morphActive {
                let pos = voice.morphPos
                let ia = min(Int(pos), waveCount - 2)
                let frac = Float(pos - Double(ia))
                let fA = voice.freq * snap.waves[0].semitoneRatio
                let level = Wavetable.mipLevel(forFrequency: fA)
                let tableA = snap.waves[ia].mips[level]
                let tableB = snap.waves[ia + 1].mips[level]
                let inc = fA * dt
                var phase = voice.phases[0]
                for f in 0..<activeFrames {
                    let a = readTable(tableA, phase)
                    let b = readTable(tableB, phase)
                    out[f] += (a * (1 - frac) + b * frac) * scratch[f]
                    phase += inc
                    if phase >= 1 { phase -= 1 }
                }
                voice.phases[0] = phase
            } else {
                let layerNorm = 1 / Float(max(waveCount, 1))
                for w in 0..<waveCount {
                    let fW = voice.freq * snap.waves[w].semitoneRatio
                    let level = Wavetable.mipLevel(forFrequency: fW)
                    let table = snap.waves[w].mips[level]
                    let gain = snap.waves[w].gain * layerNorm
                    let inc = fW * dt
                    var phase = voice.phases[w]
                    for f in 0..<activeFrames {
                        out[f] += readTable(table, phase) * gain * scratch[f]
                        phase += inc
                        if phase >= 1 { phase -= 1 }
                    }
                    voice.phases[w] = phase
                }
            }

            if done {
                voice.active = false
            }
            state.voices[vi] = voice
        }

        let master = state.masterGain
        var write = state.scopeWrite
        for f in 0..<frames {
            let v = out[f] * master
            out[f] = v
            state.scope[write] = v
            write += 1
            if write >= state.scopeSize { write = 0 }
        }
        state.scopeWrite = write

        state.sampleClock += Double(frames) * dt
    }

    // MARK: — UI feedback

    static func updateUIFeedback(_ state: SynthState) {
        let snap = state.snapshot
        state.uiClock = state.sampleClock

        var activeCount = 0
        var bestAmp: Double = -1
        var bestIndex = -1
        for i in 0..<state.voices.count where state.voices[i].active {
            activeCount += 1
            if snap.amp.mode == .env {
                let (v, _) = envValue(
                    snap.amp,
                    elapsed: state.voices[i].elapsed,
                    releaseElapsed: state.voices[i].releaseElapsed,
                    releaseLevel: state.voices[i].ampReleaseLevel
                )
                if v >= bestAmp {
                    bestAmp = v
                    bestIndex = i
                }
            }
        }
        state.uiVoiceCount = activeCount

        if snap.amp.mode == .lfo {
            let rate = snap.bpm / 60 / snap.amp.lfoBeats
            let phase = (state.sampleClock * rate).truncatingRemainder(dividingBy: 1)
            state.uiAmpPhaseRaw = activeCount > 0 ? 5 : 0
            state.uiAmpValue = Float(CurveMath.sampleAt(snap.amp.lfoShape, phase))
            state.uiAmpProgress = Float(phase)
        }
        if snap.amp.mode == .env {
            if bestIndex >= 0 {
                let voice = state.voices[bestIndex]
                let envState = EnvelopeMath.stateAt(
                    laneEnvelope(snap.amp),
                    elapsedSec: voice.elapsed,
                    releaseElapsedSec: voice.releaseElapsed >= 0 ? voice.releaseElapsed : nil,
                    releaseLevel: voice.ampReleaseLevel
                )
                state.uiAmpPhaseRaw = phaseRaw(envState.phase)
                state.uiAmpValue = Float(envState.value)
                state.uiAmpProgress = Float(envState.progress)
            }
            if bestIndex < 0 {
                state.uiAmpPhaseRaw = 0
                state.uiAmpValue = 0
                state.uiAmpProgress = 0
            }
        }

        let waveCount = snap.waves.count
        if snap.morph.active && waveCount > 1 {
            var best: Double = 0
            for i in 0..<state.voices.count where state.voices[i].active {
                best = max(best, state.voices[i].morphPos)
            }
            state.uiMorphValue = Float(best / Double(max(waveCount - 1, 1)))
        } else {
            state.uiMorphValue = 0
        }
    }

    static func laneEnvelope(_ lane: LaneSnapshot) -> SynthEnvelope {
        SynthEnvelope(
            attack: StageCurve(ms: lane.attackSec * 1000, samples: lane.attackSamples),
            decay: StageCurve(ms: lane.decaySec * 1000, samples: lane.decaySamples),
            sustainLevel: lane.sustain,
            release: StageCurve(ms: lane.releaseSec * 1000, samples: lane.releaseSamples)
        )
    }

    static func phaseRaw(_ phase: EnvelopePhase) -> Int {
        switch phase {
        case .idle: return 0
        case .stage(.attack): return 1
        case .stage(.decay): return 2
        case .stage(.sustain): return 3
        case .stage(.release): return 4
        case .lfo: return 5
        }
    }

    public static func uiPhase(fromRaw raw: Int) -> EnvelopePhase {
        switch raw {
        case 1: return .stage(.attack)
        case 2: return .stage(.decay)
        case 3: return .stage(.sustain)
        case 4: return .stage(.release)
        case 5: return .lfo
        default: return .idle
        }
    }
}
