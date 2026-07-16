import { toBipolar } from './curve'
import { MAX_HARMONICS } from './limits'
import type { Samples } from './types'

export type Harmonics = { real: Float32Array; imag: Float32Array }

export const computeHarmonics = (samples: Samples, maxHarmonics = MAX_HARMONICS): Harmonics => {
    const signal = toBipolar(samples)
    const n = signal.length
    const harmonics = Math.min(Math.floor(n / 2), maxHarmonics)
    const cosT = new Float32Array(n)
    const sinT = new Float32Array(n)
    let j = 0
    while (j < n) {
        const phase = (Math.PI * 2 * j) / n
        cosT[j] = Math.cos(phase)
        sinT[j] = Math.sin(phase)
        j += 1
    }
    const real = new Float32Array(harmonics + 1)
    const imag = new Float32Array(harmonics + 1)
    let k = 1
    while (k <= harmonics) {
        let re = 0
        let im = 0
        let i = 0
        while (i < n) {
            const idx = (k * i) % n
            re += signal[i] * cosT[idx]
            im += signal[i] * sinT[idx]
            i += 1
        }
        real[k] = (2 / n) * re
        imag[k] = (2 / n) * im
        k += 1
    }
    return { real, imag }
}
