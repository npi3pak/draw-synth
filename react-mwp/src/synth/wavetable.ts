import { toBipolar } from './curve'
import type { Samples } from './types'

export const buildPeriodicWave = (ctx: AudioContext, samples: Samples): PeriodicWave => {
    const signal = toBipolar(samples)
    const n = signal.length
    const harmonics = Math.floor(n / 2)
    const real = new Float32Array(harmonics + 1)
    const imag = new Float32Array(harmonics + 1)
    let k = 1
    while (k <= harmonics) {
        let re = 0
        let im = 0
        let idx = 0
        while (idx < n) {
            const phase = (Math.PI * 2 * k * idx) / n
            re += signal[idx] * Math.cos(phase)
            im += signal[idx] * Math.sin(phase)
            idx += 1
        }
        real[k] = (2 / n) * re
        imag[k] = (2 / n) * im
        k += 1
    }
    return ctx.createPeriodicWave(real, imag, { disableNormalization: false })
}
