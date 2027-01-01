# Pawmusic Agent

Pawmusic Agent turns a typed or spoken music idea into a brief, a draft, structured feedback, a revised brief, and an editable Pawmusic project. Step 5 is the agent brain; StepAudio 3 Chat listens back and judges each draft. A separate `recreate` command can turn a judged draft into editable Pawmusic MIDI and judge the rendered reconstruction against the original audio.

## Current status

The live `step-plan` bridge combines Step Code with the documented Step Plan audio API. Step 5 and StepAudio 3 Chat still run through the Step Code CLI; StepAudio 3 Music, TTS, and ASR Max use `https://api.stepfun.ai/step_plan/v1/audio/...`, so usage draws from Step Plan Credits rather than pay-as-you-go billing.

`run` defaults to `step-plan`. The chat-only `cli` bridge remains available for probing or restricted environments, and `demo` remains quota-free.

The MIDI recreation path is implemented and live-tested end to end. The functional pilot passed, but the audio judge scored fidelity low, so the current built-in synth reconstruction is not yet a quality-approved replacement for the generated draft. See the [sample MIDI recreation run](docs/sample-midi-recreation-run.md).

## Realtime stretch

The realtime voice stretch is not implemented. Step Plan includes `stepaudio-3-realtime`, but the current bridge does not open the documented WebSocket. A regression test keeps `capabilities.realtime` false on every bridge. The core loop remains fully usable without realtime; a future bridge can add the capability without changing the music loop.

Live runs require a personal StepFun API key in `STEP_API_KEY`. The key is read only at runtime, is never written to run artifacts or logs, and is redacted from errors. Replay mode remains available without a key and exercises the full planning, judging, revision, and export path with recorded probe transcripts and a clearly labeled local WAV.

See [the probe report](docs/stepcode-probe.md) and [decisions](docs/decisions.md) for evidence.

## Architecture

```text
src/core/       Step Code-independent brief, validation, prompts, run store, and loop
src/bridges/    StepCodeBridge plus CLI, plugin, replay, and Step Plan implementations
src/pawmusic/   Adapter that writes Pawmusic project files
src/cli.ts      CLI fallback and local demo entry point
fixtures/       Recorded probe transcripts and the demo draft
tests/          Quota-free unit and integration tests
```

The core depends only on the `StepCodeBridge` interface. `StepPlanBridge` delegates Step 5 and Chat calls to `CliBridge`, which launches the installed Step Code CLI with argument arrays and captures JSONL. Audio judging uses the bundled `before_provider_request` extension to add an `input_audio` block. Music, TTS, and ASR use a separate audio client restricted to the Step Plan base URL.

## Step Code Desktop plugin

The source under [plugins/pawmusic-agent](plugins/pawmusic-agent/step.plugin.json) exposes the Pawmusic Agent skill and a live companion window. It is plugin-first at the user-interface layer while model calls use the local CLI. The companion watches run artifacts over a loopback-only server and shows planning, drafting, judging, export, MIDI reconstruction, rendering, scores, audio, tracks, and project paths.

Step Code Desktop 1.1.3 has no supported custom sidebar or MCP Apps renderer, so the companion is a separate Chrome/Edge app window. On Windows the plugin makes a best-effort attempt to place it beside Step Code.

Build and package the plugin:

```bash
npm install
npm run check
npm run build
npm link
npm run package:plugin
npm run verify:plugin
```

In Step Code Desktop, choose **Plugins → New → Import plugin**, select `dist/pawmusic-agent-0.3.0.zip`, and confirm plugin id `pawmusic-agent` version `0.3.0`. Start a new conversation, select the installed Pawmusic Agent skill, and send:

```text
Use Pawmusic Agent to run the quota-free replay demo for a lo-fi intro with a sadder chorus, and keep the live companion open.
```

The replay trial needs no API key and consumes no model quota. Live audio still uses the CLI's `step-plan` bridge: Step 5 and Chat run through Step Code, while Music/TTS/ASR use the Step Plan audio endpoint. Desktop import, MCP startup through Desktop, companion launch, and beside-chat placement remain owner-side checks until observed. Full prerequisites, MIDI trial steps, and security boundaries are in [the plugin README](plugins/pawmusic-agent/README.md).

