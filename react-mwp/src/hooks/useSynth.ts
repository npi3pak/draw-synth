import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createEngine } from '../synth/engine'
import { C3_MIDI, KEY_TO_SEMITONE } from '../synth/notes'
import type { SynthEngine } from '../synth/engine'
import type { ModLane, ModTargetId, Samples } from '../synth/types'

export const useSynth = () => {
    const engineRef = useRef<SynthEngine | null>(null)
    if (engineRef.current === null) engineRef.current = createEngine()
    const engine = engineRef.current

    const [octave, setOctave] = useState(0)
    const [activeNotes, setActiveNotes] = useState<Set<number>>(() => new Set())

    const subscribe = useCallback((fn: () => void) => engine.subscribe(fn), [engine])
    const snapshot = useSyncExternalStore(subscribe, () => engine.waveforms)
    const lanes = useSyncExternalStore(subscribe, () => engine.lanes)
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

    useEffect(() => {
        const held = new Set<string>()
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
            held.add(key)
            noteOn(C3_MIDI + octave * 12 + KEY_TO_SEMITONE[key])
        }
        const onUp = (e: KeyboardEvent) => {
            const key = e.key.toLowerCase()
            if (!(key in KEY_TO_SEMITONE)) return
            held.delete(key)
            noteOff(C3_MIDI + octave * 12 + KEY_TO_SEMITONE[key])
        }
        window.addEventListener('keydown', onDown)
        window.addEventListener('keyup', onUp)
        return () => {
            window.removeEventListener('keydown', onDown)
            window.removeEventListener('keyup', onUp)
        }
    }, [noteOn, noteOff, octave])

    const updateWave = useCallback(
        (id: string, samples: Samples) => engine.updateWaveformSamples(id, samples),
        [engine],
    )
    const addWave = useCallback((): string => engine.addWaveform(), [engine])
    const removeWave = useCallback((id: string) => engine.removeWaveform(id), [engine])
    const setSemitones = useCallback(
        (id: string, semitones: number) => engine.setWaveformSemitones(id, semitones),
        [engine],
    )
    const setLane = useCallback(
        (target: ModTargetId, lane: ModLane) => engine.setLane(target, lane),
        [engine],
    )
    const setBpm = useCallback((value: number) => engine.setBpm(value), [engine])

    return useMemo(
        () => ({
            engine,
            waveforms: snapshot,
            lanes,
            bpm,
            octave,
            activeNotes,
            noteOn,
            noteOff,
            addWave,
            removeWave,
            updateWave,
            setSemitones,
            setLane,
            setBpm,
        }),
        [
            engine,
            snapshot,
            lanes,
            bpm,
            octave,
            activeNotes,
            noteOn,
            noteOff,
            addWave,
            removeWave,
            updateWave,
            setSemitones,
            setLane,
            setBpm,
        ],
    )
}
