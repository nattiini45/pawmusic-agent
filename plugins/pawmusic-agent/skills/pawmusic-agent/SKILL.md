---
name: pawmusic-agent
description: Turn a typed or spoken music idea into a judged, revised Pawmusic project using the user's Step Plan through Step Code.
---

# Pawmusic Agent

Use the `pawmusic-agent` CLI for all model calls. Declarative Step Code plugins cannot invoke subscription models directly, so this skill is the plugin-first launcher for the CLI fallback.

## Rules

- Never call the StepFun HTTP API directly.
- Never ask for, read, print, or store an API key, bearer token, or session credential.
- Use Step 5 for planning, revision, and round summaries.
- Use StepAudio 3 Chat for audio judgement and speech-input fallback.
- If music or TTS is unavailable, report the exact capability error. Do not substitute another model or claim a demo WAV was model-generated.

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

Inspect the live bridge before a run:

```bash
pawmusic-agent capabilities --bridge cli
```

Return the run directory, final scores, summary, and Pawmusic project path to the user. Keep each run to at most three judged drafts.
