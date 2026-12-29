# Sample replay run

This is an observed quota-free run from the final build. It replays recorded Step 5 and StepAudio 3 Chat probe transcripts and uses a labeled local WAV. It is not StepAudio 3 Music output.

## Command

```bash
npm run demo -- --output .pawstack-tmp/final-demo --idea "lo-fi intro, sadder chorus"
```

## Result

- Run directory: `.pawstack-tmp/final-demo/runs/2026-12-29T19-29-37-351Z/`
- Judged drafts: 3
- Stopped because the three-round limit was reached, not because the judge was satisfied.
- Final brief: `Rainy Window`, lo-fi, sad, 80 BPM, A minor, 30 seconds.
- Final scores: melody 3, arrangement 2, mix 4, fit to brief 3.
- Speech: unsupported; each round saved a text summary.
- Pawmusic project: `.pawstack-tmp/final-demo/runs/2026-12-29T19-29-37-351Z/pawmusic/`

## Round summary

The replayed Step 5 summary was:

> Average score: 3/10. The most important fix is adding authentic lo-fi production elements—vinyl crackle, tape warmth/saturation, and soft drums at 80 BPM—plus clearer intro-to-chorus contrast with a sadder, lower-register melody and darker harmony.

The revised brief asked for a sparse, dusty electric-piano intro and a sadder, lower-register chorus with darker harmony, soft drums, and sub bass.

## Pawmusic validation

The exported project was loaded with the real Pawmusic engine's `project.load_song`:

```json
{
  "name": "Rainy Window",
  "bpm": 80,
  "bars": 10,
  "tracks": {
    "mix": {
      "kind": "stem",
      "source": "recordings/mix-571afa3e.wav",
      "engine": { "type": "audio" }
    }
  },
  "missing": [],
  "changed": []
}
```

The content-hash recording name comes from the local demo WAV and will differ for another draft.
