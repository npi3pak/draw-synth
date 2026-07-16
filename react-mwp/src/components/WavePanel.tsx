import { useEffect, useRef, useState } from 'react'
import { useCanvas, pointerNorm } from './useCanvas'
import { createSamples, paintLine, sampleAt, waveTemplates } from '../synth/core/curve'
import { WAVE_RESOLUTION } from '../synth/core/types'
import { MAX_WAVES } from '../synth/core/limits'
import type { SynthEngine } from '../synth/web/engine'
import type { Samples, Waveform } from '../synth/core/types'

type Props = {
    engine: SynthEngine
    waveforms: Waveform[]
    view: 'wave' | 'filter'
    onView: (v: 'wave' | 'filter') => void
    onUpdate: (id: string, samples: Samples) => void
    onAdd: () => string | null
    onRemove: (id: string) => void
    onSemitones: (id: string, semitones: number) => void
    onSetGain: (id: string, gain: number) => void
    onSetType: (id: string, type: 'osc' | 'noise') => void
}

const ACCENT = '#e83535'
const MUTED = '#6f6f68'
const PAD = 20

const WAVE_PRESETS: { label: string; make: (n: number) => Samples }[] = [
    { label: 'sin', make: waveTemplates.sine },
    { label: 'saw', make: waveTemplates.saw },
    { label: 'sqr', make: waveTemplates.square },
    { label: 'tri', make: waveTemplates.triangle },
    { label: '808', make: waveTemplates.tr808 },
]

type Tool = 'draw' | 'erase'

