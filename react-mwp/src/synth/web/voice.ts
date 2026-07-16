import { buildAttackDecayCurve, buildReleaseCurve, envelopeStateAt } from '../core/envelope'
import { midiToFreq } from '../core/notes'
import { buildPeriodicWave } from './periodicWave'
import type { Envelope, EnvelopeState, ModLane, Samples, Waveform } from '../core/types'

export type Voice = {
    midi: number
    startTime: number
    releaseTime: number | null
    releaseLevel: number
    ampMode: 'env' | 'lfo'
    lastMorphPos: number
    envGain: GainNode
    oscillators: Map<string, OscillatorNode>
    gains: Map<string, GainNode>
    noises: Map<string, AudioBufferSourceNode>
    morphOsc: OscillatorNode | null
}

const CURVE_STEPS = 128

const openAmp = (envGain: GainNode, ampLane: ModLane, now: number): void => {
    if (ampLane.mode === 'lfo') {
        envGain.gain.setValueAtTime(0, now)
        envGain.gain.linearRampToValueAtTime(0.0001, now + 0.005)
        return
    }
    const adCurve = buildAttackDecayCurve(ampLane.env, CURVE_STEPS)
    const adSec = Math.max((ampLane.env.attack.ms + ampLane.env.decay.ms) / 1000, 0.001)
    envGain.gain.setValueAtTime(0, now)
    envGain.gain.setValueCurveAtTime(adCurve, now, adSec)
}

export const createVoice = (
    ctx: AudioContext,
    destination: AudioNode,
    midi: number,
    waveforms: Waveform[],
    noiseBuffer: AudioBuffer | null,
    ampLane: ModLane,
    morphActive: boolean,
    morphSamples: Samples | null,
    now: number,
): Voice => {
    const envGain = ctx.createGain()
    envGain.connect(destination)
    const freq = midiToFreq(midi)
    const count = Math.max(waveforms.length, 1)
    const oscillators = new Map<string, OscillatorNode>()
    const gains = new Map<string, GainNode>()
    const noises = new Map<string, AudioBufferSourceNode>()
    let morphOsc: OscillatorNode | null = null

    const oscWaves = waveforms.filter((w) => w.type === 'osc')
    const noiseWaves = waveforms.filter((w) => w.type === 'noise')

    noiseWaves.forEach((wave) => {
        if (!noiseBuffer) return
        const src = ctx.createBufferSource()
        src.buffer = noiseBuffer
        src.loop = true
        const gain = ctx.createGain()
        gain.gain.setValueAtTime(wave.gain / count, now)
        src.connect(gain)
        gain.connect(envGain)
        src.start(now)
        noises.set(wave.id, src)
        gains.set(wave.id, gain)
    })

    if (morphActive && oscWaves.length > 1 && morphSamples) {
        const osc = ctx.createOscillator()
        osc.setPeriodicWave(buildPeriodicWave(ctx, morphSamples))
        osc.frequency.setValueAtTime(freq, now)
        osc.detune.setValueAtTime(oscWaves[0].semitones * 100, now)
        osc.connect(envGain)
        osc.start(now)
        morphOsc = osc
    }

    if (!morphOsc) {
        oscWaves.forEach((wave) => {
            const osc = ctx.createOscillator()
            osc.setPeriodicWave(buildPeriodicWave(ctx, wave.samples))
            osc.frequency.setValueAtTime(freq, now)
            osc.detune.setValueAtTime(wave.semitones * 100, now)
            const gain = ctx.createGain()
            gain.gain.setValueAtTime(wave.gain / count, now)
            osc.connect(gain)
            gain.connect(envGain)
            osc.start(now)
            oscillators.set(wave.id, osc)
            gains.set(wave.id, gain)
        })
    }

    openAmp(envGain, ampLane, now)

    return {
        midi,
        startTime: now,
        releaseTime: null,
        releaseLevel: ampLane.env.sustain.level,
        ampMode: ampLane.mode,
        lastMorphPos: -1,
        envGain,
        oscillators,
        gains,
        noises,
        morphOsc,
    }
}

export const envelopeStateOf = (voice: Voice, env: Envelope, now: number): EnvelopeState => {
    const elapsed = now - voice.startTime
    if (voice.releaseTime === null) return envelopeStateAt(env, elapsed, null, voice.releaseLevel)
    return envelopeStateAt(env, elapsed, now - voice.releaseTime, voice.releaseLevel)
}

const allSources = (voice: Voice): AudioScheduledSourceNode[] => {
    const sources: AudioScheduledSourceNode[] = []
    if (voice.morphOsc) sources.push(voice.morphOsc)
    voice.oscillators.forEach((osc) => sources.push(osc))
    voice.noises.forEach((src) => sources.push(src))
    return sources
}

export const releaseVoice = (voice: Voice, ampLane: ModLane, now: number): number => {
    if (ampLane.mode === 'lfo') {
        const current = voice.envGain.gain.value
        voice.releaseTime = now
        voice.envGain.gain.cancelScheduledValues(now)
        voice.envGain.gain.setValueAtTime(current, now)
        voice.envGain.gain.linearRampToValueAtTime(0, now + 0.04)
        const stopAt = now + 0.06
        allSources(voice).forEach((src) => src.stop(stopAt))
        return stopAt
    }
    const startLevel = envelopeStateOf(voice, ampLane.env, now).value
    voice.releaseTime = now
    voice.releaseLevel = startLevel
    const relSec = Math.max(ampLane.env.release.ms / 1000, 0.001)
    const relCurve = buildReleaseCurve(ampLane.env, startLevel, CURVE_STEPS)
    voice.envGain.gain.cancelScheduledValues(now)
    voice.envGain.gain.setValueAtTime(startLevel, now)
    voice.envGain.gain.setValueCurveAtTime(relCurve, now, relSec)
    const stopAt = now + relSec + 0.02
    allSources(voice).forEach((src) => src.stop(stopAt))
    return stopAt
}

export const killVoice = (voice: Voice, now: number): void => {
    voice.envGain.gain.cancelScheduledValues(now)
    voice.envGain.gain.setTargetAtTime(0, now, 0.005)
    allSources(voice).forEach((src) => src.stop(now + 0.03))
}
