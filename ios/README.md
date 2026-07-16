# DrawSynth iOS

Native Swift port of the DrawSynth MWP: a drawing-driven wavetable synthesizer
for iPhone (landscape only), loadable both as a standalone app and as an
**AUv3 instrument** (`aumu` / `Dsyn` / `DrSy`) in any AU host (AUM, Logic,
GarageBand, Cubasis…).

The architecture mirrors `vinyl-scratch/ios`: XcodeGen project, a
`SharedFramework` with all synth/UI code, a thin app target, and a thin AU
extension target.

## Build

```bash
cd ios
xcodegen generate
open DrawSynth.xcodeproj
```

Set your development team on the three targets (or in `project.yml` →
`DEVELOPMENT_TEAM`), then run the `DrawSynth` scheme on a device or simulator.

CLI build:

```bash
xcodebuild -project DrawSynth.xcodeproj -scheme DrawSynth \
  -destination 'generic/platform=iOS Simulator' build CODE_SIGNING_ALLOWED=NO
```

## Targets

| Target | What it is |
| --- | --- |
| `SharedFramework` | All code: `Core/` (pure synth math, ported 1:1 from the web MWP), `Audio/` (render kernel + engine), `Models/`, `Views/` (SwiftUI), `IAP/`, `Utils/` |
| `DrawSynth` | Standalone app: hosts the kernel via `AVAudioSourceNode`, audio session, output recording |
| `DrawSynthAU` | AUv3 extension: `AUAudioUnit` subclass rendering the same kernel, MIDI in via render events, SwiftUI UI via `AUViewController` factory |

## Audio architecture

- `SynthState` — the shared render state (voices, wavetable mips, lane
  snapshots). UI thread publishes immutable `PatchSnapshot`s and note commands
  under `os_unfair_lock`; the render thread drains with **trylock only**
  (vinyl-scratch pattern, no blocking on the audio thread).
- `SynthDSP.process` — the render core: up to 12 voices, per-sample drawn ADSR
  (attack/decay/release are drawn curves), BPM-synced drawn LFOs, wave morphing
  as an exact crossfade of band-limited mip tables (morphing mips is linear, so
  no per-block table rebuilds), oldest-note stealing with click-free kill fades.
- Wavetables are anti-aliased: 8 band-limited mip levels per drawn wave,
  synthesized additively from a twiddle-table DFT (`Core/Wavetable.swift`),
  rebuilt off the render thread only when a wave is drawn.
- Recording (standalone only): tap on the mixer → 16-bit WAV → share sheet.

## UI (landscape, iPhone)

- Left: WAVE panel — draw/erase/clear/sine, up to 4 layered waves, ±semitones.
- Right: MOD panel — Amp / Morph lanes, ENV (drawn ADSR stages + ms) or LFO
  (drawn shape, `1/1…1/16` + triplets sync, depth), live playhead.
- Top bar: oscilloscope, BPM (drag the value), octave, REC.
- Bottom: 2-octave multi-touch keyboard with octave shift.
- Every canvas has an **expand** button (fullscreen editing) and a **lock**
  button (disables drawing). In fullscreen a thin keyboard strip stays at the
  bottom so the sound is always playable.

## IAP

`StoreManager`/`ProStatus` scaffolding is in place (StoreKit 2, app-group
`UserDefaults`), but **nothing is gated** — the synth is fully unlocked.

## Not ported yet

- AU `fullState` persistence (hosts get the default patch on reload).
- Patch preset slots.
