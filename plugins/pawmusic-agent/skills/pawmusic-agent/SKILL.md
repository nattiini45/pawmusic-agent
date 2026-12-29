---
name: pawmusic-agent
description: Turn a typed or spoken music idea into a judged, revised Pawmusic project using Step Code and the user's Step Plan audio models.
---

# Pawmusic Agent

Use the `pawmusic-agent` CLI for all model calls. Declarative Step Code plugins cannot invoke subscription models directly, so this skill is the plugin-first launcher for the local CLI.

## Live companion

At the start of a Pawmusic task, call the Pawmusic Live MCP tool `pawmusic_live_watch` with `workspaceDir` set to the current workspace and `open` set to `true`. If the task targets an existing run, also set `runDir` to that run directory. The connector is published as `pawmusic-agent__pawmusic`. This requests the local companion beside Step Code and watches run artifacts as they are written.

If the tool is unavailable, continue with the CLI and report that the live companion could not start. Never read or print credentials to make the connector work.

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

Use `--bridge replay` for a quota-free recreation. The engine directory can also come from `PAWMUSIC_ENGINE_DIR`. Before running `recreate`, call `pawmusic_live_watch` again with the same `workspaceDir` and the source run directory as `runDir` so an older run cannot be replaced by a newer unrelated run.

Inspect the live bridge before a run:

```bash
pawmusic-agent capabilities --bridge step-plan
```

After a run or recreation, call `pawmusic_live_refresh` and return the companion URL with the run directory, final scores, summary, and Pawmusic project path.

Return the run directory, final scores, summary, companion URL, and Pawmusic project path to the user. For `recreate`, also return the MIDI project, render path, fidelity scores, and whether the judge was satisfied. Keep each run to at most three judged drafts.
