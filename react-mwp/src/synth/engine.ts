import { createVoice, envelopeStateOf, releaseVoice, stopVoiceNow } from './voice'
import { createLane, lfoPhase } from './modulation'
import { clonePatch } from './presets'
import { buildPeriodicWave } from './wavetable'
import { clamp01, morph, sampleAt, waveTemplates } from './curve'
import { WAVE_RESOLUTION } from './types'
import type { Voice } from './voice'
import type { EnvelopeState, ModLane, ModTargetId, Patch, Samples, Waveform } from './types'

export type EngineListener = () => void

export class SynthEngine {
    ctx: AudioContext | null = null
    master: GainNode | null = null
    analyser: AnalyserNode | null = null
    bpm = 120
    waveforms: Waveform[] = [
        { id: 'w1', samples: waveTemplates.sine(WAVE_RESOLUTION), semitones: 0, gain: 0.8 },
    ]
    lanes: Record<ModTargetId, ModLane> = {
        amp: createLane('amp', 'env', true),
        morph: createLane('morph', 'lfo', false),
    }
    private voices = new Map<number, Voice>()
    private listeners = new Set<EngineListener>()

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
        this.ctx = ctx
        this.master = master
        this.analyser = analyser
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
        this.bpm = Math.max(20, Math.min(bpm, 300))
        this.emit()
    }

    morphViewSamples(): Samples | null {
        if (!this.ctx) return null
        if (this.waveforms.length < 2) return null
        const now = this.ctx.currentTime
        const lane = this.lanes.morph
        const active = this.voices.size > 0
        let value01 = 0
        if (active && lane.mode === 'lfo') {
            value01 = clamp01(sampleAt(lane.lfo.shape, lfoPhase(now, this.bpm, lane.lfo.sync)))
        }
        if (active && lane.mode === 'env') {
            let best = 0
            this.voices.forEach((voice) => {
                const v = envelopeStateOf(voice, lane.env, now).value
                if (v >= best) best = v
            })
            value01 = best
        }
        const pos = clamp01(value01 * lane.lfo.depth) * (this.waveforms.length - 1)
        return this.morphedSamples(pos)
    }

    morphedSamples(position: number): Samples {
        const k = this.waveforms.length
        if (k === 1) return this.waveforms[0].samples
        const clamped = Math.max(0, Math.min(position, k - 1))
        const i = Math.floor(clamped)
        const j = Math.min(i + 1, k - 1)
        const frac = clamped - i
        return morph(this.waveforms[i].samples, this.waveforms[j].samples, frac)
    }

    private laneValue(lane: ModLane, voice: Voice | null, now: number): number {
        if (lane.mode === 'lfo') {
            const v = sampleAt(lane.lfo.shape, lfoPhase(now, this.bpm, lane.lfo.sync))
            return clamp01(v)
        }
        if (!voice) return 0
        return envelopeStateOf(voice, lane.env, now).value
    }

    private morphPosition(voice: Voice, now: number): number {
        const lane = this.lanes.morph
        const v = this.laneValue(lane, voice, now) * lane.lfo.depth
        return clamp01(v) * (this.waveforms.length - 1)
    }

    noteOn(midi: number): void {
        const ctx = this.ensureContext()
        const existing = this.voices.get(midi)
        if (existing) stopVoiceNow(existing, ctx.currentTime)
        const morphActive = this.lanes.morph.active && this.waveforms.length > 1
        const initialMorph = morphActive ? this.morphedSamples(0) : null
        const voice = createVoice(
            ctx,
            this.master as GainNode,
            midi,
            this.waveforms,
            this.lanes.amp,
            morphActive,
            initialMorph,
            ctx.currentTime,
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
        const now = this.ctx.currentTime
        const ampLfo = this.lanes.amp.mode === 'lfo'
        this.voices.forEach((voice) => {
            if (voice.releaseTime !== null) return
            if (voice.morphOsc) {
                const pos = this.morphPosition(voice, now)
                voice.morphOsc.setPeriodicWave(buildPeriodicWave(this.ctx as AudioContext, this.morphedSamples(pos)))
            }
            if (ampLfo) {
                const shape = sampleAt(this.lanes.amp.lfo.shape, lfoPhase(now, this.bpm, this.lanes.amp.lfo.sync))
                const depth = this.lanes.amp.lfo.depth
                const g = 1 - depth + depth * shape
                voice.envGain.gain.setTargetAtTime(g, now, 0.008)
            }
        })
    }

    addWaveform(): string {
        const id = `w${this.waveforms.length + 1}-${Math.floor(this.now() * 1000)}`
        const prev = this.waveforms[this.waveforms.length - 1]
        this.waveforms = [
            ...this.waveforms,
            {
                id,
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

    setLane(target: ModTargetId, lane: ModLane): void {
        this.lanes = { ...this.lanes, [target]: lane }
        this.emit()
    }

    private stopAll(): void {
        const now = this.ctx ? this.ctx.currentTime : 0
        if (this.ctx) this.voices.forEach((voice) => stopVoiceNow(voice, now))
        this.voices.clear()
    }

    getPatch(): Patch {
        return clonePatch({ bpm: this.bpm, waveforms: this.waveforms, lanes: this.lanes })
    }

    setPatch(patch: Patch): void {
        const copy = clonePatch(patch)
        this.stopAll()
        this.bpm = copy.bpm
        this.waveforms = copy.waveforms
        this.lanes = copy.lanes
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
