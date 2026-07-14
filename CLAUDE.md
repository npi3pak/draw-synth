# CLAUDE.md

Guidance for working in this repository.

## What this is

Draw Synth — a drawing-driven wavetable synthesizer. The user draws waveforms
and modulation shapes on canvases and plays them from the keyboard. Web Audio
under the hood. The original concept (Russian) is in `concept.md`.

## Commands

The app lives in `react-mwp/`. Run everything from there:

```bash
cd react-mwp
npm install
npm run dev       # Vite dev server (default http://localhost:5173)
npm run build     # tsc -b && vite build  — use this to type-check
npm run preview   # preview the production build
```

There is no test suite or linter configured. `npm run build` is the correctness
gate — it type-checks with `strict` + `noUnusedLocals`/`noUnusedParameters`.

## Architecture

Hard rule: **the synth engine is framework-agnostic**. Everything in
`src/synth/` is plain TypeScript with zero React imports. The single bridge to
React is `src/hooks/useSynth.ts`. Keep it that way — do not import React or DOM
component code into `src/synth/`.

Layers:

- `src/synth/` — the engine.
  - `types.ts` — shared types and constants (`WAVE_RESOLUTION`,
    `STAGE_RESOLUTION`, `LFO_RESOLUTION`, `LFO_SYNCS`).
  - `curve.ts` — the approximation layer. Waveforms and envelope stages are
    fixed-length `Float32Array`s in `[0,1]`. Provides `sampleAt`, `morph`,
    `paintLine`, and wave/stage templates. This is the basis for morphing.
  - `wavetable.ts` — `buildPeriodicWave` turns a drawn cycle into a Web Audio
    `PeriodicWave` via a naive DFT.
  - `envelope.ts` — ADSR value math and `envelopeStateAt` (phase/value/progress
    at a given time), used for both playback and visualization.
  - `modulation.ts` — BPM→Hz (`lfoRateHz`), free-running `lfoPhase`, and
    `createLane`.
  - `voice.ts` — one playing note. Either **layered** (one oscillator per wave,
    summed) or **morph** (a single oscillator whose `PeriodicWave` is rebuilt
    from the morphed blend of adjacent waves).
  - `engine.ts` — `SynthEngine`: `AudioContext`, master + analyser, `voices`,
    `waveforms`, `lanes`, `bpm`. Key methods: `noteOn/noteOff`,
    `tickModulation` (called each frame), `morphedSamples`, `laneState`.
  - `notes.ts` — MIDI/frequency helpers, computer-keyboard mapping (C3 = MIDI
    48).
- `src/hooks/useSynth.ts` — mirrors engine state into React via
  `useSyncExternalStore`, wires keyboard input, and runs the
  `requestAnimationFrame` loop that calls `engine.tickModulation()`.
- `src/components/` — canvas view: `WavePanel`, `EnvelopePanel` (the modulation
  panel), `Oscilloscope`, `Piano`, and the `useCanvas` DPR-aware canvas helper.

### Modulation model

A `ModLane` has a `mode` (`env` | `lfo`) and a `target` (`amp` | `morph`). The
engine holds `lanes: { amp, morph }`. To add a modulation destination (e.g.
`pitch`): add the target id in `types.ts`, a lane in `engine.lanes`, apply it in
`tickModulation`, and add it to `TARGETS` in `EnvelopePanel.tsx`.

### Canvas conventions

Pointer Y is top=0, bottom=1. Amplitude/value is bottom=0, top=1, so drawing
code converts with `1 - pointerY` before storing into a samples array, and
rendering draws at `(1 - value) * height`. Getting this wrong inverts the curve.

## Code style

The user's global rules apply (see the global CLAUDE.md) and this repo follows
them:

- 4-space indentation for TS/JS.
- `const` everywhere it's viable; functional style.
- No comments unless genuinely necessary.
- Prefer separate guard `if` statements / early returns over `if/else`.

Colors are a neutral slate base with a single teal accent (`#56b6c2`) and a warm
amber (`#e5a94e`) reserved for playback/active feedback. Keep the palette
monotone-with-accents; avoid reintroducing a multi-neon look.
