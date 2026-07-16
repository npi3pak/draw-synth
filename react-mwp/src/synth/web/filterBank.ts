import { FILTER_BANDS, bandFreq, responseGainsDb } from '../core/filter'
import type { Samples } from '../core/types'

export class FilterBank {
    input: GainNode
    output: GainNode
    private bands: BiquadFilterNode[] = []

    constructor(ctx: AudioContext) {
        this.input = ctx.createGain()
        let node: AudioNode = this.input
        let i = 0
        while (i < FILTER_BANDS) {
            const bq = ctx.createBiquadFilter()
            bq.type = 'peaking'
            bq.frequency.value = bandFreq(i)
            bq.Q.value = 1.4
            bq.gain.value = 0
            node.connect(bq)
            node = bq
            this.bands.push(bq)
            i += 1
        }
        this.output = ctx.createGain()
        node.connect(this.output)
    }

    setResponse(curve: Samples, cutoff: number, now: number): void {
        const gains = responseGainsDb(curve, cutoff)
        let i = 0
        while (i < FILTER_BANDS) {
            this.bands[i].gain.setTargetAtTime(gains[i], now, 0.02)
            i += 1
        }
    }

    flat(now: number): void {
        let i = 0
        while (i < FILTER_BANDS) {
            this.bands[i].gain.setTargetAtTime(0, now, 0.03)
            i += 1
        }
    }
}
