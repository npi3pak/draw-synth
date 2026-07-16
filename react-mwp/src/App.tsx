import { useSynth } from './hooks/useSynth'
import { TopBar } from './components/TopBar'
import { WavePanel } from './components/WavePanel'
import { EnvelopePanel } from './components/EnvelopePanel'
import { Piano } from './components/Piano'

export const App = () => {
    const synth = useSynth()

    return (
        <div className="h-full flex flex-col">
            <TopBar
                engine={synth.engine}
                bpm={synth.bpm}
                onBpm={synth.setBpm}
                octave={synth.octave}
            />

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

            <Piano
                octave={synth.octave}
                activeNotes={synth.activeNotes}
                onNoteOn={synth.noteOn}
                onNoteOff={synth.noteOff}
            />
        </div>
    )
}
