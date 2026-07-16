# CLAUDE.md

Guidance for working in this repository.

## What this is

Draw Synth — a drawing-driven wavetable synthesizer. The user draws waveforms,
envelopes, LFO shapes, and filter responses on canvases and plays them from the
keyboard. Web Audio under the hood. The original concept (Russian) is in
`concept.md`. The project is planned to be ported to iOS (Swift) — see
`react-mwp/PORTING.md`.

## Commands

The app lives in `react-mwp/`. Run everything from there:

```bash
cd react-mwp
npm install
npm run dev        # Vite dev server (default http://localhost:5173)
npm run build      # check:core && tsc -b && vite build — the correctness gate
npm run check:core # fails if src/synth/core references Web Audio / DOM
npm run preview    # preview the production build
```

There is no test suite or linter configured. `npm run build` type-checks with
`strict` + `noUnusedLocals`/`noUnusedParameters` and enforces core purity.

## Architecture

The synth is split into two layers with a hard boundary:

- **`src/synth/core/` — pure, platform-agnostic.** Plain TypeScript + typed
  arrays + Math. No Web Audio, no DOM, no React, no timers. This layer is the
  portable spec: it translates 1:1 to a Swift package for the iOS port.
  `npm run check:core` greps for forbidden identifiers and fails the build on
  violation. Do not add platform APIs here.
- **`src/synth/web/` — Web Audio adapter.** Everything that touches
  `AudioContext` lives here. The iOS port replaces this layer with an
  AVAudioEngine/AUAudioUnit backend.

### core/

- `types.ts` — all shared types (`Waveform`, `Envelope`, `ModLane`,
  `FilterState`, `Patch`) and resolution constants.
- `limits.ts` — hard caps: `MAX_WAVES` (4), `MAX_FILTER_SHAPES` (4),
  `MAX_VOICES` (8), `MAX_HARMONICS` (128), `MORPH_EPSILON`, stage-ms and BPM
  bounds. UI and engine both enforce them from here.
- `curve.ts` — the approximation layer. Everything drawable is a fixed-length
  `Float32Array` in `[0,1]`. `createSamples` (endpoint-inclusive, for
  envelopes/LFO/filter curves) vs `createCycle` (period-correct `i/n` phase,
  for single-cycle waveforms — using the wrong one causes DFT spectral leakage
  and audible distortion). `sampleAt`, `morph`, `paintLine`, templates.
- `envelope.ts` — ADSR value math, `envelopeStateAt`, `ENV_PRESETS`.
- `modulation.ts` — BPM→Hz, free-running `lfoPhase`, `createLane`,
  `LFO_SHAPE_PRESETS`.
- `filter.ts` — drawn magnitude response over log-frequency: `bandFreq`,
  `filterCurveAt` (shape morph), `shiftedCurveValue` (cutoff shift),
  `responseGainsDb` (curve → per-band dB), `FILTER_SHAPE_PRESETS`.
- `wavetable.ts` — `computeHarmonics`: DFT of a drawn cycle with a
  precomputed twiddle table, capped at `MAX_HARMONICS`.
- `notes.ts` — MIDI/frequency, key mapping (C3 = MIDI 48).
- `presets.ts` — deep clone helpers (typed arrays must be copied) and
  `PRESET_BUILDERS` for full patches.

### web/

- `periodicWave.ts` — `computeHarmonics` → `ctx.createPeriodicWave`.
- `filterBank.ts` — `FilterBank`: 24 cascaded peaking biquads set from
  `responseGainsDb` via `setTargetAtTime` ramps.
- `voice.ts` — one playing note: layered oscillators / noise sources / single
  morph oscillator + amp envelope gain. `killVoice` is the click-free fast
  kill used for retrigger and voice stealing.
- `engine.ts` — `SynthEngine`: graph
  `voices → voiceBus → FilterBank1 → FilterBank2 → master → analyser → out`,
  patch state, mod lanes, `tickModulation` (called each frame from the UI),
  voice stealing at `MAX_VOICES`, morph rebuild throttling
  (`MORPH_EPSILON`, shared `PeriodicWave` when the morph lane is in LFO mode).

### View layer

- `src/hooks/useSynth.ts` — the only bridge between React and the engine:
  `useSyncExternalStore` mirrors, keyboard input (held keys stored as
  key→midi so octave changes can't strand notes), the rAF loop calling
  `engine.tickModulation()`.
- `src/components/` — `TopBar` (presets/scope/bpm), `WavePanel`,
  `FilterPanel`, `EnvelopePanel` (the Mod panel), `Piano`, `Oscilloscope`,
  `useCanvas` (DPR-aware canvas + padded pointer mapping).

### Modulation model

A `ModLane` = mode (`env` | `lfo`) + target. Targets: `amp`, `morph`
(osc morph), `filterMorph` (filter-shape morph), `filter1`/`filter2` (cutoff).
To add a target: extend `ModTargetId`, add a lane in `engine.lanes` +
`presets.baseLanes`, apply it in `tickModulation`, list it in `TARGETS` in
`EnvelopePanel.tsx`.

### Canvas conventions

Pointer Y is top=0; stored values are bottom=0. Convert with `1 - pointerY`
when writing and `(1 - value) * height` when rendering. All drawing canvases
use an inner padding (`PAD = 20`) — pointer mapping and rendering must both
respect it (`pointerNorm(..., PAD)`).

## Code style

The user's global rules apply and this repo follows them:

- 4-space indentation for TS/JS.
- `const` everywhere viable; functional style.
- No comments unless genuinely necessary.
- Guard `if` / early return instead of `if/else`.

Colors: neutral dark palette inherited from the vinyl-scratch DARK theme —
bg `#090909`, panels `#0d0d0d`, lines `#1c1c1c`/`#282828`, accent `#e83535`
(red, drawn curves), playback accent `#e87d35` (orange), text `#e0e0d8`.
Fonts: Space Mono (body/mono), Orbitron (display labels). Keep the palette
monotone-with-accents.
