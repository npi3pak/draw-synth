# Draw Synth

A drawing-driven wavetable synthesizer. Both the waveform and the modulation
envelopes are defined by **drawing on a canvas** — sketch a single cycle, sketch
an ADSR shape, or draw an LFO curve, and play it from your computer keyboard.

Built with React + TypeScript + Tailwind, on top of the Web Audio API. The
synth engine is a standalone, framework-agnostic module; the React layer only
renders it and forwards input.

## Features

- **Draw the waveform** — sketch one period on a dark canvas over a faint sine
  template. Draw / erase / clear / reset-to-sine tools.
- **Layer multiple waves** — add waves with `+`; they play simultaneously, each
  with its own pitch offset (default note C3).
- **Draw the amp envelope** — full ADSR shown as one assembled curve; edit the
  Attack / Decay / Release curves and the Sustain level; set each stage length
  in milliseconds. The active stage lights up over the drawn curve while a note
  plays.
- **Modulation lanes** — `Amp` and `Morph`, each switchable between:
  - **ENV** — a one-shot drawn ADSR;
  - **LFO** — a looping drawn shape, synced to a global **BPM** (`1/1 … 1/16`
    plus triplets), with a depth control.
- **Wave morphing** — enable the `Morph` lane and voices play a single
  oscillator whose waveform is the sample-domain blend of adjacent drawn waves;
  the lane sweeps the blend position (LFO scan or one-shot envelope).
- **Oscilloscope** strip showing the live output waveform.
- **Playable piano** — mouse, or computer keys `A W S E D F T G Y H U J K`
  (white/black), `Z` / `X` to shift octave.

## Getting started

```bash
cd react-mwp
npm install
npm run dev      # http://localhost:5173
```

```bash
npm run build    # type-check + production build to dist/
npm run preview  # serve the build
```

Requires Node 18+.

## Project structure

```
concept.md              Original design concept (RU)
react-mwp/
  src/
    synth/              Framework-agnostic audio engine
      types.ts            Shared types + resolution constants
      curve.ts            Sampled-array approximation, interpolation, morph, templates
      wavetable.ts        Build a Web Audio PeriodicWave from a drawn cycle (DFT)
      envelope.ts         ADSR shaping + per-time envelope state
      modulation.ts       BPM↔Hz, LFO phase, modulation-lane factory
      voice.ts            A playing note: layered or morph oscillators + amp gain
      engine.ts           AudioContext, voices, lanes, morph, modulation tick
      notes.ts            MIDI/frequency helpers, keyboard mapping
    hooks/
      useSynth.ts         Binds the engine to React (state, input, rAF tick)
    components/           View layer (canvas panels, piano, scope)
    App.tsx
```

## Architecture notes

- **Engine / view separation** — everything in `src/synth/` is plain TypeScript
  with no React dependency. `useSynth` is the only bridge.
- **Approximation for morphing** — waveforms and envelope stages are stored as
  fixed-length `Float32Array`s (`curve.ts`), so any two can be linearly
  interpolated (`morph`). This is what makes wave morphing possible and keeps
  the door open for envelope morphing.
- **Modulation model** — a lane (`ModLane`) has a mode (`env` | `lfo`) and a
  target (`amp` | `morph`). Adding a new target (e.g. `pitch` for vibrato) is
  one entry in `engine.lanes` and one in the panel's target list.
- **Real-time updates** — `useSynth` runs a `requestAnimationFrame` loop calling
  `engine.tickModulation()`, which rebuilds morph waveforms and drives the amp
  LFO on live voices.

## License

MIT
