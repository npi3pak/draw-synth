export type Samples = Float32Array

export type Waveform = {
    id: string
    samples: Samples
    semitones: number
    gain: number
}

export type EnvelopeStageName = 'attack' | 'decay' | 'sustain' | 'release'

export type Envelope = {
    id: string
    attack: { ms: number; samples: Samples }
    decay: { ms: number; samples: Samples }
    sustain: { level: number }
    release: { ms: number; samples: Samples }
}

export type EnvelopePhase = EnvelopeStageName | 'idle' | 'lfo'

export type EnvelopeState = {
    phase: EnvelopePhase
    value: number
    progress: number
}

export type ModMode = 'env' | 'lfo'

export type ModTargetId = 'amp' | 'morph'

export const LFO_SYNCS = ['1/1', '1/2', '1/4', '1/8', '1/16', '1/4T', '1/8T'] as const

export type LfoSync = (typeof LFO_SYNCS)[number]

export type LfoConfig = {
    shape: Samples
    sync: LfoSync
    depth: number
}

export type ModLane = {
    target: ModTargetId
    mode: ModMode
    active: boolean
    env: Envelope
    lfo: LfoConfig
}

export type Patch = {
    bpm: number
    waveforms: Waveform[]
    lanes: Record<ModTargetId, ModLane>
}

export const WAVE_RESOLUTION = 512

export const STAGE_RESOLUTION = 256

export const LFO_RESOLUTION = 256
