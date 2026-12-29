# Sample live Step Plan run

Date: 2026-12-29

## Input

```text
lo-fi intro, sadder chorus
```

## Observed flow

- Bridge: `step-plan`
- Step 5 brief: **Rain on the Window**, lo-fi hip hop, 72 BPM, A minor, 26-second target.
- Music model: `stepaudio-3-music`, live instrumental WAV.
- Music output: 139.12 seconds, 48 kHz, stereo, 16-bit PCM.
- Chat judgement: melody 7, arrangement 7, mix 7, fit to brief 9.
- Step 5 summary: “Round 1 averaged 7.5/10, with a strong fit to the brief. Raise the chorus lead by 1–2 dB so the longing melody cuts through the widened chords.”
- TTS: `stepaudio-3-tts` generated a 12.16-second, 24 kHz mono WAV.
- Pawmusic export: one audio track, `recordings/mix-a9164a1b.wav`.

The real Pawmusic engine loaded the project with `project.load_song`; `recordings.problems` reported no missing or changed recordings.

## Audio QA

| Asset | Duration | Integrated loudness | True peak | Result |
| --- | ---: | ---: | ---: | --- |
| Music draft | 139.12 s | -13.4 LUFS | +0.2 dBFS | Clipping risk; not production-audio-approved |
| Round summary | 12.16 s | -25.9 LUFS | -7.1 dBFS | Pass |

The Music model ignored the 26-second target and produced a 2:19 track, which is consistent with the documented inability to control duration precisely. The draft also exceeds 0 dBFS true peak, so the next audio iteration needs output headroom control before release.

## Spend

- Owner-approved cap: US$50 equivalent.
- Measured plan usage: 1,679,483 Credits, approximately US$0.2399 at 7M Credits per USD.
- Remaining cap after pilot: approximately US$49.7601.
- No credential values were printed or stored.

Private run artifacts, provenance sidecars, audio QA evidence, and the spend ledger are under ignored `.pawstack/audio-pilot/` and `.pawstack/spend.json`.
