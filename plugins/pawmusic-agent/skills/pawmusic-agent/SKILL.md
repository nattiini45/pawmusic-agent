---
name: pawmusic-agent
description: Turn a typed or spoken music idea into a judged, revised Pawmusic project using Step Code and the user's Step Plan audio models.
---

# Pawmusic Agent

Use the `pawmusic-agent` CLI for all model calls. Declarative Step Code plugins cannot invoke subscription models directly, so this skill is the plugin-first launcher for the local CLI.

## Rules

- Use the CLI's `step-plan` bridge for audio calls; it enforces the Step Plan endpoints.
- Never ask for, print, or store `STEP_API_KEY`. The CLI reads it from the environment and keeps it in memory.
- Never read or print Step Code bearer tokens or session credentials.
- Use Step 5 for planning, revision, and round summaries.
- Use StepAudio 3 Chat for audio judgement.
- Use StepAudio 3 Music for drafts, StepAudio 3 ASR Max for spoken input, and StepAudio 3 TTS for round summaries.
- If a capability fails, report the exact error. Do not substitute another model or claim a demo WAV was model-generated.

## Commands

Run a live typed idea:

```bash
pawmusic-agent run --idea "lo-fi intro, sadder chorus"
```

Run a spoken idea:

```bash
pawmusic-agent run --audio "idea.wav"
```

Run the quota-free replay demo:

```bash
pawmusic-agent demo --idea "lo-fi intro, sadder chorus"
```

Recreate a judged draft as editable Pawmusic MIDI and compare the render with the original:

```bash
pawmusic-agent recreate --run-dir runs/<timestamp> --engine-dir /path/to/Pawmusic --max-rounds 2
```

Use `--bridge replay` for a quota-free recreation. The engine directory can also come from `PAWMUSIC_ENGINE_DIR`.

Inspect the live bridge before a run:

```bash
pawmusic-agent capabilities --bridge step-plan
```

Return the run directory, final scores, summary, and Pawmusic project path to the user. For `recreate`, also return the MIDI project, render path, fidelity scores, and whether the judge was satisfied. Keep each run to at most three judged drafts.
