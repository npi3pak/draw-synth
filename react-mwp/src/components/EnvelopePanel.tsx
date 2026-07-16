import { useEffect, useRef, useState } from 'react'
import { useCanvas, pointerNorm } from './useCanvas'
import { paintLine, clamp01, sampleAt } from '../synth/core/curve'
import { ENV_PRESETS } from '../synth/core/envelope'
import { lfoRateHz, LFO_SHAPE_PRESETS } from '../synth/core/modulation'
import { cloneEnv, cloneSamples } from '../synth/core/presets'
import { LFO_RESOLUTION, LFO_SYNCS } from '../synth/core/types'
import type { SynthEngine } from '../synth/web/engine'
import type {
    Envelope,
    EnvelopeStageName,
    EnvelopeState,
    LfoSync,
    ModLane,
    ModTargetId,
    Samples,
} from '../synth/core/types'

type EnvPreset = { name: string; env: Envelope }
type LfoPreset = { name: string; samples: Samples }

type Props = {
    engine: SynthEngine
    lanes: Record<ModTargetId, ModLane>
    bpm: number
    onChangeLane: (target: ModTargetId, lane: ModLane) => void
}

const SUSTAIN_FRACTION = 0.22
const STAGES: EnvelopeStageName[] = ['attack', 'decay', 'sustain', 'release']
const TARGETS: { id: ModTargetId; label: string }[] = [
    { id: 'amp', label: 'Amp' },
    { id: 'morph', label: 'Osc morph' },
    { id: 'filterMorph', label: 'Flt morph' },
    { id: 'filter1', label: 'Flt1' },
    { id: 'filter2', label: 'Flt2' },
]
const ACCENT = '#e83535'
const MUTED = '#6f6f68'
const HOT = '#e87d35'
const PAD = 20

type Rect = { x: number; w: number }

const segments = (env: Envelope, w: number) => {
    const a = env.attack.ms
    const d = env.decay.ms
    const r = env.release.ms
    const timed = Math.max(a + d + r, 1)
    const usable = w * (1 - SUSTAIN_FRACTION)
    const aw = (a / timed) * usable
    const dw = (d / timed) * usable
    const sw = w * SUSTAIN_FRACTION
    const rw = (r / timed) * usable
    return {
        attack: { x: 0, w: aw } as Rect,
        decay: { x: aw, w: dw } as Rect,
        sustain: { x: aw + dw, w: sw } as Rect,
        release: { x: aw + dw + sw, w: rw } as Rect,
    }
}

const valueAtX = (env: Envelope, rects: ReturnType<typeof segments>, px: number): number => {
    const s = env.sustain.level
    if (px < rects.decay.x) {
        const p = rects.attack.w === 0 ? 1 : (px - rects.attack.x) / rects.attack.w
        return sampleAt(env.attack.samples, p)
    }
    if (px < rects.sustain.x) {
        const p = rects.decay.w === 0 ? 1 : (px - rects.decay.x) / rects.decay.w
        return s + (1 - s) * sampleAt(env.decay.samples, p)
    }
    if (px < rects.release.x) return s
    const p = rects.release.w === 0 ? 1 : (px - rects.release.x) / rects.release.w
    return s * sampleAt(env.release.samples, p)
}

