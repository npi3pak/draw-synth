import { useSynth } from './hooks/useSynth'
import { WavePanel } from './components/WavePanel'
import { EnvelopePanel } from './components/EnvelopePanel'
import { Oscilloscope } from './components/Oscilloscope'
import { Piano } from './components/Piano'

export const App = () => {
    const synth = useSynth()

    return (
        <div className="h-full flex flex-col">
            <header className="flex items-center gap-3 px-4 py-2 border-b border-panel-line">
                <h1 className="font-display text-sm font-bold tracking-[0.3em] uppercase text-fg">
                    Draw<span className="text-accent">Synth</span>
                </h1>
                <span className="text-[11px] text-muted font-mono ml-2">
                    keys A–K · Z/X octave{' '}
                    <span className="text-muted">
                        [{synth.octave > 0 ? `+${synth.octave}` : synth.octave}]
                    </span>
                </span>
                <label className="ml-auto flex items-center gap-2 text-[11px] text-muted">
                    <span className="font-display uppercase tracking-[0.2em]">bpm</span>
                    <input
                        type="number"
                        min={20}
                        max={300}
                        value={synth.bpm}
                        onChange={(e) => synth.setBpm(Number(e.target.value))}
                        className="w-16 bg-void border border-panel-line rounded px-2 py-0.5 font-mono text-accent"
                    />
                </label>
            </header>

            <main className="flex-1 grid grid-cols-2 min-h-0 divide-x divide-panel-line">
                <div className="min-h-0 bg-panel/40">
                    <WavePanel
                        engine={synth.engine}
                        waveforms={synth.waveforms}
                        onUpdate={synth.updateWave}
                        onAdd={synth.addWave}
                        onRemove={synth.removeWave}
                        onSemitones={synth.setSemitones}
                    />
                </div>
                <div className="min-h-0 bg-panel/40">
                    <EnvelopePanel
                        engine={synth.engine}
                        lanes={synth.lanes}
                        bpm={synth.bpm}
                        onChangeLane={synth.setLane}
                    />
                </div>
            </main>

            <Oscilloscope engine={synth.engine} />

            <Piano
                octave={synth.octave}
                activeNotes={synth.activeNotes}
                onNoteOn={synth.noteOn}
                onNoteOff={synth.noteOff}
            />
        </div>
    )
}
