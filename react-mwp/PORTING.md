# Porting to iOS (Swift)

The synth is deliberately split so the port is a translation, not a redesign.

## What ports 1:1 — `src/synth/core/`

Pure TypeScript: typed arrays + `Math` only. `npm run check:core` enforces
that this layer never references Web Audio, DOM, or timers.

| core module | Swift translation |
| --- | --- |
| `types.ts` | structs/enums in a SPM package (`Waveform`, `Envelope`, `ModLane`, `FilterState`, `Patch`); `Float32Array` → `[Float]` / `ContiguousArray<Float>` |
| `limits.ts` | `enum Limits { static let maxWaves = 4 … }` |
| `curve.ts` | free functions; `createCycle` vs `createSamples` distinction must be preserved (period-correct sampling avoids DFT leakage) |
| `envelope.ts` | pure functions; `envelopeStateAt` drives both audio and UI highlight |
| `modulation.ts` | pure functions (BPM→Hz, phase) |
| `filter.ts` | pure functions; `responseGainsDb` is the single source of truth for band gains |
| `wavetable.ts` | replace the naive DFT with `vDSP_DFT`/`vDSP.FFT` (Accelerate); keep the `MAX_HARMONICS` cap |
| `notes.ts` | pure functions |
| `presets.ts` | value semantics make the deep-clone helpers unnecessary in Swift (structs copy), keep `PRESET_BUILDERS` |

## What is rewritten per platform — `src/synth/web/`

| web module | responsibility | iOS counterpart |
| --- | --- | --- |
| `engine.ts` | graph wiring, patch state, voices, `tickModulation` | `AVAudioEngine` (or an `AUAudioUnit` for an AUv3 target); state in an `ObservableObject`/`@Observable` model |
| `voice.ts` | oscillators/noise per note, envelope gain, kill/steal | `AVAudioSourceNode` per voice rendering from the wavetable, or a single source node mixing all voices in its render block (preferred on iOS) |
| `periodicWave.ts` | harmonics → `PeriodicWave` | additive table synthesis: render the capped harmonic set into a lookup table, interpolate in the render block |
| `filterBank.ts` | 24 peaking biquads | cascade of `vDSP.Biquad` (or hand-rolled biquads) in the render block; add a true bypass when disabled |

## Signal chain (keep identical)

```
voices → voiceBus → Filter1 → Filter2 → master → analyser/scope → out
```

Filters are last and default to transparent (all band gains 0 dB).

## UI mapping

- `useSynth` hook → `@Observable` view model; the rAF `tickModulation` loop →
  `CADisplayLink` (UI feedback) while audio-rate modulation moves into the
  render block (on iOS, modulate per render quantum, not per frame).
- Canvas panels → SwiftUI `Canvas`; keep the shared drawing conventions
  (value = 1 − pointerY, inner padding, glow accents).
- Piano/keyboard input → touch + hardware keyboard via `UIKeyCommand`.

## Rules that keep the port cheap

1. New DSP/state logic goes in `core/`, never in `web/`, unless it touches an
   audio node directly.
2. `web/` must stay thin: scheduling, node graph, parameter ramps.
3. Respect `limits.ts` in UI and engine both — the caps are sized for mobile
   CPU budgets (see below).

## Performance notes for iOS

- Morph rebuilds are the hottest path: DFT (`512 × 128` with twiddle table)
  per morph-position change, throttled by `MORPH_EPSILON` and shared across
  voices in LFO mode. On iOS use vDSP and precomputed wavetable mip-levels.
- 2 × 24 always-on biquads are fine on desktop; on iOS bypass disabled
  filter banks for real.
- `MAX_VOICES = 8` with oldest-note stealing keeps worst case at
  8 voices × 4 sources + 48 biquads.
