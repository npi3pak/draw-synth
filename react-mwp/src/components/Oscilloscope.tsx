import { useEffect } from 'react'
import { useCanvas } from './useCanvas'
import type { SynthEngine } from '../synth/engine'

type Props = {
    engine: SynthEngine
}

export const Oscilloscope = ({ engine }: Props) => {
    const { wrapRef, canvasRef, size } = useCanvas()

    useEffect(() => {
        let raf = 0
        const buffer = new Float32Array(2048)
        const render = () => {
            const canvas = canvasRef.current
            const analyser = engine.getAnalyser()
            if (canvas && analyser && size.w > 0) {
                const ctx = canvas.getContext('2d')
                if (ctx) {
                    const { w, h } = size
                    ctx.clearRect(0, 0, w, h)
                    analyser.getFloatTimeDomainData(buffer)
                    ctx.strokeStyle = '#ffffff08'
                    ctx.beginPath()
                    ctx.moveTo(0, h / 2)
                    ctx.lineTo(w, h / 2)
                    ctx.stroke()
                    ctx.beginPath()
                    let i = 0
                    while (i < w) {
                        const idx = Math.floor((i / w) * buffer.length)
                        const y = h / 2 - buffer[idx] * (h / 2) * 0.9
                        if (i === 0) ctx.moveTo(0, y)
                        if (i > 0) ctx.lineTo(i, y)
                        i += 1
                    }
                    ctx.strokeStyle = '#e83535'
                    ctx.lineWidth = 1.5
                    ctx.shadowBlur = 10
                    ctx.shadowColor = '#e83535'
                    ctx.stroke()
                    ctx.shadowBlur = 0
                }
            }
            raf = requestAnimationFrame(render)
        }
        raf = requestAnimationFrame(render)
        return () => cancelAnimationFrame(raf)
    }, [engine, size, canvasRef])

    return (
        <div ref={wrapRef} className="relative h-16 border-y border-panel-line bg-void/60">
            <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
            <span className="absolute left-3 top-1 font-display text-[10px] uppercase tracking-[0.2em] text-muted">
                scope
            </span>
        </div>
    )
}
