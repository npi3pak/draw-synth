import { computeHarmonics } from '../core/wavetable'
import type { Samples } from '../core/types'

export const buildPeriodicWave = (ctx: AudioContext, samples: Samples): PeriodicWave => {
    const h = computeHarmonics(samples)
    return ctx.createPeriodicWave(h.real, h.imag, { disableNormalization: false })
}
