import { useEffect, useRef, useState } from 'react'

export const useCanvas = () => {
    const wrapRef = useRef<HTMLDivElement | null>(null)
    const canvasRef = useRef<HTMLCanvasElement | null>(null)
    const [size, setSize] = useState({ w: 0, h: 0 })

    useEffect(() => {
        const wrap = wrapRef.current
        if (!wrap) return
        const observer = new ResizeObserver((entries) => {
            const rect = entries[0].contentRect
            setSize({ w: rect.width, h: rect.height })
        })
        observer.observe(wrap)
        return () => observer.disconnect()
    }, [])

    useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas) return
        const dpr = window.devicePixelRatio || 1
        canvas.width = Math.max(1, Math.floor(size.w * dpr))
        canvas.height = Math.max(1, Math.floor(size.h * dpr))
        const ctx = canvas.getContext('2d')
        if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }, [size])

    return { wrapRef, canvasRef, size }
}

export const pointerNorm = (
    canvas: HTMLCanvasElement,
    e: PointerEvent | React.PointerEvent,
    w: number,
    h: number,
    pad = 0,
) => {
    const rect = canvas.getBoundingClientRect()
    const innerW = Math.max(w - 2 * pad, 1)
    const innerH = Math.max(h - 2 * pad, 1)
    const x = (e.clientX - rect.left - pad) / innerW
    const y = (e.clientY - rect.top - pad) / innerH
    return { x: Math.min(Math.max(x, 0), 1), y: Math.min(Math.max(y, 0), 1) }
}
