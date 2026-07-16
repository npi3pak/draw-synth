import { useState } from 'react'
import { useSynth } from './hooks/useSynth'
import { TopBar } from './components/TopBar'
import { WavePanel } from './components/WavePanel'
import { FilterPanel } from './components/FilterPanel'
import { EnvelopePanel } from './components/EnvelopePanel'
import { Piano } from './components/Piano'

export const App = () => {
    const synth = useSynth()
    const [leftView, setLeftView] = useState<'wave' | 'filter'>('wave')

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
                    {leftView === 'wave' && (
                        <WavePanel
                            engine={synth.engine}
                            waveforms={synth.waveforms}
                            view={leftView}
                            onView={setLeftView}
                            onUpdate={synth.updateWave}
                            onAdd={synth.addWave}
                            onRemove={synth.removeWave}
                            onSemitones={synth.setSemitones}
                            onSetGain={synth.setWaveGain}
                            onSetType={synth.setWaveType}
                        />
                    )}
                    {leftView === 'filter' && (
                        <FilterPanel
                            engine={synth.engine}
                            view={leftView}
                            onView={setLeftView}
                            filters={synth.filters}
                            onChange={synth.setFilter}
                        />
                    )}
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
