import { C3_MIDI, isSharp, noteLabel } from '../synth/core/notes'

type Props = {
    octave: number
    activeNotes: Set<number>
    onNoteOn: (midi: number) => void
    onNoteOff: (midi: number) => void
}

const OCTAVES = 2

export const Piano = ({ octave, activeNotes, onNoteOn, onNoteOff }: Props) => {
    const base = C3_MIDI + octave * 12
    const midis = Array.from({ length: OCTAVES * 12 + 1 }, (_, i) => base + i)
    const whites = midis.filter((m) => !isSharp(m))

    return (
        <div className="relative h-40 select-none px-3 pb-3">
            <div className="relative h-full flex">
                {whites.map((midi) => {
                    const active = activeNotes.has(midi)
                    return (
                        <button
                            key={midi}
                            onPointerDown={() => onNoteOn(midi)}
                            onPointerUp={() => onNoteOff(midi)}
                            onPointerLeave={() => active && onNoteOff(midi)}
                            className="relative flex-1 mx-[1px] rounded-b-md border border-panel-line flex items-end justify-center pb-1 transition-colors"
                            style={{
                                background: active
                                    ? 'linear-gradient(180deg,#e87d35,#8a6321)'
                                    : 'linear-gradient(180deg,#171a1f,#0d0f12)',
                                boxShadow: active ? '0 0 16px #e87d3566' : 'none',
                            }}
                        >
                            <span className="text-[9px] font-mono text-muted">
                                {noteLabel(midi)}
                            </span>
                        </button>
                    )
                })}
                {whites.map((midi, i) => {
                    const sharp = midi + 1
                    if (!isSharp(sharp)) return null
                    if (sharp > base + OCTAVES * 12) return null
                    const active = activeNotes.has(sharp)
                    const unit = 100 / whites.length
                    return (
                        <button
                            key={sharp}
                            onPointerDown={() => onNoteOn(sharp)}
                            onPointerUp={() => onNoteOff(sharp)}
                            onPointerLeave={() => active && onNoteOff(sharp)}
                            className="absolute top-0 h-[62%] rounded-b-md z-10 border border-black/60"
                            style={{
                                width: `${unit * 0.62}%`,
                                left: `${unit * (i + 1) - unit * 0.31}%`,
                                background: active
                                    ? 'linear-gradient(180deg,#e87d35,#6e4d19)'
                                    : 'linear-gradient(180deg,#060708,#13161b)',
                                boxShadow: active ? '0 0 14px #e87d3588' : 'none',
                            }}
                        />
                    )
                })}
            </div>
        </div>
    )
}
