import { createVoice, envelopeStateOf, killVoice, releaseVoice } from './voice'
import { buildPeriodicWave } from './periodicWave'
import { FilterBank } from './filterBank'
import { createLane, lfoPhase } from '../core/modulation'
import { clonePatch } from '../core/presets'
import { defaultFilter, filterCurveAt } from '../core/filter'
import { clamp01, morph, sampleAt, waveTemplates } from '../core/curve'
import { WAVE_RESOLUTION } from '../core/types'
import { MAX_BPM, MAX_VOICES, MAX_WAVES, MIN_BPM, MORPH_EPSILON } from '../core/limits'
import type { Voice } from './voice'
import type {
    EnvelopeState,
    FilterId,
    FilterState,
    ModLane,
    ModTargetId,
    Patch,
    Samples,
    Waveform,
} from '../core/types'

export type EngineListener = () => void

export class SynthEngine {
    ctx: AudioContext | null = null
    master: GainNode | null = null
    analyser: AnalyserNode | null = null
    bpm = 120
    waveforms: Waveform[] = [
        { id: 'w1', type: 'osc', samples: waveTemplates.sine(WAVE_RESOLUTION), semitones: 0, gain: 0.8 },
    ]
    lanes: Record<ModTargetId, ModLane> = {
        amp: createLane('amp', 'env', true),
        morph: createLane('morph', 'lfo', false),
        filterMorph: createLane('filterMorph', 'lfo', false),
        filter1: createLane('filter1', 'lfo', false),
        filter2: createLane('filter2', 'lfo', false),
    }
    filters: Record<FilterId, FilterState> = { f1: defaultFilter(), f2: defaultFilter() }
    private noiseBuffer: AudioBuffer | null = null
    private voiceBus: GainNode | null = null
    private banks: Record<FilterId, FilterBank> | null = null
    private voices = new Map<number, Voice>()
    private listeners = new Set<EngineListener>()
    private waveCounter = 1

    subscribe(fn: EngineListener): () => void {
        this.listeners.add(fn)
        return () => this.listeners.delete(fn)
    }

    private emit(): void {
        this.listeners.forEach((fn) => fn())
    }

    private ensureContext(): AudioContext {
        if (this.ctx) return this.ctx
        const ctx = new AudioContext()
        const master = ctx.createGain()
        master.gain.value = 0.7
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 2048
        master.connect(analyser)
        analyser.connect(ctx.destination)

        const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
        const noiseData = noiseBuffer.getChannelData(0)
        let n = 0
        while (n < noiseData.length) {
            noiseData[n] = Math.random() * 2 - 1
            n += 1
        }
        this.noiseBuffer = noiseBuffer

        const voiceBus = ctx.createGain()
        const f1 = new FilterBank(ctx)
        const f2 = new FilterBank(ctx)
        voiceBus.connect(f1.input)
        f1.output.connect(f2.input)
        f2.output.connect(master)

        this.ctx = ctx
        this.master = master
        this.analyser = analyser
        this.voiceBus = voiceBus
        this.banks = { f1, f2 }
        return ctx
    }

    async resume(): Promise<void> {
        const ctx = this.ensureContext()
        if (ctx.state === 'suspended') await ctx.resume()
    }

    getAnalyser(): AnalyserNode | null {
        return this.analyser
    }

    now(): number {
        return this.ctx ? this.ctx.currentTime : 0
    }

    setBpm(bpm: number): void {
        this.bpm = Math.max(MIN_BPM, Math.min(bpm, MAX_BPM))
        this.emit()
    }

    private oscWaves(): Waveform[] {
        return this.waveforms.filter((w) => w.type === 'osc')
    }

    morphViewSamples(): Samples | null {
        if (!this.ctx) return null
        const osc = this.oscWaves()
        if (osc.length < 2) return null
        const now = this.ctx.currentTime
        const lane = this.lanes.morph
        const active = this.voices.size > 0
        const value01 = active ? this.laneScalar(lane, now) : 0
        const pos = clamp01(value01 * lane.lfo.depth) * (osc.length - 1)
        return this.morphedSamples(pos)
    }

    morphedSamples(position: number): Samples {
        const osc = this.oscWaves()
        if (osc.length === 0) return this.waveforms[0].samples
        if (osc.length === 1) return osc[0].samples
        const clamped = Math.max(0, Math.min(position, osc.length - 1))
        const i = Math.floor(clamped)
        const j = Math.min(i + 1, osc.length - 1)
        return morph(osc[i].samples, osc[j].samples, clamped - i)
    }

