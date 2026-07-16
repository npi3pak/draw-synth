import { createLane } from './modulation'
import { ENV_PRESETS } from './envelope'
import { waveTemplates } from './curve'
import { WAVE_RESOLUTION } from './types'
import type { Envelope, ModLane, Patch, Samples, Waveform } from './types'

export const cloneSamples = (s: Samples): Samples => new Float32Array(s)

export const cloneWave = (w: Waveform): Waveform => ({ ...w, samples: cloneSamples(w.samples) })

export const cloneEnv = (e: Envelope): Envelope => ({
    id: e.id,
    attack: { ms: e.attack.ms, samples: cloneSamples(e.attack.samples) },
    decay: { ms: e.decay.ms, samples: cloneSamples(e.decay.samples) },
    sustain: { level: e.sustain.level },
    release: { ms: e.release.ms, samples: cloneSamples(e.release.samples) },
})

export const cloneLane = (l: ModLane): ModLane => ({
    target: l.target,
    mode: l.mode,
    active: l.active,
    env: cloneEnv(l.env),
    lfo: { shape: cloneSamples(l.lfo.shape), sync: l.lfo.sync, depth: l.lfo.depth },
})

export const clonePatch = (p: Patch): Patch => ({
    bpm: p.bpm,
    waveforms: p.waveforms.map(cloneWave),
    lanes: { amp: cloneLane(p.lanes.amp), morph: cloneLane(p.lanes.morph) },
})

const wave = (
    id: string,
    make: (n: number) => Samples,
    semitones = 0,
    gain = 0.8,
): Waveform => ({ id, samples: make(WAVE_RESOLUTION), semitones, gain })

const ampEnvLane = (env: Envelope): ModLane => {
    const lane = createLane('amp', 'env', true)
    lane.env = env
    return lane
}

export const PRESET_BUILDERS: { name: string; build: () => Patch }[] = [
    {
        name: 'INIT',
        build: () => ({
            bpm: 120,
            waveforms: [wave('w1', waveTemplates.sine)],
            lanes: { amp: createLane('amp', 'env', true), morph: createLane('morph', 'lfo', false) },
        }),
    },
    {
        name: '808 BASS',
        build: () => {
            const env = ENV_PRESETS.kick('amp')
            env.decay.ms = 650
            return {
                bpm: 120,
                waveforms: [wave('w1', waveTemplates.tr808, -12, 0.95)],
                lanes: { amp: ampEnvLane(env), morph: createLane('morph', 'lfo', false) },
            }
        },
    },
    {
        name: 'PLUCK',
        build: () => ({
            bpm: 120,
            waveforms: [wave('w1', waveTemplates.saw, 0, 0.7)],
            lanes: { amp: ampEnvLane(ENV_PRESETS.pluck('amp')), morph: createLane('morph', 'lfo', false) },
        }),
    },
    {
        name: 'PAD',
        build: () => ({
            bpm: 120,
            waveforms: [wave('w1', waveTemplates.sine), wave('w2', waveTemplates.triangle, 12, 0.6)],
            lanes: { amp: ampEnvLane(ENV_PRESETS.pad('amp')), morph: createLane('morph', 'lfo', false) },
        }),
    },
    {
        name: 'MORPH LEAD',
        build: () => {
            const morph = createLane('morph', 'lfo', true)
            morph.lfo.sync = '1/4'
            return {
                bpm: 120,
                waveforms: [wave('w1', waveTemplates.saw), wave('w2', waveTemplates.square)],
                lanes: { amp: createLane('amp', 'env', true), morph },
            }
        },
    },
    {
        name: 'KICK',
        build: () => ({
            bpm: 120,
            waveforms: [wave('w1', waveTemplates.tr808, -12, 0.95)],
            lanes: { amp: ampEnvLane(ENV_PRESETS.kick('amp')), morph: createLane('morph', 'lfo', false) },
        }),
    },
]
