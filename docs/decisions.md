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

**Status:** Superseded by ADR-012
**Date:** 2026-12-29

`stepaudio-3-asr-max` returned `404 model_invalid` through the allowed CLI route. Rather than handle credentials or call the ASR HTTP endpoint directly, typed input remains primary and audio input uses `stepaudio-3-chat` with the same extension mechanism.

The transcription is treated as an idea, not as authoritative text. Step 5 still plans the brief from it.

## ADR-004: Unsupported audio operations fail explicitly

**Status:** Superseded by ADR-012
**Date:** 2026-12-29

The following are included in Step Plan but are not reachable through the allowed plugin or CLI route:

- `stepaudio-3-music`
- `stepaudio-3-tts`
- `stepaudio-3-asr-max`
- `stepaudio-3-gen`
- `stepaudio-3-realtime`

Music was attempted three ways: the documented ID, the preview ID, and a provider-prefixed ID. All returned `404 model_invalid`.

StepFun's December 28, 2026 announcement confirms Step Plan support for all six StepAudio 3 models. The official [Audio Model Integration guide](https://platform.stepfun.ai/docs/en/step-plan/integrations/audio-api) requires a personal API key and direct `/step_plan/v1/audio/...` endpoints. The blocker is therefore transport and project policy, not subscription entitlement.

At the time, the bridge exposed typed errors for these capabilities. It never substituted a different model, never read `auth.json`, and did not call StepFun HTTP directly. ADR-012 superseded the transport restriction.

A replay/demo mode uses the real recorded Step 5 and StepAudio 3 Chat transcripts from the probe plus a clearly labeled local WAV draft. This exercises the loop and Pawmusic export without claiming that StepAudio 3 Music generated the draft.

## ADR-005: Pawmusic exports a stereo audio track when no stems or MIDI exist

**Status:** Accepted
**Date:** 2026-12-29

StepAudio 3 Music documentation describes one mixed audio output, native 48 kHz stereo, with no stem or MIDI output. The adapter therefore writes a Pawmusic `stem` track whose engine is `{"type":"audio"}` and copies the mix into `recordings/` with a content-hash filename.

If a future bridge returns stems or MIDI, the adapter writes one track per file. The Step Plan bridge returns one mixed audio file, so the stereo path is the expected integration shape.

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

**Status:** Superseded by ADR-014
**Date:** 2026-12-29

Each implementation step gets a feature branch and a draft PR. The repository was empty, so the first pushed branch became the repository default branch and no `main` ref exists. Creating `main` would require pushing to `main`, which is forbidden.

Branches are therefore stacked: each draft PR targets the previous step branch. The probe-step PR cannot be opened because there is no distinct base ref; this is recorded in `docs/PROGRESS.md`. The scaffold PR targets `probe/stepcode-pawmusic`.

## ADR-014: Protected main and small integration PRs

**Status:** Accepted
**Date:** 2027-01-01

The repository now has a protected `main` branch. Pull requests target `main` directly, require one approval, and must pass the repository-owned CI checks on Linux and Windows with Node 22 and 24.

Work is delivered as small, cohesive PRs rather than stacked draft chains. The existing feature stack was rebased onto the CI-enabled `main` and integrated through one reviewable PR; the superseded draft PRs were closed.

Live paid calls require an owner-approved cap and recorded usage. Release readiness requires the automated gate plus the audio, MIDI, and Desktop checks in `docs/RELEASE_CHECKLIST.md`.

## ADR-009: Ship a declarative plugin launcher around the CLI bridge

**Status:** Accepted
**Date:** 2026-12-29

The product remains plugin-first at the user interface layer. The plugin contributes a skill that instructs Step Code to run the `pawmusic-agent` CLI. It does not execute an entry script, call models itself, or handle credentials.

This preserves the plugin experience without pretending the declarative plugin API has a subscription model-call interface. The CLI remains the production launcher, and `StepPlanBridge` adds the documented audio API without changing the plugin boundary.

## ADR-010: Save text summaries when TTS is unavailable

**Status:** Accepted; live TTS added by ADR-012
**Date:** 2026-12-29

The loop always asks the bridge to summarize each round. If speech synthesis is unavailable or raises `UnsupportedCapabilityError`, the run records `speech.status: "unsupported"` and keeps the text summary instead of failing the music loop.

This remains the honest fallback for replay and chat-only bridges. `StepPlanBridge` returns `speech.status: "generated"` through the Step Plan TTS endpoint without changing the core loop.

## ADR-011: Defer the realtime stretch behind an explicit capability blocker

**Status:** Accepted
**Date:** 2026-12-29

`stepaudio-3-realtime` returned `404 model_invalid` through the Step Code CLI chat route. Step Plan includes the model, but the current `StepPlanBridge` does not implement the documented Realtime WebSocket.

No realtime implementation is shipped in this build. Every bridge reports `capabilities.realtime: false`, guarded by a regression test. The core music loop does not depend on realtime and remains complete. A future bridge can add realtime support behind the existing capability boundary without changing the core loop.

## ADR-012: Use the Step Plan audio API for Music, TTS, and ASR

**Status:** Accepted
**Date:** 2026-12-29

The owner clarified that the project should adapt as the product is built rather than preserve the initial transport restriction. StepFun documents all six StepAudio 3 models as included in Step Plan, with audio requests billed to plan Credits through a personal API key and the `/step_plan/v1/audio/...` endpoints.

Add a `StepPlanBridge` that keeps Step 5 and StepAudio 3 Chat on the existing `CliBridge`, while using the documented Step Plan audio endpoints for Music, TTS, and ASR Max. The CLI `run` command defaults to this bridge; `cli` remains available as the chat-only bridge.

The personal key is read only from `STEP_API_KEY` at runtime. It is never persisted, printed, or included in run artifacts. Requests are restricted to `https://api.stepfun.ai/step_plan/v1`, so usage cannot silently fall back to pay-as-you-go endpoints. Errors redact authorization material.

This supersedes the no-API-key/no-direct-HTTP policy in ADR-004 and the corresponding TTS limitation in ADR-010. Realtime remains out of scope until a separate implementation is justified; Gen is not required by the current loop.

## ADR-013: Recreate judged drafts as Pawmusic MIDI and compare the render to the original

**Status:** Accepted
**Date:** 2026-12-29

Add a `recreate` post-processing command rather than changing the stable music loop. StepAudio 3 Chat analyses the original draft, Step 5 produces a bounded `MidiArrangementPlan`, the adapter writes one MIDI track per planned instrument, and the local Pawmusic engine renders the project back to WAV.

StepAudio 3 Chat then judges the rendered reconstruction with both the original and reconstruction audio in the same request. The fidelity judgement is explicitly against the original draft. Step 5 revises the arrangement from the judge fixes for at most three rounds.

The engine remains external and unmodified. Callers provide its directory through `--engine-dir` or `PAWMUSIC_ENGINE_DIR`. The package writes only Standard MIDI Files and Pawmusic project JSON through its adapter.
