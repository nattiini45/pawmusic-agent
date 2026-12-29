# Progress

## Step 1 — Probe

**Status:** Complete

Works:

- Installed and ran Step Code CLI 1.1.3 against the existing Step Plan Oversea session.
- Verified `step-5` text and strict-JSON brief/revision calls.
- Verified `stepaudio-3-chat` text calls.
- Verified audio reaches `stepaudio-3-chat` through a CLI `before_provider_request` extension.
- Verified a real 12-second WAV judge call returned the required score/fix JSON.
- Verified declarative plugin loading: a plugin skill was discovered.
- Read the Pawmusic engine project/session format and the Pawmusic Desktop integration pattern.

Failed or blocked:

- Plugin `entry` scripts are not executed; plugins have no supported subscription model-call API.
- `@audio` is read as UTF-8 text by the CLI, not attached as audio.
- `stepaudio-3-music`, `stepaudio-3-tts`, `stepaudio-3-asr-max`, `stepaudio-3-gen`, and `stepaudio-3-realtime` returned `404 model_invalid` through the Step Code chat route. StepFun's December 28 announcement confirms they are included in Step Plan; the initial probe treated the personal-key audio route as forbidden, and ADR-012 later superseded that policy.
- Music failed three attempts: documented ID, preview ID, provider-prefixed ID.

Evidence: `docs/stepcode-probe.md`
Decision: `docs/decisions.md`

Probe commit: `10f9fd5` on `probe/stepcode-pawmusic`.

PR blocker: the repository was empty and had no `main` ref. The first pushed branch became the default branch. Opening a probe PR would require creating `main`, which would violate the no-push-to-main rule. The probe branch is pushed; the scaffold draft PR will target it.

## Step 2 — Decide and scaffold

**Status:** Complete

Works:

- Chose the CLI bridge from probe evidence and recorded the decision in `docs/decisions.md`.
- Added the strict TypeScript core types, validation, prompts, atomic run store, and public exports.
- Added `StepCodeBridge` with CLI, plugin, and replay implementations.
- Added the CLI audio extension and quota-free replay fixtures from the real probe transcripts.
- Added the CLI entry point, capability inspection, replay demo, README, and ignore rules.
- `npm run check` passes: typecheck plus 26 tests.
- `npm run build` passes.
- `npm run demo` writes a labeled replay result under `runs/<timestamp>/`.
- Ran one short live Step 5 summary smoke through `CliBridge`; it returned the corrected `3/10` summary and replaced the earlier probe fixture.

Failed or blocked:

- Live music generation and TTS remain unavailable through the allowed Step Code route.
- The repository has no `main` ref, so the probe-step PR cannot be opened without violating the no-push-to-main rule.

Next:

- Implement the Step Code-independent core loop and maximum-three-round revision policy.
- Add the Pawmusic project adapter and validate its output against the real engine format.
- Keep realtime documented as blocked unless a supported subscription route appears.

## Step 3 — Core and bridge

**Status:** Complete

Works:

- The core/bridge implementation from the scaffold is typechecked and covered by replay tests.
- Added a declarative Step Code plugin launcher under `plugins/pawmusic-agent/` so the product remains plugin-first at the UI layer while model calls use the CLI fallback.
- Added ADR-009 documenting the launcher boundary.
- `npm run check` passes: typecheck plus 28 tests.
- `npm run build` passes.
- `npm pack --dry-run` confirms the plugin source and built CLI are included in the package.
- Step Code parsed the skill file successfully with `--skill ... --help`.
- Built and reopened `.pawstack-tmp/pawmusic-agent-0.1.0.zip`; stored names and CRCs match the three reviewed plugin files.

Next:

- Implement the Step Code-independent core loop and maximum-three-round revision policy.
- Add the Pawmusic project adapter and validate its output against the real engine format.
- Keep realtime documented as blocked unless a supported subscription route appears.

## Step 4 — Music loop

**Status:** Complete

Works:

- Moved the bridge contract into `src/core/bridge.ts`; the core has no Step Code implementation imports.
- Added typed and audio input, Step 5 planning, music drafting, structured judging, summaries, and maximum-three-round revision.
- Added early stopping when average score is at least 8 and no category is below 7.
- Added per-round artifacts under `runs/<timestamp>/round-N/` and a final `result.json`.
- Added graceful text-summary fallback when TTS is unavailable, documented in ADR-010.
- Updated the CLI with `run`, `--audio`, `--max-rounds`, and a full three-round replay demo.
- `npm run check` passes: typecheck plus 33 tests.
- `npm run build` passes.
- `npm run demo` completes three replay rounds and writes the expected artifacts.
- Live `run --bridge cli` fails fast with an explicit music capability error before consuming quota.

Next:

- Add the Pawmusic project adapter and validate its output against the real engine format.
- Implement the realtime stretch only if a supported route appears; otherwise keep the documented blocker.

## Step 5 — Pawmusic adapter

**Status:** Complete

