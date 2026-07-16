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
- **Modulation lanes** — `Amp`, `Osc morph`, `Flt morph`, `Flt1`, `Flt2`, each
  switchable between:
  - **ENV** — a one-shot drawn ADSR;
  - **LFO** — a looping drawn shape, synced to a global **BPM** (`1/1 … 1/16`
    plus triplets), with a depth control.
- **Wave morphing** — enable the `Osc morph` lane and voices play a single
  oscillator whose waveform is the sample-domain blend of adjacent drawn waves;
  the lane sweeps the blend position (LFO scan or one-shot envelope).
- **Noise layer** — any wave slot can be switched to white noise, with a
  per-wave volume slider.
- **Drawable filters** — two serial filter banks (off by default); draw the
  magnitude response (MS-20-style LP/HP presets), stack up to 4 shapes and
  morph between them via the `Flt morph` lane, modulate cutoff via `Flt1`/`Flt2`.
- **Patch presets** in the top bar (load/save whole patches), plus separate
  envelope, LFO-shape, and filter-shape presets with user save.
- **Oscilloscope** in the top bar showing the live output waveform.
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
  PORTING.md            iOS/Swift porting guide (core → SPM, web → AVAudioEngine)
  src/
    synth/
      core/             Pure, platform-agnostic layer (no Web Audio / DOM)
        types.ts          Shared types + resolution constants
        limits.ts         Hard caps: waves, filter shapes, voices, harmonics
        curve.ts          Sampled-array approximation, interpolation, morph, templates
        envelope.ts       ADSR math + envelope presets
        modulation.ts     BPM↔Hz, LFO phase, lane factory, LFO shape presets
        filter.ts         Drawn magnitude response: morph, cutoff shift, band gains
        wavetable.ts      DFT of a drawn cycle (twiddle table, harmonic cap)
        notes.ts          MIDI/frequency helpers, keyboard mapping
        presets.ts        Deep clone + full patch builders
      web/              Web Audio adapter (replaced wholesale on iOS)
        engine.ts         Node graph, voices, stealing, modulation tick
        voice.ts          Oscillators / noise / morph osc per note
        filterBank.ts     24 cascaded peaking biquads per filter
        periodicWave.ts   Harmonics → PeriodicWave
    hooks/
      useSynth.ts       Binds the engine to React (state, input, rAF tick)
    components/         View layer (canvas panels, piano, scope, top bar)
    App.tsx
```

## Architecture notes

- **core / web split** — `src/synth/core/` is pure TypeScript (typed arrays +
  Math) and is the portable spec for the planned iOS port; `src/synth/web/` is
  the Web Audio backend. `npm run check:core` fails the build if core touches
  a platform API. See `react-mwp/PORTING.md` for the Swift mapping.
- **Engine / view separation** — the React side talks to the engine only
  through `useSynth`.
- **Approximation for morphing** — everything drawable is a fixed-length
  `Float32Array`, so any two shapes interpolate (`morph`): osc waveforms and
  filter responses both morph, driven by dedicated modulation lanes.
- **Modulation model** — a lane (`ModLane`) has a mode (`env` | `lfo`) and a
  target (`amp`, `morph`, `filterMorph`, `filter1`, `filter2`). Adding a new
  target is one entry in `engine.lanes` and one in the Mod panel's list.
- **Limits** — `core/limits.ts` caps waves (4), filter shapes (4), voices
  (8, oldest-note stealing) and DFT harmonics (128) to bound the DSP cost.
- **Real-time updates** — `useSynth` runs a `requestAnimationFrame` loop
  calling `engine.tickModulation()`, which rebuilds morph waveforms (throttled
  by an epsilon, shared across voices in LFO mode), drives the amp LFO, and
  updates filter responses.

## License

MIT
