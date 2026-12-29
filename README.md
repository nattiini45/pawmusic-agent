# Pawmusic Agent

Pawmusic Agent turns a typed or spoken music idea into a brief, a draft, structured feedback, a revised brief, and an editable Pawmusic project. Step 5 is the agent brain; StepAudio 3 Chat listens back and judges each draft.

## Current status

The Step Code probe verified the subscription CLI route for `step-5` and `stepaudio-3-chat`, including audio input through a CLI extension. The same route returns `404 model_invalid` for `stepaudio-3-music`, `stepaudio-3-tts`, `stepaudio-3-asr-max`, `stepaudio-3-gen`, and `stepaudio-3-realtime`.

## Realtime stretch

The realtime voice stretch is not implemented because `stepaudio-3-realtime` is not reachable through the allowed Step Code CLI route and the plugin API has no subscription model-call interface. A regression test keeps `capabilities.realtime` false on every bridge. The core loop remains fully usable without realtime; a future supported bridge can add the capability without changing the music loop.

This repository does not use an API key, read session credentials, or call the StepFun HTTP API directly. Live music generation and TTS therefore fail with explicit capability errors until the subscription route exposes those models. Replay mode exercises the full planning, judging, revision, and export path with recorded probe transcripts and a clearly labeled local WAV.

See [the probe report](docs/stepcode-probe.md) and [decisions](docs/decisions.md) for evidence.

## Architecture

```text
src/core/       Step Code-independent brief, validation, prompts, run store, and loop
src/bridges/    StepCodeBridge plus CLI, plugin, and replay implementations
src/pawmusic/   Adapter that writes Pawmusic project files
src/cli.ts      CLI fallback and local demo entry point
fixtures/       Recorded probe transcripts and the demo draft
tests/          Quota-free unit and integration tests
```

The core depends only on the `StepCodeBridge` interface. The production bridge launches the installed Step Code CLI with argument arrays, captures JSONL, and extracts the final assistant message. Audio judging uses the bundled `before_provider_request` extension to add an `input_audio` block without handling credentials.

## Step Code plugin launcher

The source under [plugins/pawmusic-agent](plugins/pawmusic-agent/step.plugin.json) exposes a Pawmusic Agent skill for Step Code Desktop. It is plugin-first at the user interface layer and uses the CLI fallback for model calls because declarative plugins cannot invoke subscription models directly. Local installation and the Desktop trial are pending; see [the plugin README](plugins/pawmusic-agent/README.md).

## Requirements

- Node.js 22.19 or newer
- Step Code CLI 1.1.3 or newer for live Step 5 and Chat calls
- An active Step Plan subscription for live calls

## Install and check

```bash
npm install
npm run check
npm run build
```

## Quota-free demo

```bash
npm run demo -- --idea "lo-fi intro, sadder chorus"
```

The demo runs three judged drafts, writes `runs/<timestamp>/result.json`, copies the local demo WAV for each round, exports `runs/<timestamp>/pawmusic/`, and prints the replayed briefs, judgements, summaries, and project path. It does not consume subscription quota and does not claim that StepAudio 3 Music generated the WAV.

See the observed [sample replay run](docs/sample-run.md) for the final brief, scores, round summary, and real-engine Pawmusic validation.

## Pawmusic export

Each run exports a Pawmusic project containing:

```text
pawmusic/
  song.json
  memory.md
  .gitignore
  pawmusic-agent.json
  midi/
  stems/
  takes/
  renders/
  recordings/
```

The adapter writes `schema_version: 1` and `sound: 3`. Stereo-only drafts become one `stem` track with `engine: {"type":"audio"}`; stems and MIDI become one track per asset. Audio is copied into `recordings/` with a content-hash filename, matching the engine's ingest convention. The exported demo project was loaded successfully with the real Pawmusic engine's `project.load_song`, with no missing or changed recordings.

## Run commands

Typed idea through the live CLI bridge:

```bash
npx tsx src/cli.ts run --idea "lo-fi intro, sadder chorus"
```

Spoken idea through the live CLI bridge:

```bash
npx tsx src/cli.ts run --audio "idea.wav"
```

The live command fails before making a model call when the selected bridge lacks music generation. This preserves subscription quota and makes the current blocker explicit. Use `demo` for the complete quota-free path.

## Inspect bridge capabilities

```bash
npx tsx src/cli.ts capabilities --bridge replay
npx tsx src/cli.ts capabilities --bridge cli
npx tsx src/cli.ts capabilities --bridge plugin
```

## Security boundaries

- No API keys or bearer tokens are accepted by this package.
- Step Code owns authentication and subscription accounting.
- The CLI bridge never reads `auth.json` or other credential files.
- Unsupported music, TTS, and realtime operations fail explicitly rather than substituting another model.

## Development

Tests replay fixtures under `fixtures/transcripts/`; they do not make live model calls. Run artifacts are ignored by Git and stay under `runs/`.

Progress and blockers are tracked in [docs/PROGRESS.md](docs/PROGRESS.md).
