import { sampleAt, stageTemplates } from './curve'
import { STAGE_RESOLUTION } from './types'
import type { Envelope, EnvelopeState } from './types'

export const createDefaultEnvelope = (id: string): Envelope => ({
    id,
    attack: { ms: 120, samples: stageTemplates.expRise(STAGE_RESOLUTION) },
    decay: { ms: 260, samples: stageTemplates.expFall(STAGE_RESOLUTION) },
    sustain: { level: 0.6 },
    release: { ms: 400, samples: stageTemplates.expFall(STAGE_RESOLUTION) },
})

export const ENV_PRESETS: Record<string, (id: string) => Envelope> = {
    kick: (id) => ({
        id,
        attack: { ms: 2, samples: stageTemplates.rise(STAGE_RESOLUTION) },
        decay: { ms: 280, samples: stageTemplates.expFall(STAGE_RESOLUTION) },
        sustain: { level: 0 },
        release: { ms: 60, samples: stageTemplates.expFall(STAGE_RESOLUTION) },
    }),
    pluck: (id) => ({
        id,
        attack: { ms: 3, samples: stageTemplates.rise(STAGE_RESOLUTION) },
        decay: { ms: 200, samples: stageTemplates.expFall(STAGE_RESOLUTION) },
        sustain: { level: 0.05 },
        release: { ms: 160, samples: stageTemplates.expFall(STAGE_RESOLUTION) },
    }),
    pad: (id) => ({
        id,
        attack: { ms: 700, samples: stageTemplates.expRise(STAGE_RESOLUTION) },
        decay: { ms: 500, samples: stageTemplates.fall(STAGE_RESOLUTION) },
        sustain: { level: 0.85 },
        release: { ms: 900, samples: stageTemplates.expFall(STAGE_RESOLUTION) },
    }),
}

export const attackValue = (env: Envelope, phase: number): number =>
    sampleAt(env.attack.samples, phase)

export const decayValue = (env: Envelope, phase: number): number => {
    const s = env.sustain.level
    return s + (1 - s) * sampleAt(env.decay.samples, phase)
}

export const releaseValue = (env: Envelope, phase: number, startLevel: number): number =>
    startLevel * sampleAt(env.release.samples, phase)

export const buildAttackDecayCurve = (env: Envelope, steps: number): Float32Array => {
    const a = env.attack.ms
    const d = env.decay.ms
    const total = Math.max(a + d, 1)
    const out = new Float32Array(steps)
    let i = 0
    while (i < steps) {
        const ms = (i / (steps - 1)) * total
        if (ms < a) out[i] = attackValue(env, a === 0 ? 1 : ms / a)
        if (ms >= a) out[i] = decayValue(env, d === 0 ? 1 : (ms - a) / d)
        i += 1
    }
    return out
}

export const buildReleaseCurve = (
    env: Envelope,
    startLevel: number,
    steps: number,
): Float32Array => {
    const out = new Float32Array(steps)
    let i = 0
    while (i < steps) {
        out[i] = releaseValue(env, i / (steps - 1), startLevel)
        i += 1
    }
    return out
}

export const envelopeStateAt = (
    env: Envelope,
    elapsedSec: number,
    releaseElapsedSec: number | null,
    releaseLevel: number,
): EnvelopeState => {
    const a = env.attack.ms / 1000
    const d = env.decay.ms / 1000
    const r = env.release.ms / 1000
    if (releaseElapsedSec !== null) {
        if (releaseElapsedSec >= r) return { phase: 'idle', value: 0, progress: 1 }
        const p = r === 0 ? 1 : releaseElapsedSec / r
        return { phase: 'release', value: releaseValue(env, p, releaseLevel), progress: p }
    }
    if (elapsedSec < a) {
        const p = a === 0 ? 1 : elapsedSec / a
        return { phase: 'attack', value: attackValue(env, p), progress: p }
    }
    if (elapsedSec < a + d) {
        const p = d === 0 ? 1 : (elapsedSec - a) / d
        return { phase: 'decay', value: decayValue(env, p), progress: p }
    }
    return { phase: 'sustain', value: env.sustain.level, progress: 0 }
}
