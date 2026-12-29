# MIDI recreation spec

Date: 2026-12-29

## Problem

The live loop currently exports the generated stereo mix as one audio track. The product should let a Step Code agent recreate the judged song as editable MIDI instruments in Pawmusic, then judge that reconstruction against the original draft.

## Decision

Add a post-processing `recreate` command that takes an existing run directory and produces a MIDI-only Pawmusic project plus a rendered comparison mix. Keep the existing music loop unchanged so replay and audio-only runs remain stable.

The pipeline has one owner per stage:

1. `MidiRecreationBridge` listens to the original draft with StepAudio 3 Chat and returns a compact musical analysis.
2. Step 5 maps that analysis to a validated `MidiArrangementPlan` using Pawmusic's built-in synth names.
3. `MidiWriter` serialises each track to a Standard MIDI File.
4. `PawmusicAdapter` writes MIDI tracks with the requested engine, gain, and pan.
5. `PawmusicRenderer` invokes the local engine CLI without modifying or vendoring it.
6. StepAudio 3 Chat sends both original and rendered audio in one request and scores fidelity against the original.
7. Step 5 revises the arrangement from the judge fixes, up to three rounds.

## Arrangement contract

```ts
interface MidiNote {
  startBeat: number;
  durationBeats: number;
  pitch: number;
  velocity: number;
}

interface MidiTrackPlan {
  id: string;
  name: string;
  role: "drums" | "bass" | "chords" | "lead" | "pad";
  instrument: "kit" | "sub_bass" | "pad" | "pluck" | "saw" | "square" | "triangle" | "sine";
  channel: number;
  gainDb: number;
  pan: number;
  notes: MidiNote[];
}

interface MidiArrangementPlan {
  bpm: number;
  bars: number;
  timeSignature: [number, number];
  tracks: MidiTrackPlan[];
  summary: string;
}
```

Validation bounds: 1–8 tracks, 0–4096 notes per track, pitch 0–127, velocity 1–127, channel 0–15, non-negative beats, duration at least 1/960 beat, and no notes past the planned song end. Drum tracks use channel 9 and instrument `kit`.

## Pawmusic mapping

- `kit` → `{ "type": "synth", "name": "kit", "preset": null, "params": {} }`
- `sub_bass` → `{ "type": "synth", "name": "sub_bass", "preset": null, "params": {} }`
- `pad` → `{ "type": "synth", "name": "pad", "preset": null, "params": { "attack_s": 0.18, "release_s": 0.35 } }`
- `pluck` → `{ "type": "synth", "name": "pluck", "preset": null, "params": { "tuning": "tuned" } }`
- `saw`, `square`, `triangle`, `sine` → same shape with the selected name and empty params.

The adapter writes one `midi` track per plan track. The original audio is not inserted into the MIDI project; it remains the comparison reference.

The exported song's `bpm`, `bars`, and `time_signature` come from the arrangement. This prevents the brief's estimated duration from drifting away from the MIDI tempo and note grid.

## Reconstruction judgement

The judge receives two ordered audio inputs: original first, reconstruction second. It returns integer scores from 1–10 for `fidelity`, `melody`, `rhythm`, `harmony`, `arrangement`, and `timbre`, plus exactly three concrete fixes. Satisfaction requires average at least 8 and no score below 7.

The prompt explicitly says the reconstruction is being compared to the original, not merely judged against the brief.

## CLI

```text
pawmusic-agent recreate --run-dir runs/<timestamp> --engine-dir <pawmusic-engine> [--bridge replay|cli] [--max-rounds 1..3]
```

The engine directory is explicit through `--engine-dir` or `PAWMUSIC_ENGINE_DIR`; the package never vendors or modifies the engine. The renderer uses an explicit `pythonBin`, then `PAWMUSIC_PYTHON`, then the engine's `.venv`/`venv`, then the system `python`. Missing engine dependencies fail with the captured renderer stderr.

The engine and Python are preflighted before the first model call. Existing non-empty `midi-recreation/` output is rejected before quota is spent; retries must use a fresh run directory. The renderer child environment excludes `STEP_API_KEY`, and renderer errors are redacted before they reach the CLI.

## Artifacts

```text
midi-recreation/
  result.json
  round-1/
    arrangement.json
    plan.transcript.json
    midi/*.mid
    pawmusic/
    renders/midi/master.wav
    judgement.json
    judge.transcript.json
```

## Failure modes and tests

- Invalid model JSON or out-of-range notes fail validation before writing MIDI.
- The MIDI writer is parsed back with Pawmusic's `midi_ops.read_midi` in integration tests.
- The renderer command is tested with a fake runner and a real local-engine smoke.
- The comparison prompt and multi-audio extension are tested without network.
- Missing engine directory, render failure, timeout, empty transcript, and judge failure are explicit errors.
- Replay fixtures exercise the full recreation loop without subscription quota.
- Missing model summaries are normalised to a deterministic description so a non-critical metadata omission does not discard an otherwise valid arrangement.
- Track ids are restricted to safe filename characters, same-pitch overlaps are rejected, and non-drum tracks cannot use the percussion channel or `kit`.
- Revision rounds receive the previous arrangement so Step 5 edits the existing plan instead of regenerating from scratch.
- Replay results are labeled as recorded transcripts in both the result and Pawmusic provenance.
- The live pilot is recorded in `docs/sample-midi-recreation-run.md`; it proves the functional path but does not approve the current reconstruction quality.

## Out of scope

- Sample-accurate audio-to-MIDI transcription.
- Drum stem separation or MIDI extraction from the original file format.
- Replacing the original audio draft in the existing run.
- Realtime and Gen.
