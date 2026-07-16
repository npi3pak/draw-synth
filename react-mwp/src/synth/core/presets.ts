import { createLane } from './modulation'
import { ENV_PRESETS } from './envelope'
import { defaultFilter } from './filter'
import { waveTemplates } from './curve'
import { WAVE_RESOLUTION } from './types'
import type { Envelope, FilterId, FilterState, ModLane, ModTargetId, Patch, Samples, Waveform } from './types'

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

export const cloneFilter = (f: FilterState): FilterState => ({
    enabled: f.enabled,
    shapes: f.shapes.map(cloneSamples),
    cutoff: f.cutoff,
})

const cloneLanes = (lanes: Record<ModTargetId, ModLane>): Record<ModTargetId, ModLane> => ({
    amp: cloneLane(lanes.amp),
    morph: cloneLane(lanes.morph),
    filterMorph: cloneLane(lanes.filterMorph),
    filter1: cloneLane(lanes.filter1),
    filter2: cloneLane(lanes.filter2),
})

export const clonePatch = (p: Patch): Patch => ({
    bpm: p.bpm,
    waveforms: p.waveforms.map(cloneWave),
    lanes: cloneLanes(p.lanes),
    filters: { f1: cloneFilter(p.filters.f1), f2: cloneFilter(p.filters.f2) },
})

const wave = (
    id: string,
    make: (n: number) => Samples,
    semitones = 0,
    gain = 0.8,
): Waveform => ({ id, type: 'osc', samples: make(WAVE_RESOLUTION), semitones, gain })

const baseLanes = (over?: Partial<Record<ModTargetId, ModLane>>): Record<ModTargetId, ModLane> => ({
    amp: createLane('amp', 'env', true),
    morph: createLane('morph', 'lfo', false),
    filterMorph: createLane('filterMorph', 'lfo', false),
    filter1: createLane('filter1', 'lfo', false),
    filter2: createLane('filter2', 'lfo', false),
    ...over,
})

const baseFilters = (): Record<FilterId, FilterState> => ({ f1: defaultFilter(), f2: defaultFilter() })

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
            lanes: baseLanes(),
            filters: baseFilters(),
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
                lanes: baseLanes({ amp: ampEnvLane(env) }),
                filters: baseFilters(),
            }
        },
    },
    {
        name: 'PLUCK',
        build: () => ({
            bpm: 120,
            waveforms: [wave('w1', waveTemplates.saw, 0, 0.7)],
            lanes: baseLanes({ amp: ampEnvLane(ENV_PRESETS.pluck('amp')) }),
            filters: baseFilters(),
        }),
    },
    {
        name: 'PAD',
        build: () => ({
            bpm: 120,
            waveforms: [wave('w1', waveTemplates.sine), wave('w2', waveTemplates.triangle, 12, 0.6)],
            lanes: baseLanes({ amp: ampEnvLane(ENV_PRESETS.pad('amp')) }),
            filters: baseFilters(),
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
                lanes: baseLanes({ morph }),
                filters: baseFilters(),
            }
        },
    },
    {
        name: 'KICK',
        build: () => ({
            bpm: 120,
            waveforms: [wave('w1', waveTemplates.tr808, -12, 0.95)],
            lanes: baseLanes({ amp: ampEnvLane(ENV_PRESETS.kick('amp')) }),
            filters: baseFilters(),
        }),
    },
]