export const EnvelopePanel = ({ engine, lanes, bpm, onChangeLane }: Props) => {
    const { wrapRef, canvasRef, size } = useCanvas()
    const [target, setTarget] = useState<ModTargetId>('amp')
    const [stage, setStage] = useState<EnvelopeStageName>('attack')
    const [envPresets, setEnvPresets] = useState<EnvPreset[]>(() =>
        Object.entries(ENV_PRESETS).map(([name, make]) => ({ name, env: make(name) })),
    )
    const [lfoPresets, setLfoPresets] = useState<LfoPreset[]>(() =>
        LFO_SHAPE_PRESETS.map((p) => ({ name: p.name, samples: p.make(LFO_RESOLUTION) })),
    )
    const lastRef = useRef<{ x: number; y: number } | null>(null)
    const drawingRef = useRef(false)

    const lane = lanes[target]
    const env = lane.env

    useEffect(() => {
        let raf = 0
        const draw = () => {
            const canvas = canvasRef.current
            if (!canvas || size.w === 0) return
            const ctx = canvas.getContext('2d')
            if (!ctx) return
            const { w, h } = size
            ctx.clearRect(0, 0, w, h)
            const play = engine.laneState(target)
            if (lane.mode === 'lfo') drawLfo(ctx, lane, play, w, h)
            if (lane.mode === 'env') drawEnvView(ctx, env, play, w, h, stage)
        }
        const loop = () => {
            draw()
            raf = requestAnimationFrame(loop)
        }
        raf = requestAnimationFrame(loop)
        return () => cancelAnimationFrame(raf)
    }, [engine, lane, env, size, stage, target, canvasRef])

    const applyEnvDraw = (px: number, py: number) => {
        const w = size.w - 2 * PAD
        const rects = segments(env, w)
        const s = env.sustain.level
        if (stage === 'sustain') {
            onChangeLane(target, { ...lane, env: { ...env, sustain: { level: clamp01(1 - py) } } })
            return
        }
        const rect = rects[stage]
        const localX = rect.w === 0 ? 0 : (px - rect.x) / rect.w
        const prevX = lastRef.current && rect.w !== 0 ? (lastRef.current.x - rect.x) / rect.w : localX
        const curShape = shapeFromValue(stage, s, py)
        const prevShape = lastRef.current ? shapeFromValue(stage, s, lastRef.current.y) : curShape
        const next = paintLine(env[stage].samples, prevX, prevShape, localX, curShape)
        onChangeLane(target, { ...lane, env: { ...env, [stage]: { ...env[stage], samples: next } } })
        lastRef.current = { x: px, y: py }
    }

    const applyLfoDraw = (nx: number, py: number) => {
        const value = 1 - py
        const prev = lastRef.current ?? { x: nx, y: value }
        const next = paintLine(lane.lfo.shape, prev.x, prev.y, nx, value)
        onChangeLane(target, { ...lane, lfo: { ...lane.lfo, shape: next } })
        lastRef.current = { x: nx, y: value }
    }

    const dispatchDraw = (e: React.PointerEvent) => {
        const canvas = canvasRef.current
        if (!canvas) return
        const p = pointerNorm(canvas, e, size.w, size.h, PAD)
        if (lane.mode === 'lfo') return applyLfoDraw(p.x, p.y)
        applyEnvDraw(p.x * (size.w - 2 * PAD), p.y)
    }

    const onDown = (e: React.PointerEvent) => {
        drawingRef.current = true
        lastRef.current = null
        ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
        dispatchDraw(e)
    }
    const onMove = (e: React.PointerEvent) => {
        if (!drawingRef.current) return
        dispatchDraw(e)
    }
    const onUp = () => {
        drawingRef.current = false
        lastRef.current = null
    }

    const setMode = (mode: ModLane['mode']) => onChangeLane(target, { ...lane, mode })
    const toggleActive = () => onChangeLane(target, { ...lane, active: !lane.active })
    const setSync = (sync: LfoSync) => onChangeLane(target, { ...lane, lfo: { ...lane.lfo, sync } })
    const setDepth = (depth: number) =>
        onChangeLane(target, { ...lane, lfo: { ...lane.lfo, depth: clamp01(depth) } })
    const setMs = (name: 'attack' | 'decay' | 'release', ms: number) =>
        onChangeLane(target, {
            ...lane,
            env: { ...env, [name]: { ...env[name], ms: Math.max(1, Math.min(ms, 8000)) } },
        })

    const applyEnvPreset = (index: number) => {
        const preset = envPresets[index]
        if (!preset) return
        onChangeLane(target, { ...lane, env: { ...cloneEnv(preset.env), id: env.id } })
    }
    const saveEnvPreset = () => {
        const name = window.prompt('Save envelope preset as:')
        if (!name) return
        setEnvPresets((prev) => [...prev, { name, env: cloneEnv(env) }])
    }
    const applyLfoPreset = (index: number) => {
        const preset = lfoPresets[index]
        if (!preset) return
        onChangeLane(target, { ...lane, lfo: { ...lane.lfo, shape: cloneSamples(preset.samples) } })
    }
    const saveLfoPreset = () => {
        const name = window.prompt('Save LFO shape as:')
        if (!name) return
        setLfoPresets((prev) => [...prev, { name, samples: cloneSamples(lane.lfo.shape) }])
    }

    const dimmed = target !== 'amp' && !lane.active

    return (
        <section className="flex flex-col h-full">
            <header className="flex items-center gap-2 px-3 py-2 border-b border-panel-line">
                <span className="font-display text-[11px] uppercase tracking-[0.2em] text-muted shrink-0">
                    Mod
                </span>
                <div className="flex gap-1 ml-1 overflow-x-auto min-w-0">
                    {TARGETS.map((t) => (
                        <button
                            key={t.id}
                            onClick={() => setTarget(t.id)}
                            className="px-2 py-0.5 rounded text-xs border transition-colors whitespace-nowrap shrink-0"
                            style={{
                                borderColor: target === t.id ? ACCENT : '#1c1c1c',
                                color: target === t.id ? ACCENT : MUTED,
                            }}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>
                {target !== 'amp' && (
                    <button
                        onClick={toggleActive}
                        className="px-2 py-0.5 rounded text-xs border transition-colors shrink-0"
                        style={{
                            borderColor: lane.active ? HOT : '#1c1c1c',
                            color: lane.active ? HOT : MUTED,
                        }}
                    >
                        {lane.active ? 'on' : 'off'}
                    </button>
                )}
                <div className="flex gap-1 ml-auto shrink-0">
                    {(['env', 'lfo'] as const).map((m) => (
                        <button
                            key={m}
                            onClick={() => setMode(m)}
                            className="px-2 py-0.5 rounded text-xs uppercase border transition-colors"
                            style={{
                                borderColor: lane.mode === m ? ACCENT : '#1c1c1c',
                                color: lane.mode === m ? ACCENT : MUTED,
                            }}
                        >
                            {m}
                        </button>
                    ))}
                </div>
            </header>

            <div className="flex items-center gap-2 px-3 py-1.5 text-xs border-b border-panel-line min-h-[36px]">
                {lane.mode === 'env' && (
                    <>
                        <div className="flex gap-1">
                            {STAGES.map((name) => (
                                <button
                                    key={name}
                                    onClick={() => setStage(name)}
                                    className="px-2 py-0.5 rounded capitalize border transition-colors"
                                    style={{
                                        borderColor: stage === name ? ACCENT : '#1c1c1c',
                                        color: stage === name ? ACCENT : MUTED,
                                    }}
                                >
                                    {name[0]}
                                </button>
                            ))}
                        </div>
                        {stage !== 'sustain' && (
                            <label className="flex items-center gap-2 ml-2">
                                <span className="text-muted capitalize">{stage} ms</span>
                                <input
                                    type="number"
                                    min={1}
                                    max={8000}
                                    value={env[stage].ms}
                                    onChange={(e) => setMs(stage, Number(e.target.value))}
                                    className="w-20 bg-void border border-panel-line rounded px-2 py-0.5 font-mono text-fg"
                                />
                            </label>
                        )}
                        {stage === 'sustain' && (
                            <span className="ml-2 text-muted font-mono">
                                level {env.sustain.level.toFixed(2)} — drag
                            </span>
                        )}
                        <span className="ml-auto flex items-center gap-1">
                            <select
                                value=""
                                onChange={(e) => applyEnvPreset(Number(e.target.value))}
                                className="bg-void border border-panel-line rounded px-1.5 py-0.5 text-muted outline-none"
                            >
                                <option value="" disabled>
                                    preset
                                </option>
                                {envPresets.map((p, i) => (
                                    <option key={p.name} value={i} className="bg-panel text-fg">
                                        {p.name}
                                    </option>
                                ))}
                            </select>
                            <button
                                onClick={saveEnvPreset}
                                className="px-1.5 py-0.5 rounded border border-panel-line text-muted hover:text-fg hover:border-panel-bright"
                            >
                                save
                            </button>
                        </span>
                    </>
                )}
                {lane.mode === 'lfo' && (
                    <>
                        <div className="flex gap-1">
                            {LFO_SYNCS.map((s) => (
                                <button
                                    key={s}
                                    onClick={() => setSync(s)}
                                    className="px-1.5 py-0.5 rounded font-mono border transition-colors"
                                    style={{
                                        borderColor: lane.lfo.sync === s ? ACCENT : '#1c1c1c',
                                        color: lane.lfo.sync === s ? ACCENT : MUTED,
                                    }}
                                >
                                    {s}
                                </button>
                            ))}
                        </div>
                        <label className="flex items-center gap-2 ml-2">
                            <span className="text-muted">depth</span>
                            <input
                                type="range"
                                min={0}
                                max={1}
                                step={0.01}
                                value={lane.lfo.depth}
                                onChange={(e) => setDepth(Number(e.target.value))}
                                className="w-24 accent-[#e83535]"
                            />
                        </label>
                        <span className="ml-auto flex items-center gap-1">
                            <select
                                value=""
                                onChange={(e) => applyLfoPreset(Number(e.target.value))}
                                className="bg-void border border-panel-line rounded px-1.5 py-0.5 text-muted outline-none"
                            >
                                <option value="" disabled>
                                    shape
                                </option>
                                {lfoPresets.map((p, i) => (
                                    <option key={p.name} value={i} className="bg-panel text-fg">
                                        {p.name}
                                    </option>
                                ))}
                            </select>
                            <button
                                onClick={saveLfoPreset}
                                className="px-1.5 py-0.5 rounded border border-panel-line text-muted hover:text-fg hover:border-panel-bright"
                            >
                                save
                            </button>
                            <span className="font-mono text-muted ml-1">
                                {lfoRateHz(bpm, lane.lfo.sync).toFixed(2)} Hz
                            </span>
                        </span>
                    </>
                )}
            </div>

            <div ref={wrapRef} className="flex-1 relative bg-screen">
                <canvas
                    ref={canvasRef}
                    className="absolute inset-0 w-full h-full cursor-crosshair"
                    style={{ opacity: dimmed ? 0.45 : 1 }}
                    onPointerDown={onDown}
                    onPointerMove={onMove}
                    onPointerUp={onUp}
                    onPointerLeave={onUp}
                />
                {dimmed && (
                    <span className="absolute inset-0 flex items-center justify-center text-xs text-muted pointer-events-none">
                        {target} modulation off — enable to modulate
                    </span>
                )}
            </div>
        </section>
    )
}

const shapeFromValue = (
    stage: EnvelopeStageName,
    sustain: number,
    py: number,
): number => {
    const value = clamp01(1 - py)
    if (stage === 'attack') return value
    if (stage === 'decay') return sustain >= 1 ? 1 : clamp01((value - sustain) / (1 - sustain))
    return sustain <= 0 ? 0 : clamp01(value / sustain)
}

const envelopePath = (
    ctx: CanvasRenderingContext2D,
    env: Envelope,
    rects: ReturnType<typeof segments>,
    w: number,
    h: number,
) => {
    ctx.beginPath()
    const steps = Math.max(Math.floor(w), 2)
    let i = 0
    while (i <= steps) {
        const px = (i / steps) * w
        const y = (1 - valueAtX(env, rects, px)) * h
        if (i === 0) ctx.moveTo(px, y)
        if (i > 0) ctx.lineTo(px, y)
        i += 1
    }
}

const drawEnvView = (
    ctx: CanvasRenderingContext2D,
    env: Envelope,
    play: EnvelopeState,
    w: number,
    h: number,
    stage: EnvelopeStageName,
) => {
    const innerW = w - 2 * PAD
    const innerH = h - 2 * PAD
    ctx.save()
    ctx.translate(PAD, PAD)
    const rects = segments(env, innerW)
    ctx.strokeStyle = '#ffffff08'
    ctx.lineWidth = 1
    STAGES.forEach((name) => {
        ctx.beginPath()
        ctx.moveTo(rects[name].x, 0)
        ctx.lineTo(rects[name].x, innerH)
        ctx.stroke()
    })

    if (play.phase !== 'idle' && play.phase !== 'lfo') {
        const rect = rects[play.phase]
        ctx.save()
        ctx.beginPath()
        ctx.rect(rect.x, 0, rect.w, innerH)
        ctx.clip()
        envelopePath(ctx, env, rects, innerW, innerH)
        ctx.lineTo(innerW, innerH)
        ctx.lineTo(0, innerH)
        ctx.closePath()
        ctx.fillStyle = '#e87d352e'
        ctx.fill()
        ctx.restore()
    }

    envelopePath(ctx, env, rects, innerW, innerH)
    ctx.strokeStyle = ACCENT
    ctx.lineWidth = 2.5
    ctx.shadowBlur = 10
    ctx.shadowColor = ACCENT
    ctx.stroke()
    ctx.shadowBlur = 0

    ctx.fillStyle = '#e8353518'
    ctx.fillRect(rects[stage].x, 0, rects[stage].w, innerH)

    if (play.phase !== 'idle' && play.phase !== 'lfo') {
        const rect = rects[play.phase]
        const px = play.phase === 'sustain' ? rect.x + rect.w / 2 : rect.x + play.progress * rect.w
        drawPlayhead(ctx, px, (1 - play.value) * innerH, innerH)
    }
    ctx.restore()
}

const drawLfo = (
    ctx: CanvasRenderingContext2D,
    lane: ModLane,
    play: EnvelopeState,
    w: number,
    h: number,
) => {
    const innerW = w - 2 * PAD
    const innerH = h - 2 * PAD
    ctx.save()
    ctx.translate(PAD, PAD)
    ctx.strokeStyle = '#ffffff08'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(0, innerH / 2)
    ctx.lineTo(innerW, innerH / 2)
    ctx.stroke()

    ctx.beginPath()
    const steps = Math.max(Math.floor(innerW), 2)
    let i = 0
    while (i <= steps) {
        const t = i / steps
        const y = (1 - sampleAt(lane.lfo.shape, t)) * innerH
        if (i === 0) ctx.moveTo(0, y)
        if (i > 0) ctx.lineTo(t * innerW, y)
        i += 1
    }
    ctx.strokeStyle = ACCENT
    ctx.lineWidth = 2.5
    ctx.shadowBlur = 10
    ctx.shadowColor = ACCENT
    ctx.stroke()
    ctx.shadowBlur = 0

    const px = play.progress * innerW
    drawPlayhead(ctx, px, (1 - play.value) * innerH, innerH)
    ctx.restore()
}

const drawPlayhead = (ctx: CanvasRenderingContext2D, px: number, y: number, h: number) => {
    ctx.strokeStyle = '#e87d3566'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(px, 0)
    ctx.lineTo(px, h)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(px, y, 5, 0, Math.PI * 2)
    ctx.fillStyle = HOT
    ctx.shadowBlur = 14
    ctx.shadowColor = HOT
    ctx.fill()
    ctx.shadowBlur = 0
}