    private laneScalar(lane: ModLane, now: number): number {
        if (lane.mode === 'lfo') {
            return clamp01(sampleAt(lane.lfo.shape, lfoPhase(now, this.bpm, lane.lfo.sync)))
        }
        let best = 0
        this.voices.forEach((voice) => {
            const v = envelopeStateOf(voice, lane.env, now).value
            if (v >= best) best = v
        })
        return best
    }

    private morphPosition(voice: Voice, now: number): number {
        const lane = this.lanes.morph
        let value = 0
        if (lane.mode === 'lfo') {
            value = clamp01(sampleAt(lane.lfo.shape, lfoPhase(now, this.bpm, lane.lfo.sync)))
        }
        if (lane.mode === 'env') value = envelopeStateOf(voice, lane.env, now).value
        return clamp01(value * lane.lfo.depth) * (this.oscWaves().length - 1)
    }

    private filterMod(id: FilterId, now: number): number {
        const lane = id === 'f1' ? this.lanes.filter1 : this.lanes.filter2
        if (!lane.active) return 0
        return this.laneScalar(lane, now) * lane.lfo.depth
    }

    private filterMorphValue(now: number): number {
        const lane = this.lanes.filterMorph
        if (!lane.active) return 0
        return clamp01(this.laneScalar(lane, now) * lane.lfo.depth)
    }

    filterCutoffNow(id: FilterId): number {
        const base = this.filters[id].cutoff
        if (!this.ctx) return base
        return clamp01(base + this.filterMod(id, this.ctx.currentTime))
    }

    filterMorphNow(): number {
        if (!this.ctx) return 0
        return this.filterMorphValue(this.ctx.currentTime)
    }

    setFilter(id: FilterId, state: FilterState): void {
        this.filters = { ...this.filters, [id]: state }
        this.emit()
    }

    private stealOldest(now: number): void {
        let oldestMidi = -1
        let oldestTime = Infinity
        this.voices.forEach((voice, midi) => {
            if (voice.startTime < oldestTime) {
                oldestTime = voice.startTime
                oldestMidi = midi
            }
        })
        const oldest = this.voices.get(oldestMidi)
        if (!oldest) return
        killVoice(oldest, now)
        this.voices.delete(oldestMidi)
    }

    noteOn(midi: number): void {
        const ctx = this.ensureContext()
        const now = ctx.currentTime
        const existing = this.voices.get(midi)
        if (existing) {
            killVoice(existing, now)
            this.voices.delete(midi)
        }
        if (this.voices.size >= MAX_VOICES) this.stealOldest(now)
        const morphActive = this.lanes.morph.active && this.oscWaves().length > 1
        const initialMorph = morphActive ? this.morphedSamples(0) : null
        const voice = createVoice(
            ctx,
            this.voiceBus as GainNode,
            midi,
            this.waveforms,
            this.noiseBuffer,
            this.lanes.amp,
            morphActive,
            initialMorph,
            now,
        )
        this.voices.set(midi, voice)
    }

    noteOff(midi: number): void {
        if (!this.ctx) return
        const voice = this.voices.get(midi)
        if (!voice) return
        releaseVoice(voice, this.lanes.amp, this.ctx.currentTime)
        this.voices.delete(midi)
    }

    tickModulation(): void {
        if (!this.ctx) return
        const ctx = this.ctx
        const now = ctx.currentTime
        const ampLfo = this.lanes.amp.mode === 'lfo'
        const morphLfo = this.lanes.morph.mode === 'lfo'
        let sharedMorphWave: PeriodicWave | null = null

        this.voices.forEach((voice) => {
            if (voice.releaseTime !== null) return
            if (voice.morphOsc) {
                const pos = this.morphPosition(voice, now)
                if (Math.abs(pos - voice.lastMorphPos) > MORPH_EPSILON) {
                    voice.lastMorphPos = pos
                    if (morphLfo) {
                        if (!sharedMorphWave) {
                            sharedMorphWave = buildPeriodicWave(ctx, this.morphedSamples(pos))
                        }
                        voice.morphOsc.setPeriodicWave(sharedMorphWave)
                    }
                    if (!morphLfo) {
                        voice.morphOsc.setPeriodicWave(buildPeriodicWave(ctx, this.morphedSamples(pos)))
                    }
                }
            }
            if (ampLfo) {
                const shape = sampleAt(this.lanes.amp.lfo.shape, lfoPhase(now, this.bpm, this.lanes.amp.lfo.sync))
                const depth = this.lanes.amp.lfo.depth
                const g = 1 - depth + depth * shape
                voice.envGain.gain.setTargetAtTime(g, now, 0.008)
            }
        })

        if (this.banks) {
            const banks = this.banks
            const morphValue = this.filterMorphValue(now)
            const ids: FilterId[] = ['f1', 'f2']
            ids.forEach((id) => {
                const bank = banks[id]
                const f = this.filters[id]
                if (!f.enabled) {
                    bank.flat(now)
                    return
                }
                const curve = filterCurveAt(f.shapes, morphValue * (f.shapes.length - 1))
                bank.setResponse(curve, clamp01(f.cutoff + this.filterMod(id, now)), now)
            })
        }
    }