## Requirements

- Node.js 22.19 or newer
- Step Code CLI 1.1.3 or newer for live Step 5 and Chat calls
- An active Step Plan subscription for live calls
- A personal StepFun API key in `STEP_API_KEY` for live Music, TTS, and ASR calls
- A local Pawmusic engine checkout for `recreate`; its `.venv` is used automatically, or set `PAWMUSIC_PYTHON`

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

See the [sample live Step Plan run](docs/sample-live-run.md) for the real Music/TTS pilot, judge scores, Pawmusic validation, audio QA, and measured plan usage.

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

## Recreate a run as Pawmusic MIDI

`recreate` analyses the final draft with StepAudio 3 Chat, asks Step 5 for a bounded MIDI arrangement, writes one Standard MIDI File per track, exports a MIDI-only Pawmusic project, renders it with the external engine, and judges the render against the original with both audio files in one Chat request. Step 5 revises from the judge fixes for up to three rounds.

```bash
npx tsx src/cli.ts recreate \
  --run-dir runs/<timestamp> \
  --engine-dir /path/to/Pawmusic \
  --max-rounds 2
```

The command defaults to the chat-only `cli` bridge. Use `--bridge replay` for a quota-free run with recorded transcripts. The engine directory can also come from `PAWMUSIC_ENGINE_DIR`. The renderer uses `PAWMUSIC_PYTHON` when set, otherwise the engine's `.venv`/`venv`, then the system `python`.

Outputs are written under `midi-recreation/` in the source run directory:

```text
midi-recreation/
  result.json
  round-1/
    arrangement.json
    midi/*.mid
    pawmusic/
    renders/midi/master.wav
    judgement.json
```

The Pawmusic song's BPM, bar count, and time signature come from the MIDI arrangement rather than the original brief, so the project timeline matches the generated MIDI. See the [MIDI recreation spec](docs/midi-recreation-spec.md) and [sample live pilot](docs/sample-midi-recreation-run.md).

The engine is preflighted before model calls, and an existing non-empty `midi-recreation/` directory is rejected before quota is spent. Use a fresh run directory for a retry.

## Run commands

Set `STEP_API_KEY` in the process environment or your secret manager before a live run. Do not put the key in a command, file, fixture, or commit.

Typed idea through the live Step Plan bridge:

```bash
npx tsx src/cli.ts run --idea "lo-fi intro, sadder chorus"
```

Spoken idea through the live Step Plan bridge:

```bash
npx tsx src/cli.ts run --audio "idea.wav"
```

The live command uses `step-plan` by default and fails before Step 5 if `STEP_API_KEY` is missing. Use `--bridge cli` for the chat-only probe bridge or `demo` for the complete quota-free path.

## Inspect bridge capabilities

```bash
npx tsx src/cli.ts capabilities --bridge replay
npx tsx src/cli.ts capabilities --bridge cli
npx tsx src/cli.ts capabilities --bridge step-plan
npx tsx src/cli.ts capabilities --bridge plugin
```

## Security boundaries

- The only accepted credential is `STEP_API_KEY`, read at runtime and never persisted or logged.
- Audio requests are restricted to `https://api.stepfun.ai/step_plan/v1`; there is no pay-as-you-go fallback.
- The package never reads Step Code OAuth tokens or `auth.json`.
- Provider errors redact authorization material and key-shaped values.
- Unsupported realtime operations fail explicitly rather than substituting another model.

## Development

Tests replay fixtures under `fixtures/transcripts/`; they do not make live model calls. Run artifacts are ignored by Git and stay under `runs/`.

Use [AGENTS.md](AGENTS.md) for agent-facing commands and conventions, and [CONTRIBUTING.md](CONTRIBUTING.md) for the PR workflow and definition of done.

Run the repeatable release gate with:

```bash
npm run release:check
```

Follow [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md) before tagging a release. The latest candidate evidence is in [docs/RELEASE_VALIDATION.md](docs/RELEASE_VALIDATION.md). Progress and blockers are tracked in [docs/PROGRESS.md](docs/PROGRESS.md).
