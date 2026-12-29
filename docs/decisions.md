# Decisions

## ADR-001: Use the Step Code CLI bridge

**Status:** Accepted
**Date:** 2026-12-29

The plugin route is declarative and has no supported model-invocation API. Its `entry` field is recorded but not executed. A real plugin probe loaded a skill but did not run the entry script.

The CLI reaches `step-5` and `stepaudio-3-chat` through the existing Step Plan session. A CLI extension can attach WAV/MP3 audio to `stepaudio-3-chat` by rewriting the chat-completions payload inside Step Code. This keeps credential handling inside Step Code and avoids direct StepFun HTTP calls.

**Consequence:** `StepCodeBridge` is the core boundary. `CliBridge` is the production implementation. `PluginBridge` remains as an explicit unsupported adapter so a future host API can be added without changing the core.

## ADR-002: Judge with StepAudio 3 Chat through a CLI extension

**Status:** Accepted
**Date:** 2026-12-29

`stepaudio-3-chat` is reachable through the CLI and returned valid structured judgements for a real 12-second WAV. The CLI's normal `@audio` path does not attach audio, so the bridge ships a small TypeScript extension that adds an `input_audio` content block in `before_provider_request`.

The judge returns integer scores from 1–10 for `melody`, `arrangement`, `mix`, and `fit_to_brief`, plus exactly three concrete fixes.

## ADR-003: Use StepAudio 3 Chat as the speech-input fallback

**Status:** Accepted
**Date:** 2026-12-29

`stepaudio-3-asr-max` returned `404 model_invalid` through the allowed CLI route. Rather than handle credentials or call the ASR HTTP endpoint directly, typed input remains primary and audio input uses `stepaudio-3-chat` with the same extension mechanism.

The transcription is treated as an idea, not as authoritative text. Step 5 still plans the brief from it.

## ADR-004: Unsupported audio operations fail explicitly

**Status:** Accepted
**Date:** 2026-12-29

The following were not reachable through the allowed plugin or CLI route:

- `stepaudio-3-music`
- `stepaudio-3-tts`
- `stepaudio-3-asr-max`
- `stepaudio-3-gen`
- `stepaudio-3-realtime`

Music was attempted three ways: the documented ID, the preview ID, and a provider-prefixed ID. All returned `404 model_invalid`.

The bridge exposes typed errors for these capabilities. It never substitutes a different model, never reads `auth.json`, and never calls StepFun HTTP directly.

A replay/demo mode uses the real recorded Step 5 and StepAudio 3 Chat transcripts from the probe plus a clearly labeled local WAV draft. This exercises the loop and Pawmusic export without claiming that StepAudio 3 Music generated the draft.

## ADR-005: Pawmusic exports a stereo audio track when no stems or MIDI exist

**Status:** Accepted
**Date:** 2026-12-29

StepAudio 3 Music documentation describes one mixed audio output, native 48 kHz stereo, with no stem or MIDI output. The adapter therefore writes a Pawmusic `stem` track whose engine is `{"type":"audio"}` and copies the mix into `recordings/` with a content-hash filename.

If a future bridge returns stems or MIDI, the adapter writes one track per file. The current live bridge cannot reach the music model, so the stereo path is the expected integration shape.

## ADR-006: Three judged drafts maximum

**Status:** Accepted
**Date:** 2026-12-29

A run creates at most three drafts. Each draft is judged. The loop stops early when the average score is at least 8.0 and no category is below 7. Otherwise Step 5 revises the brief and the next draft is generated.

This is the simplest deterministic reading of “until the judge is satisfied or 3 rounds pass.”

## ADR-007: TypeScript core with replayable bridge transcripts

**Status:** Accepted
**Date:** 2026-12-29

The core is a TypeScript package with no Step Code imports. Model access sits behind `StepCodeBridge`. Tests use recorded transcripts and local fixtures; they do not consume subscription quota.

The CLI bridge launches `step` with argument arrays, captures JSONL, and extracts the final assistant message. Prompt files are used for reliable Windows quoting.

## ADR-008: Stacked feature branches and draft PRs

**Status:** Accepted
**Date:** 2026-12-29

Each implementation step gets a feature branch and a draft PR. The repository was empty, so the first pushed branch became the repository default branch and no `main` ref exists. Creating `main` would require pushing to `main`, which is forbidden.

Branches are therefore stacked: each draft PR targets the previous step branch. The probe-step PR cannot be opened because there is no distinct base ref; this is recorded in `docs/PROGRESS.md`. The scaffold PR targets `probe/stepcode-pawmusic`.

## ADR-009: Ship a declarative plugin launcher around the CLI bridge

**Status:** Accepted
**Date:** 2026-12-29

The product remains plugin-first at the user interface layer. The plugin contributes a skill that instructs Step Code to run the `pawmusic-agent` CLI. It does not execute an entry script, call models itself, or handle credentials.

This preserves the plugin experience without pretending the declarative plugin API has a subscription model-call interface. The CLI remains the only production model bridge until Step Code exposes a supported plugin API.

## ADR-010: Save text summaries when TTS is unavailable

**Status:** Accepted
**Date:** 2026-12-29

The loop always asks the bridge to summarize each round. If speech synthesis is unavailable or raises `UnsupportedCapabilityError`, the run records `speech.status: "unsupported"` and keeps the text summary instead of failing the music loop.

This is the smallest honest fallback while `stepaudio-3-tts` remains unreachable through the allowed Step Code route. A future bridge can return `speech.status: "generated"` without changing the core loop.

## ADR-011: Defer the realtime stretch behind an explicit capability blocker

**Status:** Accepted
**Date:** 2026-12-29

`stepaudio-3-realtime` returned `404 model_invalid` through the allowed Step Code CLI route. The declarative plugin API has no supported subscription model-call interface, and the project will not use an API key or direct StepFun HTTP calls to work around that.

No realtime implementation is shipped in this build. Every bridge reports `capabilities.realtime: false`, guarded by a regression test. The core music loop does not depend on realtime and remains complete. A future bridge can add realtime support behind the existing capability boundary without changing the core loop.
