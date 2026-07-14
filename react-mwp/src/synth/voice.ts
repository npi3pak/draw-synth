import { buildAttackDecayCurve, buildReleaseCurve, envelopeStateAt } from './envelope'
import { buildPeriodicWave } from './wavetable'
import { midiToFreq } from './notes'
import type { Envelope, EnvelopeState, ModLane, Samples, Waveform } from './types'

export type Voice = {
    midi: number
    startTime: number
    releaseTime: number | null
    releaseLevel: number
    ampMode: 'env' | 'lfo'
    envGain: GainNode
    oscillators: Map<string, OscillatorNode>
    gains: Map<string, GainNode>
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
    ampLane: ModLane,
    morphActive: boolean,
    morphSamples: Samples | null,
    now: number,
): Voice => {
    const envGain = ctx.createGain()
    envGain.connect(destination)
    const freq = midiToFreq(midi)
    const oscillators = new Map<string, OscillatorNode>()
    const gains = new Map<string, GainNode>()
    let morphOsc: OscillatorNode | null = null

    if (morphActive && waveforms.length > 1 && morphSamples) {
        const osc = ctx.createOscillator()
        osc.setPeriodicWave(buildPeriodicWave(ctx, morphSamples))
        osc.frequency.setValueAtTime(freq, now)
        osc.detune.setValueAtTime(waveforms[0].semitones * 100, now)
        osc.connect(envGain)
        osc.start(now)
        morphOsc = osc
    }

    if (!morphOsc) {
        waveforms.forEach((wave) => {
            const osc = ctx.createOscillator()
            osc.setPeriodicWave(buildPeriodicWave(ctx, wave.samples))
            osc.frequency.setValueAtTime(freq, now)
            osc.detune.setValueAtTime(wave.semitones * 100, now)
            const gain = ctx.createGain()
            gain.gain.setValueAtTime(wave.gain / Math.max(waveforms.length, 1), now)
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
        envGain,
        oscillators,
        gains,
        morphOsc,
    }
}

export const envelopeStateOf = (voice: Voice, env: Envelope, now: number): EnvelopeState => {
    const elapsed = now - voice.startTime
    if (voice.releaseTime === null) return envelopeStateAt(env, elapsed, null, voice.releaseLevel)
    return envelopeStateAt(env, elapsed, now - voice.releaseTime, voice.releaseLevel)
}

const allOscillators = (voice: Voice): OscillatorNode[] => {
    if (voice.morphOsc) return [voice.morphOsc]
    return Array.from(voice.oscillators.values())
}

export const releaseVoice = (voice: Voice, ampLane: ModLane, now: number): number => {
    if (ampLane.mode === 'lfo') {
        const current = voice.envGain.gain.value
        voice.releaseTime = now
        voice.envGain.gain.cancelScheduledValues(now)
        voice.envGain.gain.setValueAtTime(current, now)
        voice.envGain.gain.linearRampToValueAtTime(0, now + 0.04)
        const stopAt = now + 0.06
        allOscillators(voice).forEach((osc) => osc.stop(stopAt))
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
    allOscillators(voice).forEach((osc) => osc.stop(stopAt))
    return stopAt
}

export const stopVoiceNow = (voice: Voice, now: number): void => {
    allOscillators(voice).forEach((osc) => osc.stop(now))
    voice.envGain.gain.cancelScheduledValues(now)
    voice.envGain.gain.setValueAtTime(0, now)
}
