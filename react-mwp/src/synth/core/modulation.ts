import { createDefaultEnvelope } from './envelope'
import { createSamples, waveTemplates } from './curve'
import { LFO_RESOLUTION } from './types'
import type { LfoSync, ModLane, ModMode, ModTargetId, Samples } from './types'

export const LFO_SHAPE_PRESETS: { name: string; make: (n: number) => Samples }[] = [
    { name: 'sine', make: waveTemplates.sine },
    { name: 'triangle', make: waveTemplates.triangle },
    { name: 'ramp up', make: (n) => createSamples(n, (t) => t) },
    { name: 'ramp down', make: waveTemplates.saw },
    { name: 'square', make: waveTemplates.square },
    { name: 'pulse', make: (n) => createSamples(n, (t) => (t < 0.25 ? 1 : 0)) },
]

export const SYNC_BEATS: Record<LfoSync, number> = {
    '1/1': 4,
    '1/2': 2,
    '1/4': 1,
    '1/8': 0.5,
    '1/16': 0.25,
    '1/4T': (1 * 2) / 3,
    '1/8T': (0.5 * 2) / 3,
}

export const lfoRateHz = (bpm: number, sync: LfoSync): number =>
    bpm / 60 / SYNC_BEATS[sync]

export const lfoPhase = (now: number, bpm: number, sync: LfoSync): number => {
    const p = now * lfoRateHz(bpm, sync)
    return p - Math.floor(p)
}

const TAU = Math.PI * 2

const defaultLfoShape = (target: ModTargetId): Samples => {
    if (target === 'amp') return createSamples(LFO_RESOLUTION, (t) => 0.5 + 0.5 * Math.sin(t * TAU))
    return createSamples(LFO_RESOLUTION, (t) => (t < 0.5 ? t * 2 : 2 - t * 2))
}

export const createLane = (
    target: ModTargetId,
    mode: ModMode,
    active: boolean,
): ModLane => ({
    target,
    mode,
    active,
    env: createDefaultEnvelope(target),
    lfo: {
        shape: defaultLfoShape(target),
        sync: target === 'amp' ? '1/4' : '1/2',
        depth: 1,
    },
})