Works:

- Added `src/pawmusic/adapter.ts` with the real engine's `schema_version: 1` and `sound: 3` project shape.
- Added stereo-audio fallback, one track per stem, and one track per MIDI asset.
- Copies audio into `recordings/` with content-hash filenames and writes `memory.md` plus `pawmusic-agent.json`.
- Wired export into the CLI so every completed run includes a Pawmusic project path.
- `npm run check` passes: typecheck plus 36 tests.
- `npm run build` passes.
- `npm run demo` exports a three-round replay project.
- Loaded the exported demo project with the real Pawmusic engine's `project.load_song`; one audio track was present and `recordings.problems` reported no missing or changed files.

Next:

Implement the realtime stretch only if a supported route appears; otherwise keep the documented blocker.

## Step 6 — Realtime stretch

**Status:** Complete — blocked by model reachability

Evidence:

- `stepaudio-3-realtime` returned `404 model_invalid` through the allowed Step Code CLI route.
- The declarative plugin API has no supported subscription model-call interface.
- The project will not use an API key or direct StepFun HTTP calls to bypass the blocker.

Works:

- Added ADR-011 documenting the concrete blocker and the future capability boundary.
- Added a regression test asserting `capabilities.realtime` is false on CLI, plugin, and replay bridges.
- Kept the core loop, replay demo, and Pawmusic export fully usable without realtime.

Next:

Run final validation, independent deepseek-flash review, README/sample-run polish, and the final stacked draft PR.

## Step 7 — Final validation

**Status:** Complete

Works:

- `npm run check` passes: typecheck plus 40 tests.
- `npm run build` passes.
- The compiled CLI reports version `0.1.0` and the expected live bridge capabilities.
- The compiled package exports `CliBridge`, `PluginBridge`, `ReplayBridge`, `runMusicLoop`, and `exportPawmusicProject`.
- The compiled audio extension resolves to `dist/bridges/stepcode-audio-extension.js`.
- `npm run demo` completes three replay rounds and exports a Pawmusic project.
- The compiled CLI demo completes a one-round replay export.
- Both demo projects load with the real Pawmusic engine; `recordings.problems` reports no missing or changed files.
- The independent deepseek-flash review found four issues; all four are fixed with regression tests: audio demo input, reserved track ids, revision capability preflight, and MIDI pluck tuning.
- A second deepseek-flash verification confirmed each fix fails on the pre-fix source and passes on the fixed source; no concrete remaining issue was found in the remediation diff.
- A compiled `demo --audio` run now completes and exports a Pawmusic project.
- A project containing a `__proto__` audio track and a tuned MIDI pluck track loads with the real Pawmusic engine.
- `npm pack --dry-run` includes the built CLI, fixtures, docs, sample run, and plugin source.
- `npm ci --dry-run` confirms the lockfile is consistent.
- Relative Markdown links resolve across the README, docs, and plugin files.
- One short live StepAudio 3 Chat judge smoke through the compiled `CliBridge` returned valid scores and three fixes for the 12-second demo WAV.
- The Pawstack pre-pr gate passes.

Next:

None. The final stacked draft PR is ready.

## Step 8 — Step Plan audio integration

**Status:** Implemented; capped live pilot pending

Works:

- Added ADR-012 and `docs/step-plan-audio-spec.md` after the owner approved adapting the initial transport rule.
- Added `StepPlanAudioClient` for Music submit/query, TTS, and ASR Max through `https://api.stepfun.ai/step_plan/v1`.
- Added `StepPlanBridge`, which delegates Step 5 and Chat to `CliBridge` and uses the audio client for Music, TTS, and ASR.
- `run` now defaults to `step-plan`; `cli` remains the chat-only bridge and `demo` remains quota-free.
- `STEP_API_KEY` is read only at runtime, never persisted or logged, and redacted from errors.
- Missing keys fail before Step 5 or any network request.
- Added quota-free tests for request shapes, polling, timeouts, SSE parsing, binary writes, plan-only URLs, redaction, and bridge selection.
- Updated README, plugin skill, probe report, decisions, and security documentation.

Validation:

- `npm run check` passes: typecheck plus 53 tests.
- `npm run build` passes.
- The quota-free demo completes and exports a Pawmusic project.
- Relative Markdown links and `git diff --check` pass.
- Independent deepseek-flash review found no blocking issue; ASR redaction, format validation, environment-only credentials, and stale documentation were hardened and re-reviewed.

Next:

- Owner approved a US$50 cap in ignored `.pawstack/spend.json`; run one minimal live TTS and Music pilot after `STEP_API_KEY` is configured.
- Record usage and generated-asset provenance without storing credentials.

## Current status

The code path for live Music, TTS, and ASR is implemented and quota-free tests pass. The owner approved a US$50 pilot cap. The remaining external gate is a personal `STEP_API_KEY` in the environment inherited by Step Code, followed by an app restart. Realtime and Gen remain out of scope for the current loop.
