import type { Samples } from './types'

export const createSamples = (n: number, fn: (t: number) => number): Samples => {
    const out = new Float32Array(n)
    let i = 0
    while (i < n) {
        out[i] = clamp01(fn(n === 1 ? 0 : i / (n - 1)))
        i += 1
    }
    return out
}

export const createCycle = (n: number, fn: (t: number) => number): Samples => {
    const out = new Float32Array(n)
    let i = 0
    while (i < n) {
        out[i] = clamp01(fn(i / n))
        i += 1
    }
    return out
}

export const clamp01 = (v: number): number => {
    if (v < 0) return 0
    if (v > 1) return 1
    return v
}

export const sampleAt = (samples: Samples, t: number): number => {
    const n = samples.length
    if (n === 0) return 0
    if (n === 1) return samples[0]
    const x = clamp01(t) * (n - 1)
    const i0 = Math.floor(x)
    const i1 = Math.min(i0 + 1, n - 1)
    const frac = x - i0
    return samples[i0] * (1 - frac) + samples[i1] * frac
}

export const morph = (a: Samples, b: Samples, t: number): Samples => {
    const n = Math.max(a.length, b.length)
    const out = new Float32Array(n)
    let i = 0
    while (i < n) {
        const av = sampleAt(a, n === 1 ? 0 : i / (n - 1))
        const bv = sampleAt(b, n === 1 ? 0 : i / (n - 1))
        out[i] = av * (1 - t) + bv * t
        i += 1
    }
    return out
}

export const paintLine = (
    samples: Samples,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
): Samples => {
    const n = samples.length
    const out = new Float32Array(samples)
    const clampedX0 = clamp01(x0)
    const clampedX1 = clamp01(x1)
    const a = Math.min(clampedX0, clampedX1)
    const b = Math.max(clampedX0, clampedX1)
    const ya = clampedX0 <= clampedX1 ? y0 : y1
    const yb = clampedX0 <= clampedX1 ? y1 : y0
    const ia = Math.round(a * (n - 1))
    const ib = Math.round(b * (n - 1))
    if (ia === ib) {
        out[ia] = clamp01(y1)
        return out
    }
    let i = ia
    while (i <= ib) {
        const frac = (i - ia) / (ib - ia)
        out[i] = clamp01(ya * (1 - frac) + yb * frac)
        i += 1
    }
    return out
}

export const toBipolar = (samples: Samples): Float32Array => {
    const out = new Float32Array(samples.length)
    let i = 0
    while (i < samples.length) {
        out[i] = samples[i] * 2 - 1
        i += 1
    }
    return out
}

const TAU = Math.PI * 2

export const waveTemplates = {
    sine: (n: number): Samples => createCycle(n, (t) => 0.5 + 0.5 * Math.sin(t * TAU)),
    saw: (n: number): Samples => createCycle(n, (t) => 1 - t),
    square: (n: number): Samples => createCycle(n, (t) => (t < 0.5 ? 1 : 0)),
    triangle: (n: number): Samples =>
        createCycle(n, (t) => (t < 0.5 ? t * 2 : 2 - t * 2)),
    tr808: (n: number): Samples =>
        createCycle(n, (t) => {
            const k = 2.4
            return 0.5 + (0.5 * Math.tanh(k * Math.sin(t * TAU))) / Math.tanh(k)
        }),
}

export const stageTemplates = {
    rise: (n: number): Samples => createSamples(n, (t) => t),
    fall: (n: number): Samples => createSamples(n, (t) => 1 - t),
    expFall: (n: number): Samples => createSamples(n, (t) => Math.pow(1 - t, 2.2)),
    expRise: (n: number): Samples => createSamples(n, (t) => 1 - Math.pow(1 - t, 2.2)),
}
