# FretLab Live

A mobile-first guitar practice coach that listens through the microphone in real time. An independent portfolio project; no proprietary company data or code.

## Run locally

No packages or API keys are required. With Node.js 20+ and Python 3 installed:

```sh
npm test
npm run serve
```

Open `http://localhost:8000` and allow microphone access. On another device, serve the contents of `dist/` via **HTTPS** because browsers require a secure context for microphone permissions. The static files can be hosted on any HTTPS static host. Install the PWA from Safari's Share → Add to Home Screen or Chrome's install menu.

## What works

- **Learn:** advance only when the target pitch is heard, with manual skipping.
- **Practice / Perform:** timed sessions at a chosen tempo or the exercise tempo, with optional metronome, timing feedback and accuracy based on detected events.
- **Free play / tuner:** live chromatic pitch, cents deviation and input level.
- **Finger-specific visual feedback:** index red, middle purple, ring blue, pinky yellow; white for open strings. Digits accompany colors, and upcoming notes are previewed.
- **Custom exercises:** enter tablature such as `6:0 6:2:2 6:3:3 5:0`, or transcribe a short (≤45 s) monophonic guitar recording locally. A dynamic-programming fingering solver suggests playable strings, frets and fingers. Edit the transcription before practising it.
- **Adaptive feedback:** the coach uses actual matched, wrong and missed notes, timing and repeated mistakes; optional browser speech synthesis reads feedback aloud. No generative model or API is used in this version.
- **Progress:** finished sessions and custom exercises stay in browser storage. The microphone stream is not recorded or uploaded.

## Design

```
Web Audio microphone → bounded YIN-style pitch estimator → stable-pitch event gate
                                                         ↓
Local lesson engine → pitch/timing evaluation → adaptive feedback → UI & speech

Optional local audio → pitch segmentation → fingering dynamic program → custom lesson
```

The estimator downsamples audio, calculates a normalized difference curve, locates a candidate period and interpolates its minimum. The fingering algorithm searches possible string/fret/finger assignments with costs for hand-position changes, string crossings and high fret positions.

## Tests

`npm test` exercises the estimator at 44.1 kHz and 48 kHz on synthetic fundamental-plus-harmonic input, all six open strings, fretted pitches, silence rejection, pitch tolerances, repeated note gating, tablature validation, scoring and fingering consistency. These tests are not a benchmark of accuracy on every instrument or room.

## Current limitations and roadmap

- The first version recognizes **individual notes**. Polyphonic chords, source separation, fingerstyle voices and exact physical finger-position detection are not yet implemented.
- A suggested fingering is not necessarily the original fingering; the same pitch can occur on different strings. A microphone cannot distinguish every equivalent string/fret combination.
- Timing includes device/microphone/analysis latency, and can vary by device; calibration and audio-worklet streaming are future improvements.
- Spotify/YouTube links can be stored as references only. The app does not download, isolate or analyze streamed audio. Audio transcription is approximate and intended for recordings you are allowed to use.
- The in-browser coach is adaptive, rule-based and deliberately dependency-free. An optional conversational LLM coach and more advanced audio models are future work.
- Progress is device-local. Browser data clearing removes it. No accounts or cloud sync yet.

## Source layout

- `dist/index.html` / `dist/style.css`: responsive interface
- `dist/app.mjs`: browser app, microphone capture, lesson state and local data
- `dist/engine.mjs`: pure pitch detection, note gating, fingering and exercises
- `dist/sw.js` and `dist/manifest.webmanifest`: installable PWA shell
- `tests/engine.test.mjs`: dependency-free tests
