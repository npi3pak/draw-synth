import { useEffect, useRef, useState } from 'react'
import { useCanvas, pointerNorm } from './useCanvas'
import { createSamples, paintLine, sampleAt, waveTemplates } from '../synth/curve'
import { WAVE_RESOLUTION } from '../synth/types'
import type { Samples, Waveform } from '../synth/types'

type Props = {
    waveforms: Waveform[]
    onUpdate: (id: string, samples: Samples) => void
    onAdd: () => void
    onRemove: (id: string) => void
    onSemitones: (id: string, semitones: number) => void
}

const ACCENT = '#56b6c2'
const MUTED = '#8b93a1'

type Tool = 'draw' | 'erase'

export const WavePanel = ({ waveforms, onUpdate, onAdd, onRemove, onSemitones }: Props) => {
    const { wrapRef, canvasRef, size } = useCanvas()
    const [selectedId, setSelectedId] = useState(waveforms[0].id)
    const [tool, setTool] = useState<Tool>('draw')
    const lastRef = useRef<{ x: number; y: number } | null>(null)
    const drawingRef = useRef(false)

    const selected = waveforms.find((w) => w.id === selectedId) ?? waveforms[0]

    useEffect(() => {
        if (!waveforms.some((w) => w.id === selectedId)) setSelectedId(waveforms[0].id)
    }, [waveforms, selectedId])

    useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas || size.w === 0) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        const { w, h } = size
        ctx.clearRect(0, 0, w, h)

        ctx.strokeStyle = '#ffffff0c'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(0, h / 2)
        ctx.lineTo(w, h / 2)
        ctx.stroke()

        const template = waveTemplates.sine(WAVE_RESOLUTION)
        drawWave(ctx, template, w, h, '#262a33', 'template')

        waveforms.forEach((wave) => {
            if (wave.id === selectedId) return
            drawWave(ctx, wave.samples, w, h, MUTED, 'muted')
        })
        drawWave(ctx, selected.samples, w, h, ACCENT, 'active')
    }, [waveforms, size, selectedId, selected, canvasRef])

    const paint = (e: React.PointerEvent) => {
        const canvas = canvasRef.current
        if (!canvas) return
        const p = pointerNorm(canvas, e, size.w, size.h)
        const value = tool === 'erase' ? 0.5 : 1 - p.y
        const prev = lastRef.current ?? { x: p.x, y: value }
        const next = paintLine(selected.samples, prev.x, prev.y, p.x, value)
        lastRef.current = { x: p.x, y: value }
        onUpdate(selected.id, next)
    }

    const onDown = (e: React.PointerEvent) => {
        drawingRef.current = true
        lastRef.current = null
        ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
        paint(e)
    }
    const onMove = (e: React.PointerEvent) => {
        if (!drawingRef.current) return
        paint(e)
    }
    const onUp = () => {
        drawingRef.current = false
        lastRef.current = null
    }

    const clear = () => onUpdate(selected.id, createSamples(WAVE_RESOLUTION, () => 0.5))
    const resetSine = () => onUpdate(selected.id, waveTemplates.sine(WAVE_RESOLUTION))

    return (
        <section className="flex flex-col h-full">
            <header className="flex items-center gap-2 px-3 py-2 border-b border-panel-line">
                <span className="text-[11px] uppercase tracking-[0.2em] text-muted">Wave</span>
                <div className="flex gap-1 ml-2 overflow-x-auto">
                    {waveforms.map((wave, i) => (
                        <button
                            key={wave.id}
                            onClick={() => setSelectedId(wave.id)}
                            className="px-2 py-0.5 rounded text-xs font-mono border transition-colors"
                            style={{
                                borderColor: wave.id === selectedId ? ACCENT : '#1f232b',
                                color: wave.id === selectedId ? ACCENT : MUTED,
                            }}
                        >
                            {i + 1}
                        </button>
                    ))}
                </div>
                <button
                    onClick={onAdd}
                    className="ml-auto w-6 h-6 rounded border border-panel-line text-slate-300 hover:border-slate-400 hover:text-white leading-none"
                >
                    +
                </button>
            </header>

            <div className="flex items-center gap-2 px-3 py-1.5 text-xs border-b border-panel-line">
                <button
                    onClick={() => setTool('draw')}
                    className="px-2 py-0.5 rounded border transition-colors"
                    style={{
                        borderColor: tool === 'draw' ? ACCENT : '#1f232b',
                        color: tool === 'draw' ? ACCENT : MUTED,
                    }}
                >
                    draw
                </button>
                <button
                    onClick={() => setTool('erase')}
                    className="px-2 py-0.5 rounded border transition-colors"
                    style={{
                        borderColor: tool === 'erase' ? ACCENT : '#1f232b',
                        color: tool === 'erase' ? ACCENT : MUTED,
                    }}
                >
                    erase
                </button>
                <button
                    onClick={clear}
                    className="px-2 py-0.5 rounded border border-panel-line text-muted hover:text-white hover:border-slate-400"
                >
                    clear
                </button>
                <button
                    onClick={resetSine}
                    className="px-2 py-0.5 rounded border border-panel-line text-muted hover:text-white hover:border-slate-400"
                >
                    sine
                </button>

                <span className="ml-auto flex items-center gap-2">
                    <span className="text-slate-500">pitch</span>
                    <button
                        onClick={() => onSemitones(selected.id, selected.semitones - 1)}
                        className="w-6 h-6 rounded border border-panel-line hover:border-slate-400"
                    >
                        −
                    </button>
                    <span className="font-mono w-12 text-center text-slate-300">
                        {selected.semitones > 0 ? `+${selected.semitones}` : selected.semitones} st
                    </span>
                    <button
                        onClick={() => onSemitones(selected.id, selected.semitones + 1)}
                        className="w-6 h-6 rounded border border-panel-line hover:border-slate-400"
                    >
                        +
                    </button>
                    {waveforms.length > 1 && (
                        <button
                            onClick={() => onRemove(selected.id)}
                            className="text-slate-500 hover:text-slate-200"
                        >
                            remove
                        </button>
                    )}
                </span>
            </div>

            <div ref={wrapRef} className="flex-1 relative">
                <canvas
                    ref={canvasRef}
                    className="absolute inset-0 w-full h-full cursor-crosshair"
                    onPointerDown={onDown}
                    onPointerMove={onMove}
                    onPointerUp={onUp}
                    onPointerLeave={onUp}
                />
            </div>
        </section>
    )
}

const drawWave = (
    ctx: CanvasRenderingContext2D,
    samples: Samples,
    w: number,
    h: number,
    color: string,
    kind: 'template' | 'muted' | 'active',
) => {
    ctx.beginPath()
    const steps = Math.max(w, 2)
    let i = 0
    while (i <= steps) {
        const t = i / steps
        const y = (1 - sampleAt(samples, t)) * h
        if (i === 0) ctx.moveTo(0, y)
        if (i > 0) ctx.lineTo(t * w, y)
        i += 1
    }
    ctx.strokeStyle = color
    ctx.lineWidth = kind === 'active' ? 2.5 : 1.5
    ctx.globalAlpha = kind === 'template' ? 0.7 : kind === 'muted' ? 0.45 : 1
    if (kind === 'active') {
        ctx.shadowBlur = 10
        ctx.shadowColor = color
    }
    ctx.stroke()
    ctx.shadowBlur = 0
    ctx.globalAlpha = 1
}
