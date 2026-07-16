import { useState } from 'react'
import { Oscilloscope } from './Oscilloscope'
import { PRESET_BUILDERS } from '../synth/core/presets'
import type { SynthEngine } from '../synth/web/engine'
import type { Patch } from '../synth/core/types'

type Props = {
    engine: SynthEngine
    bpm: number
    onBpm: (bpm: number) => void
    octave: number
}

type Slot = { name: string; patch: Patch }

export const TopBar = ({ engine, bpm, onBpm, octave }: Props) => {
    const [slots, setSlots] = useState<Slot[]>(() =>
        PRESET_BUILDERS.map((b) => ({ name: b.name, patch: b.build() })),
    )
    const [presetIndex, setPresetIndex] = useState(0)

    const load = (i: number) => {
        setPresetIndex(i)
        engine.setPatch(slots[i].patch)
    }

    const cycle = (dir: number) => load((presetIndex + dir + slots.length) % slots.length)

    const save = () =>
        setSlots((prev) =>
            prev.map((slot, i) => (i === presetIndex ? { ...slot, patch: engine.getPatch() } : slot)),
        )

    return (
        <header className="flex items-center gap-4 px-4 py-2 border-b border-panel-line">
            <div className="flex items-center gap-3 flex-1 min-w-0">
                <h1 className="font-display text-sm font-bold tracking-[0.3em] uppercase text-fg shrink-0">
                    Draw<span className="text-accent">Synth</span>
                </h1>
                <div className="flex items-center gap-1">
                    <button
                        onClick={() => cycle(-1)}
                        className="w-6 h-6 rounded border border-panel-line text-muted hover:text-fg hover:border-panel-bright leading-none"
                    >
                        ‹
                    </button>
                    <select
                        value={presetIndex}
                        onChange={(e) => load(Number(e.target.value))}
                        className="bg-void border border-panel-line rounded px-2 py-1 text-[11px] font-mono uppercase tracking-wider text-fg w-32 outline-none"
                    >
                        {slots.map((slot, i) => (
                            <option key={slot.name} value={i} className="bg-panel">
                                {slot.name}
                            </option>
                        ))}
                    </select>
                    <button
                        onClick={() => cycle(1)}
                        className="w-6 h-6 rounded border border-panel-line text-muted hover:text-fg hover:border-panel-bright leading-none"
                    >
                        ›
                    </button>
                    <button
                        onClick={save}
                        title="save current sound into this preset slot"
                        className="px-2 h-6 rounded border border-panel-line text-muted hover:text-fg hover:border-panel-bright text-[11px] uppercase tracking-wider"
                    >
                        save
                    </button>
                </div>
            </div>

            <div className="w-44 h-9 rounded-sm border border-panel-line bg-void/70 shrink-0">
                <Oscilloscope engine={engine} />
            </div>

            <div className="flex items-center gap-3 flex-1 justify-end min-w-0">
                <span className="text-[11px] font-mono text-muted whitespace-nowrap">
                    OCT <span className="text-fg">[{octave > 0 ? `+${octave}` : octave}]</span>
                </span>
                <label className="flex items-center gap-2 text-[11px] text-muted">
                    <span className="font-display uppercase tracking-[0.2em]">bpm</span>
                    <input
                        type="number"
                        min={20}
                        max={300}
                        value={bpm}
                        onChange={(e) => onBpm(Number(e.target.value))}
                        className="w-16 bg-void border border-panel-line rounded px-2 py-0.5 font-mono text-accent outline-none"
                    />
                </label>
                <button
                    title="record (concept)"
                    className="flex items-center gap-1.5 px-2.5 h-7 rounded border border-panel-line text-muted hover:text-fg hover:border-panel-bright text-[11px] uppercase tracking-wider"
                >
                    <span className="w-2 h-2 rounded-full bg-accent" />
                    Rec
                </button>
            </div>
        </header>
    )
}
