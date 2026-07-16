import { useEffect, useRef, useState } from 'react'
import { useCanvas, pointerNorm } from './useCanvas'
import { paintLine } from '../synth/core/curve'
import { FILTER_SHAPE_PRESETS, filterCurveAt, shiftedCurveValue } from '../synth/core/filter'
import { cloneSamples } from '../synth/core/presets'
import { FILTER_RESOLUTION } from '../synth/core/types'
import { MAX_FILTER_SHAPES } from '../synth/core/limits'
import type { SynthEngine } from '../synth/web/engine'
import type { FilterId, FilterState, Samples } from '../synth/core/types'

type Props = {
    engine: SynthEngine
    view: 'wave' | 'filter'
    onView: (v: 'wave' | 'filter') => void
    filters: Record<FilterId, FilterState>
    onChange: (id: FilterId, state: FilterState) => void
}

const ACCENT = '#e83535'
const MUTED = '#6f6f68'
const HOT = '#e87d35'
const PAD = 20

type ShapePreset = { name: string; samples: Samples }

const FILTER_IDS: FilterId[] = ['f1', 'f2']

export const FilterPanel = ({ engine, view, onView, filters, onChange }: Props) => {
    const { wrapRef, canvasRef, size } = useCanvas()
    const [id, setId] = useState<FilterId>('f1')
    const [shapeIndex, setShapeIndex] = useState(0)
    const [presets, setPresets] = useState<ShapePreset[]>(() =>
        FILTER_SHAPE_PRESETS.map((p) => ({ name: p.name, samples: p.make(FILTER_RESOLUTION) })),
    )
    const lastRef = useRef<{ x: number; y: number } | null>(null)
    const drawingRef = useRef(false)

    const f = filters[id]
    const index = Math.min(shapeIndex, f.shapes.length - 1)
    const shape = f.shapes[index]

    useEffect(() => {
        if (shapeIndex > f.shapes.length - 1) setShapeIndex(f.shapes.length - 1)
    }, [f.shapes.length, shapeIndex])

    useEffect(() => {
        let raf = 0
        const draw = () => {
            const canvas = canvasRef.current
            if (!canvas || size.w === 0) return
            const ctx = canvas.getContext('2d')
            if (!ctx) return
            const { w, h } = size
            ctx.clearRect(0, 0, w, h)
            const innerW = w - 2 * PAD
            const innerH = h - 2 * PAD
            ctx.save()
            ctx.translate(PAD, PAD)

            ctx.strokeStyle = '#ffffff08'
            ctx.lineWidth = 1
            ;[0.25, 0.5, 0.75].forEach((t) => {
                ctx.beginPath()
                ctx.moveTo(t * innerW, 0)
                ctx.lineTo(t * innerW, innerH)
                ctx.stroke()
            })

            if (f.shapes.length > 1) {
                f.shapes.forEach((s, i) => {
                    if (i === index) return
                    drawCurve(ctx, (x) => sample(s, x), innerW, innerH, MUTED, 1.5, 0.3)
                })
            }

            drawCurve(ctx, (x) => sample(shape, x), innerW, innerH, ACCENT, 2.5, f.enabled ? 1 : 0.4)

            if (f.enabled) {
                const cutoff = engine.filterCutoffNow(id)
                const curve = filterCurveAt(f.shapes, engine.filterMorphNow() * (f.shapes.length - 1))
                drawCurve(ctx, (x) => shiftedCurveValue(curve, x, cutoff), innerW, innerH, HOT, 1.5, 0.9)
            }

            ctx.restore()
        }
        const loop = () => {
            draw()
            raf = requestAnimationFrame(loop)
        }
        raf = requestAnimationFrame(loop)
        return () => cancelAnimationFrame(raf)
    }, [engine, f, shape, index, id, size, canvasRef])

    const paint = (e: React.PointerEvent) => {
        const canvas = canvasRef.current
        if (!canvas) return
        const p = pointerNorm(canvas, e, size.w, size.h, PAD)
        const value = 1 - p.y
        const prev = lastRef.current ?? { x: p.x, y: value }
        const next = paintLine(shape, prev.x, prev.y, p.x, value)
        lastRef.current = { x: p.x, y: value }
        const shapes = f.shapes.map((s, i) => (i === index ? next : s))
        onChange(id, { ...f, shapes })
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

    const addShape = () => {
        if (f.shapes.length >= MAX_FILTER_SHAPES) return
        onChange(id, { ...f, shapes: [...f.shapes, cloneSamples(shape)] })
        setShapeIndex(f.shapes.length)
    }
    const removeShape = () => {
        if (f.shapes.length <= 1) return
        onChange(id, { ...f, shapes: f.shapes.filter((_, i) => i !== index) })
        setShapeIndex(0)
    }
    const applyPreset = (i: number) => {
        const preset = presets[i]
        if (!preset) return
        onChange(id, {
            ...f,
            shapes: f.shapes.map((s, k) => (k === index ? cloneSamples(preset.samples) : s)),
        })
    }
    const savePreset = () => {
        const name = window.prompt('Save filter shape as:')
        if (!name) return
        setPresets((prev) => [...prev, { name, samples: cloneSamples(shape) }])
    }

    return (
        <section className="flex flex-col h-full">
            <header className="flex items-center gap-2 px-3 py-2 border-b border-panel-line">
                <div className="flex gap-1">
                    <button
                        onClick={() => onView('wave')}
                        className="px-2 py-0.5 rounded text-[11px] uppercase tracking-wider border transition-colors"
                        style={{ borderColor: '#1c1c1c', color: MUTED }}
                    >
                        wave
                    </button>
                    <button
                        onClick={() => onView('filter')}
                        className="px-2 py-0.5 rounded text-[11px] uppercase tracking-wider border transition-colors"
                        style={{ borderColor: view === 'filter' ? ACCENT : '#1c1c1c', color: view === 'filter' ? ACCENT : MUTED }}
                    >
                        filter
                    </button>
                </div>
                <span className="font-display text-[11px] uppercase tracking-[0.2em] text-muted ml-1">
                    Filter
                </span>
                <div className="flex gap-1 ml-1">
                    {FILTER_IDS.map((fid, i) => (
                        <button
                            key={fid}
                            onClick={() => setId(fid)}
                            className="px-2 py-0.5 rounded text-xs font-mono border transition-colors"
                            style={{
                                borderColor: id === fid ? ACCENT : '#1c1c1c',
                                color: id === fid ? ACCENT : MUTED,
                            }}
                        >
                            {i + 1}
                        </button>
                    ))}
                </div>
                <button
                    onClick={() => onChange(id, { ...f, enabled: !f.enabled })}
                    className="ml-auto px-2 py-0.5 rounded text-xs border transition-colors"
                    style={{
                        borderColor: f.enabled ? HOT : '#1c1c1c',
                        color: f.enabled ? HOT : MUTED,
                    }}
                >
                    {f.enabled ? 'on' : 'off'}
                </button>
            </header>

            <div className="flex items-center gap-2 px-3 py-1.5 text-xs border-b border-panel-line min-h-[36px]">
                <div className="flex gap-1">
                    {f.shapes.map((_, i) => (
                        <button
                            key={i}
                            onClick={() => setShapeIndex(i)}
                            className="w-6 h-6 rounded text-xs font-mono border transition-colors"
                            style={{
                                borderColor: index === i ? ACCENT : '#1c1c1c',
                                color: index === i ? ACCENT : MUTED,
                            }}
                        >
                            {i + 1}
                        </button>
                    ))}
                    <button
                        onClick={addShape}
                        disabled={f.shapes.length >= MAX_FILTER_SHAPES}
                        className="w-6 h-6 rounded border border-panel-line text-muted hover:text-fg hover:border-panel-bright leading-none disabled:opacity-30"
                    >
                        +
                    </button>
                    {f.shapes.length > 1 && (
                        <button
                            onClick={removeShape}
                            className="w-6 h-6 rounded border border-panel-line text-muted hover:text-fg hover:border-panel-bright leading-none"
                        >
                            ×
                        </button>
                    )}
                </div>

                <label className="flex items-center gap-2 ml-1">
                    <span className="text-muted">freq</span>
                    <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={f.cutoff}
                        onChange={(e) => onChange(id, { ...f, cutoff: Number(e.target.value) })}
                        className="w-24 accent-[#e83535]"
                    />
                </label>

                <span className="ml-auto flex items-center gap-1">
                    <select
                        value=""
                        onChange={(e) => applyPreset(Number(e.target.value))}
                        className="bg-void border border-panel-line rounded px-1.5 py-0.5 text-muted outline-none"
                    >
                        <option value="" disabled>
                            shape
                        </option>
                        {presets.map((p, i) => (
                            <option key={p.name} value={i} className="bg-panel text-fg">
                                {p.name}
                            </option>
                        ))}
                    </select>
                    <button
                        onClick={savePreset}
                        className="px-1.5 py-0.5 rounded border border-panel-line text-muted hover:text-fg hover:border-panel-bright"
                    >
                        save
                    </button>
                </span>
            </div>

            <div ref={wrapRef} className="flex-1 relative bg-screen">
                <canvas
                    ref={canvasRef}
                    className="absolute inset-0 w-full h-full cursor-crosshair"
                    onPointerDown={onDown}
                    onPointerMove={onMove}
                    onPointerUp={onUp}
                    onPointerLeave={onUp}
                />
                <span className="absolute right-3 bottom-2 text-[10px] font-mono text-muted pointer-events-none">
                    mod → Mod · freq: Flt{id === 'f1' ? '1' : '2'} · morph: Flt morph
                </span>
            </div>
        </section>
    )
}

const sample = (s: Samples, x: number): number => {
    const n = s.length
    const p = Math.min(Math.max(x, 0), 1) * (n - 1)
    const i0 = Math.floor(p)
    const i1 = Math.min(i0 + 1, n - 1)
    return s[i0] * (1 - (p - i0)) + s[i1] * (p - i0)
}

const drawCurve = (
    ctx: CanvasRenderingContext2D,
    fn: (x: number) => number,
    w: number,
    h: number,
    color: string,
    width: number,
    alpha: number,
) => {
    ctx.beginPath()
    const steps = Math.max(Math.floor(w), 2)
    let i = 0
    while (i <= steps) {
        const t = i / steps
        const y = (1 - fn(t)) * h
        if (i === 0) ctx.moveTo(0, y)
        if (i > 0) ctx.lineTo(t * w, y)
        i += 1
    }
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.globalAlpha = alpha
    if (width >= 2) {
        ctx.shadowBlur = 10
        ctx.shadowColor = color
    }
    ctx.stroke()
    ctx.shadowBlur = 0
    ctx.globalAlpha = 1
}