export const WavePanel = ({
    engine,
    waveforms,
    view,
    onView,
    onUpdate,
    onAdd,
    onRemove,
    onSemitones,
    onSetGain,
    onSetType,
}: Props) => {
    const { wrapRef, canvasRef, size } = useCanvas()
    const [selectedId, setSelectedId] = useState(waveforms[0].id)
    const [tool, setTool] = useState<Tool>('draw')
    const [morphView, setMorphView] = useState(false)
    const lastRef = useRef<{ x: number; y: number } | null>(null)
    const drawingRef = useRef(false)

    const selected = waveforms.find((w) => w.id === selectedId) ?? waveforms[0]
    const canMorph = waveforms.length > 1

    useEffect(() => {
        if (!waveforms.some((w) => w.id === selectedId)) setSelectedId(waveforms[0].id)
    }, [waveforms, selectedId])

    useEffect(() => {
        if (!canMorph && morphView) setMorphView(false)
    }, [canMorph, morphView])

    useEffect(() => {
        let raf = 0
        const draw = () => {
            const canvas = canvasRef.current
            if (!canvas || size.w === 0) return
            const ctx = canvas.getContext('2d')
            if (!ctx) return
            const { w, h } = size
            ctx.clearRect(0, 0, w, h)

            ctx.strokeStyle = '#ffffff0c'
            ctx.lineWidth = 1
            ctx.beginPath()
            ctx.moveTo(PAD, h / 2)
            ctx.lineTo(w - PAD, h / 2)
            ctx.stroke()

            if (morphView) {
                waveforms.forEach((wave) => drawWave(ctx, wave.samples, w, h, MUTED, 'muted'))
                const live = engine.morphViewSamples()
                drawWave(ctx, live ?? waveforms[0].samples, w, h, ACCENT, 'active')
                return
            }

            if (selected.type === 'osc') drawWave(ctx, waveTemplates.sine(WAVE_RESOLUTION), w, h, '#282828', 'template')
            waveforms.forEach((wave) => {
                if (wave.id === selectedId) return
                if (wave.type === 'noise') drawNoise(ctx, w, h, MUTED, 0.25)
                if (wave.type === 'osc') drawWave(ctx, wave.samples, w, h, MUTED, 'muted')
            })
            if (selected.type === 'noise') drawNoise(ctx, w, h, ACCENT, 0.9)
            if (selected.type === 'osc') drawWave(ctx, selected.samples, w, h, ACCENT, 'active')
        }
        const loop = () => {
            draw()
            raf = requestAnimationFrame(loop)
        }
        raf = requestAnimationFrame(loop)
        return () => cancelAnimationFrame(raf)
    }, [waveforms, size, selectedId, selected, morphView, engine, canvasRef])

    const paint = (e: React.PointerEvent) => {
        const canvas = canvasRef.current
        if (!canvas) return
        if (selected.type === 'noise') return
        const p = pointerNorm(canvas, e, size.w, size.h, PAD)
        const value = tool === 'erase' ? 0.5 : 1 - p.y
        const prev = lastRef.current ?? { x: p.x, y: value }
        const next = paintLine(selected.samples, prev.x, prev.y, p.x, value)
        lastRef.current = { x: p.x, y: value }
        onUpdate(selected.id, next)
    }

    const onDown = (e: React.PointerEvent) => {
        if (morphView || selected.type === 'noise') return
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

    return (
        <section className="flex flex-col h-full">
            <header className="flex items-center gap-2 px-3 py-2 border-b border-panel-line">
                <div className="flex gap-1">
                    <button
                        onClick={() => onView('wave')}
                        className="px-2 py-0.5 rounded text-[11px] uppercase tracking-wider border transition-colors"
                        style={{ borderColor: view === 'wave' ? ACCENT : '#1c1c1c', color: view === 'wave' ? ACCENT : MUTED }}
                    >
                        wave
                    </button>
                    <button
                        onClick={() => onView('filter')}
                        className="px-2 py-0.5 rounded text-[11px] uppercase tracking-wider border transition-colors"
                        style={{ borderColor: '#1c1c1c', color: MUTED }}
                    >
                        filter
                    </button>
                </div>
                <button
                    onClick={() => setMorphView((v) => !v)}
                    disabled={!canMorph}
                    className="px-2 py-0.5 rounded text-xs uppercase tracking-wider border transition-colors disabled:opacity-30"
                    style={{
                        borderColor: morphView ? ACCENT : '#1c1c1c',
                        color: morphView ? ACCENT : MUTED,
                    }}
                >
                    morph
                </button>
                <span className="font-display text-[11px] uppercase tracking-[0.2em] text-muted">
                    Wave
                </span>
                <div className="flex gap-1 ml-1 overflow-x-auto">
                    {waveforms.map((wave, i) => (
                        <button
                            key={wave.id}
                            onClick={() => setSelectedId(wave.id)}
                            className="px-2 py-0.5 rounded text-xs font-mono border transition-colors"
                            style={{
                                borderColor: wave.id === selectedId ? ACCENT : '#1c1c1c',
                                color: wave.id === selectedId ? ACCENT : MUTED,
                            }}
                        >
                            {i + 1}
                        </button>
                    ))}
                </div>
                <button
                    onClick={() => {
                        const id = onAdd()
                        if (id) setSelectedId(id)
                    }}
                    disabled={waveforms.length >= MAX_WAVES}
                    className="ml-auto w-6 h-6 rounded border border-panel-line text-fg hover:border-panel-bright leading-none disabled:opacity-30"
                >
                    +
                </button>
            </header>

            <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 text-xs border-b border-panel-line min-h-[36px]">
                {morphView && (
                    <span className="font-mono text-muted">
                        morph preview · read-only — play a note to see waves morph
                    </span>
                )}
                {!morphView && (
                    <>
                        <button
                            onClick={() => setTool('draw')}
                            disabled={selected.type === 'noise'}
                            className="px-2 py-0.5 rounded border transition-colors disabled:opacity-30"
                            style={{
                                borderColor: tool === 'draw' ? ACCENT : '#1c1c1c',
                                color: tool === 'draw' ? ACCENT : MUTED,
                            }}
                        >
                            draw
                        </button>
                        <button
                            onClick={() => setTool('erase')}
                            disabled={selected.type === 'noise'}
                            className="px-2 py-0.5 rounded border transition-colors disabled:opacity-30"
                            style={{
                                borderColor: tool === 'erase' ? ACCENT : '#1c1c1c',
                                color: tool === 'erase' ? ACCENT : MUTED,
                            }}
                        >
                            erase
                        </button>
                        <button
                            onClick={clear}
                            disabled={selected.type === 'noise'}
                            className="px-2 py-0.5 rounded border border-panel-line text-muted hover:text-fg hover:border-panel-bright disabled:opacity-30"
                        >
                            clear
                        </button>

                        <span className="w-px h-4 bg-panel-line" />

                        <div className="flex gap-1">
                            {WAVE_PRESETS.map((preset) => (
                                <button
                                    key={preset.label}
                                    onClick={() => {
                                        onSetType(selected.id, 'osc')
                                        onUpdate(selected.id, preset.make(WAVE_RESOLUTION))
                                    }}
                                    className="px-1.5 py-0.5 rounded font-mono border border-panel-line text-muted hover:text-fg hover:border-panel-bright"
                                >
                                    {preset.label}
                                </button>
                            ))}
                            <button
                                onClick={() => onSetType(selected.id, 'noise')}
                                className="px-1.5 py-0.5 rounded font-mono border transition-colors"
                                style={{
                                    borderColor: selected.type === 'noise' ? ACCENT : '#1c1c1c',
                                    color: selected.type === 'noise' ? ACCENT : MUTED,
                                }}
                            >
                                noise
                            </button>
                        </div>

                        <label className="flex items-center gap-1.5">
                            <span className="text-muted">vol</span>
                            <input
                                type="range"
                                min={0}
                                max={1}
                                step={0.01}
                                value={selected.gain}
                                onChange={(e) => onSetGain(selected.id, Number(e.target.value))}
                                className="w-20 accent-[#e83535]"
                            />
                        </label>

                        <span className="ml-auto flex items-center gap-1.5">
                            <span className="text-muted mr-0.5">pitch</span>
                            <button
                                onClick={() => onSemitones(selected.id, selected.semitones - 12)}
                                className="px-1.5 h-6 rounded border border-panel-line font-mono hover:border-panel-bright"
                            >
                                oct−
                            </button>
                            <button
                                onClick={() => onSemitones(selected.id, selected.semitones - 1)}
                                className="w-6 h-6 rounded border border-panel-line hover:border-panel-bright"
                            >
                                −
                            </button>
                            <span className="font-mono w-12 text-center text-fg">
                                {selected.semitones > 0 ? `+${selected.semitones}` : selected.semitones} st
                            </span>
                            <button
                                onClick={() => onSemitones(selected.id, selected.semitones + 1)}
                                className="w-6 h-6 rounded border border-panel-line hover:border-panel-bright"
                            >
                                +
                            </button>
                            <button
                                onClick={() => onSemitones(selected.id, selected.semitones + 12)}
                                className="px-1.5 h-6 rounded border border-panel-line font-mono hover:border-panel-bright"
                            >
                                oct+
                            </button>
                            {waveforms.length > 1 && (
                                <button
                                    onClick={() => onRemove(selected.id)}
                                    className="text-muted hover:text-fg ml-0.5"
                                >
                                    remove
                                </button>
                            )}
                        </span>
                    </>
                )}
            </div>

            <div ref={wrapRef} className="flex-1 relative bg-screen">
                <canvas
                    ref={canvasRef}
                    className="absolute inset-0 w-full h-full"
                    style={{ cursor: morphView || selected.type === 'noise' ? 'default' : 'crosshair' }}
                    onPointerDown={onDown}
                    onPointerMove={onMove}
                    onPointerUp={onUp}
                    onPointerLeave={onUp}
                />
                {!morphView && selected.type === 'noise' && (
                    <span className="absolute left-1/2 top-3 -translate-x-1/2 font-display text-[11px] uppercase tracking-[0.3em] text-muted pointer-events-none">
                        noise
                    </span>
                )}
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
    const innerW = w - 2 * PAD
    const innerH = h - 2 * PAD
    const steps = Math.max(innerW, 2)
    let i = 0
    while (i <= steps) {
        const t = i / steps
        const x = PAD + t * innerW
        const y = PAD + (1 - sampleAt(samples, t)) * innerH
        if (i === 0) ctx.moveTo(x, y)
        if (i > 0) ctx.lineTo(x, y)
        i += 1
    }
    ctx.strokeStyle = color
    ctx.lineWidth = kind === 'active' ? 2.5 : 1.5
    ctx.globalAlpha = kind === 'template' ? 0.7 : kind === 'muted' ? 0.35 : 1
    if (kind === 'active') {
        ctx.shadowBlur = 10
        ctx.shadowColor = color
    }
    ctx.stroke()
    ctx.shadowBlur = 0
    ctx.globalAlpha = 1
}

const drawNoise = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    color: string,
    alpha: number,
) => {
    const innerW = w - 2 * PAD
    const innerH = h - 2 * PAD
    ctx.beginPath()
    let x = 0
    while (x <= innerW) {
        const y = PAD + (0.5 + (Math.random() - 0.5) * 0.92) * innerH
        if (x === 0) ctx.moveTo(PAD, y)
        if (x > 0) ctx.lineTo(PAD + x, y)
        x += 2
    }
    ctx.strokeStyle = color
    ctx.lineWidth = 1.2
    ctx.globalAlpha = alpha
    ctx.stroke()
    ctx.globalAlpha = 1
}
