# Sample live MIDI recreation run

Date: 2026-12-29

## Input

The pilot reused the judged Music draft from `docs/sample-live-run.md` rather than generating another song.

- Source: 139.12-second, 48 kHz stereo StepAudio 3 Music WAV.
- Excerpt: first 20 seconds, attenuated by 1.5 dB, 48 kHz stereo 16-bit PCM.
- Reason: stay within the 30-second development limit and avoid the source's +0.2 dBFS true-peak overshoot.
- Excerpt SHA-256: `a83c5a662f821a7682ce599537cf8f0f911c3e16fab1dc00df094f153669372a`.

## Observed flow

- Bridge: `cli` for Step 5 and StepAudio 3 Chat.
- StepAudio 3 Chat analysis: 72 BPM, A minor, Am7–Fmaj7–Cmaj7–G6, dusty boom-bap groove, Rhodes, bass, and vinyl texture.
- Step 5 round 1: six bars, four MIDI tracks (`drums`, `bass`, `chords`, `pad`).
- Pawmusic render: real external engine, 48 kHz stereo float WAV.
- StepAudio 3 Chat judge: original excerpt first, reconstruction second.
- Step 5 round 2: revised extended chords, velocity variation, and pad layer.
- Pawmusic render and second comparison judge completed.

## Fidelity judgement

| Round | Fidelity | Melody | Rhythm | Harmony | Arrangement | Timbre | Satisfied |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | 4 | 5 | 3 | 4 | 3 | 2 | No |
| 2 | 4 | 5 | 4 | 5 | 4 | 3 | No |

The judge asked for warmer Rhodes-style timbre, deeper sub bass, more swing, extended jazz voicings, and atmospheric texture. The second round improved rhythm, harmony, arrangement, and timbre by one point each, but fidelity remained 4.

This is a functional pass, not a quality approval. The current built-in Pawmusic synths do not yet reproduce the generated draft closely enough.

## MIDI and render validation

- Nine MIDI files across both rounds passed Pawmusic `midi validate`.
- Every file reported `valid: true`, no validation errors, and zero hanging notes.
- The exported song timing matched the arrangement: 72 BPM, six bars, 4/4.
- The final render was 22.0 seconds: 20 seconds of arranged music plus the engine's 2-second tail.

## Audio QA

| Asset | Duration | Integrated loudness | True peak | Result |
| --- | ---: | ---: | ---: | --- |
| Original excerpt | 20.0 s | -16.0 LUFS | -1.5 dBFS | Reference |
| Final MIDI render | 22.0 s | -25.7 LUFS | -10.2 dBFS | No clipping; about 9.7 dB quieter than the reference |

The level mismatch and synthetic timbre are consistent with the low fidelity scores. Loudness matching and richer Pawmusic synth parameters are the next quality steps.

## Usage

The live pilot included two failed validation attempts before the successful run. All nine unique Step Code calls are recorded:

- 13,826 input tokens.
- 18,919 output tokens.
- 36,585 total tokens.
- 166.5 seconds total model latency.
- Step Code reported zero monetary cost for every call because the calls used the active Step Plan session.

A direct Step Plan credit-balance probe was unavailable because `STEP_API_KEY` was unset in the shell. No credential was recovered, printed, or stored. The approved US$50 cap and prior measured audio spend are unchanged in the private ledger.

## Evidence

Private run artifacts, transcripts, provenance, MIDI validation, render receipts, and usage summaries are under ignored `.pawstack/audio-pilot/midi-recreation/`. The reproducible command was:

```bash
node dist/cli.js recreate \
  --run-dir .pawstack/audio-pilot/midi-recreation/run-3 \
  --engine-dir /path/to/Pawmusic \
  --bridge cli \
  --max-rounds 2
```
