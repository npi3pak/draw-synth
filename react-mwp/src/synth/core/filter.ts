import { clamp01, createSamples, morph, sampleAt } from './curve'
import { FILTER_RESOLUTION } from './types'
import type { FilterState, Samples } from './types'

export const FILTER_BANDS = 24

export const FILTER_RANGE_DB = 48

const FMIN = 30
const FMAX = 18000

export const bandFreq = (i: number): number =>
    FMIN * Math.pow(FMAX / FMIN, i / (FILTER_BANDS - 1))

const smoothstep = (a: number, b: number, x: number): number => {
    if (x <= a) return 0
    if (x >= b) return 1
    const t = (x - a) / (b - a)
    return t * t * (3 - 2 * t)
}

export const FILTER_SHAPE_PRESETS: { name: string; make: (n: number) => Samples }[] = [
    { name: 'MS-20 LP', make: (n) => createSamples(n, (t) => 1 - smoothstep(0.42, 0.72, t)) },
    { name: 'MS-20 HP', make: (n) => createSamples(n, (t) => smoothstep(0.28, 0.58, t)) },
    { name: 'BP', make: (n) => createSamples(n, (t) => clamp01(1 - Math.abs(t - 0.5) / 0.2)) },
    { name: 'notch', make: (n) => createSamples(n, (t) => clamp01(Math.abs(t - 0.5) / 0.18)) },
]

export const defaultFilter = (): FilterState => ({
    enabled: false,
    shapes: [FILTER_SHAPE_PRESETS[0].make(FILTER_RESOLUTION)],
    cutoff: 0.55,
})

export const filterCurveAt = (shapes: Samples[], position: number): Samples => {
    if (shapes.length <= 1) return shapes[0]
    const clamped = Math.max(0, Math.min(position, shapes.length - 1))
    const i = Math.floor(clamped)
    const j = Math.min(i + 1, shapes.length - 1)
    return morph(shapes[i], shapes[j], clamped - i)
}

export const shiftedCurveValue = (curve: Samples, x: number, cutoff: number): number =>
    sampleAt(curve, clamp01(x - (cutoff - 0.5) * 1.2))

export const responseGainsDb = (curve: Samples, cutoff: number): Float32Array => {
    const out = new Float32Array(FILTER_BANDS)
    let i = 0
    while (i < FILTER_BANDS) {
        const x = i / (FILTER_BANDS - 1)
        out[i] = (shiftedCurveValue(curve, x, cutoff) - 1) * FILTER_RANGE_DB
        i += 1
    }
    return out
}
