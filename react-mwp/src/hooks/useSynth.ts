import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createEngine } from '../synth/web/engine'
import { C3_MIDI, KEY_TO_SEMITONE } from '../synth/core/notes'
import type { SynthEngine } from '../synth/web/engine'
import type { FilterId, FilterState, ModLane, ModTargetId, Samples } from '../synth/core/types'

export const useSynth = () => {
    const engineRef = useRef<SynthEngine | null>(null)
    if (engineRef.current === null) engineRef.current = createEngine()
    const engine = engineRef.current

    const [octave, setOctave] = useState(0)
    const [activeNotes, setActiveNotes] = useState<Set<number>>(() => new Set())

    const subscribe = useCallback((fn: () => void) => engine.subscribe(fn), [engine])
    const snapshot = useSyncExternalStore(subscribe, () => engine.waveforms)
    const lanes = useSyncExternalStore(subscribe, () => engine.lanes)
    const filters = useSyncExternalStore(subscribe, () => engine.filters)
    const bpm = useSyncExternalStore(subscribe, () => engine.bpm)

    useEffect(() => {
        let raf = 0
        const tick = () => {
            engine.tickModulation()
            raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)
        return () => cancelAnimationFrame(raf)
    }, [engine])

    const noteOn = useCallback(
        (midi: number) => {
            engine.resume()
            engine.noteOn(midi)
            setActiveNotes((prev) => {
                if (prev.has(midi)) return prev
                const next = new Set(prev)
                next.add(midi)
                return next
            })
        },
        [engine],
    )

    const noteOff = useCallback(
        (midi: number) => {
            engine.noteOff(midi)
            setActiveNotes((prev) => {
                if (!prev.has(midi)) return prev
                const next = new Set(prev)
                next.delete(midi)
                return next
            })
        },
        [engine],
    )

    const heldRef = useRef(new Map<string, number>())

    useEffect(() => {
        const held = heldRef.current
        const onDown = (e: KeyboardEvent) => {
            if (e.repeat) return
            const key = e.key.toLowerCase()
            if (key === 'z') {
                setOctave((o) => Math.max(o - 1, -3))
                return
            }
            if (key === 'x') {
                setOctave((o) => Math.min(o + 1, 3))
                return
            }
            if (!(key in KEY_TO_SEMITONE)) return
            if (held.has(key)) return
            const midi = C3_MIDI + octave * 12 + KEY_TO_SEMITONE[key]
            held.set(key, midi)
            noteOn(midi)
        }
        const onUp = (e: KeyboardEvent) => {
            const key = e.key.toLowerCase()
            const midi = held.get(key)
            if (midi === undefined) return
            held.delete(key)
            noteOff(midi)
        }
        const onBlur = () => {
            held.forEach((midi) => noteOff(midi))
            held.clear()
        }
        window.addEventListener('keydown', onDown)
        window.addEventListener('keyup', onUp)
        window.addEventListener('blur', onBlur)
        return () => {
            window.removeEventListener('keydown', onDown)
            window.removeEventListener('keyup', onUp)
            window.removeEventListener('blur', onBlur)
        }
    }, [noteOn, noteOff, octave])

    const updateWave = useCallback(
        (id: string, samples: Samples) => engine.updateWaveformSamples(id, samples),
        [engine],
    )
    const addWave = useCallback((): string | null => engine.addWaveform(), [engine])
    const removeWave = useCallback((id: string) => engine.removeWaveform(id), [engine])
    const setSemitones = useCallback(
        (id: string, semitones: number) => engine.setWaveformSemitones(id, semitones),
        [engine],
    )
    const setWaveGain = useCallback(
        (id: string, gain: number) => engine.setWaveformGain(id, gain),
        [engine],
    )
    const setWaveType = useCallback(
        (id: string, type: 'osc' | 'noise') => engine.setWaveformType(id, type),
        [engine],
    )
    const setLane = useCallback(
        (target: ModTargetId, lane: ModLane) => engine.setLane(target, lane),
        [engine],
    )
    const setFilter = useCallback(
        (id: FilterId, state: FilterState) => engine.setFilter(id, state),
        [engine],
    )
    const setBpm = useCallback((value: number) => engine.setBpm(value), [engine])

    return useMemo(
        () => ({
            engine,
            waveforms: snapshot,
            lanes,
            filters,
            bpm,
            octave,
            activeNotes,
            noteOn,
            noteOff,
            addWave,
            removeWave,
            updateWave,
            setSemitones,
            setWaveGain,
            setWaveType,
            setLane,
            setFilter,
            setBpm,
        }),
        [
            engine,
            snapshot,
            lanes,
            filters,
            bpm,
            octave,
            activeNotes,
            noteOn,
            noteOff,
            addWave,
            removeWave,
            updateWave,
            setSemitones,
            setWaveGain,
            setWaveType,
            setLane,
            setFilter,
            setBpm,
        ],
    )
}