    private syncWaveCounter(): void {
        let max = this.waveCounter
        this.waveforms.forEach((wave) => {
            const m = /^w(\d+)/.exec(wave.id)
            if (m) max = Math.max(max, Number(m[1]))
        })
        this.waveCounter = max
    }

    addWaveform(): string | null {
        if (this.waveforms.length >= MAX_WAVES) return null
        this.syncWaveCounter()
        this.waveCounter += 1
        const id = `w${this.waveCounter}`
        const prev = this.waveforms[this.waveforms.length - 1]
        this.waveforms = [
            ...this.waveforms,
            {
                id,
                type: 'osc',
                samples: waveTemplates.saw(WAVE_RESOLUTION),
                semitones: prev ? prev.semitones : 0,
                gain: 0.8,
            },
        ]
        this.emit()
        return id
    }

    removeWaveform(id: string): void {
        if (this.waveforms.length <= 1) return
        this.waveforms = this.waveforms.filter((wave) => wave.id !== id)
        this.emit()
    }

    updateWaveformSamples(id: string, samples: Samples): void {
        this.waveforms = this.waveforms.map((wave) =>
            wave.id === id ? { ...wave, samples } : wave,
        )
        this.applyLiveWave(id, samples)
        this.emit()
    }

    private applyLiveWave(id: string, samples: Samples): void {
        if (!this.ctx) return
        const wave = buildPeriodicWave(this.ctx, samples)
        this.voices.forEach((voice) => {
            const osc = voice.oscillators.get(id)
            if (osc) osc.setPeriodicWave(wave)
        })
    }

    setWaveformSemitones(id: string, semitones: number): void {
        this.waveforms = this.waveforms.map((wave) =>
            wave.id === id ? { ...wave, semitones } : wave,
        )
        this.emit()
    }

    setWaveformGain(id: string, gain: number): void {
        const clamped = Math.max(0, Math.min(gain, 1))
        this.waveforms = this.waveforms.map((wave) =>
            wave.id === id ? { ...wave, gain: clamped } : wave,
        )
        const count = Math.max(this.waveforms.length, 1)
        if (this.ctx) {
            const now = this.ctx.currentTime
            this.voices.forEach((voice) => {
                const node = voice.gains.get(id)
                if (node) node.gain.setTargetAtTime(clamped / count, now, 0.01)
            })
        }
        this.emit()
    }

    setWaveformType(id: string, type: Waveform['type']): void {
        this.waveforms = this.waveforms.map((wave) =>
            wave.id === id ? { ...wave, type } : wave,
        )
        this.emit()
    }

    setLane(target: ModTargetId, lane: ModLane): void {
        this.lanes = { ...this.lanes, [target]: lane }
        this.emit()
    }

    private stopAll(): void {
        if (this.ctx) {
            const now = this.ctx.currentTime
            this.voices.forEach((voice) => killVoice(voice, now))
        }
        this.voices.clear()
    }

    getPatch(): Patch {
        return clonePatch({
            bpm: this.bpm,
            waveforms: this.waveforms,
            lanes: this.lanes,
            filters: this.filters,
        })
    }

    setPatch(patch: Patch): void {
        const copy = clonePatch(patch)
        this.stopAll()
        this.bpm = copy.bpm
        this.waveforms = copy.waveforms
        this.lanes = copy.lanes
        this.filters = copy.filters
        this.syncWaveCounter()
        this.emit()
    }

    laneState(target: ModTargetId): EnvelopeState {
        if (!this.ctx) return { phase: 'idle', value: 0, progress: 0 }
        const lane = this.lanes[target]
        const now = this.ctx.currentTime
        if (lane.mode === 'lfo') {
            const ph = lfoPhase(now, this.bpm, lane.lfo.sync)
            return { phase: 'lfo', value: sampleAt(lane.lfo.shape, ph), progress: ph }
        }
        let best: EnvelopeState = { phase: 'idle', value: 0, progress: 0 }
        this.voices.forEach((voice) => {
            const state = envelopeStateOf(voice, lane.env, now)
            if (state.value >= best.value) best = state
        })
        return best
    }
}

export const createEngine = (): SynthEngine => new SynthEngine()
