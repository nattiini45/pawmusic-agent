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

**Status:** Complete — live pilot passed with one audio-quality defect recorded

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
- Owner approved a US$50 cap; the ignored spend ledger records 1,679,483 Credits used, approximately US$0.2399.
- A real one-round `step-plan` run completed: Step 5 brief, live Music WAV, Chat scores 7/7/7/9, Step 5 summary, live TTS WAV, and Pawmusic export.
- The real Pawmusic engine loaded the live export with no missing or changed recordings.
- Audio QA: Music draft is 139.12 seconds at 48 kHz stereo with +0.2 dBFS true peak, so it has clipping risk and is not production-audio-approved; the 12.16-second TTS summary peaks at -7.1 dBFS.
- The compiled CLI rejects a missing `STEP_API_KEY` before Step 5 or any network call.

Next:

- Fix Music output headroom in the next audio iteration: add a measured peak/limiter stage before Pawmusic export, then rerun audio QA.

## Current status

The live Step Plan path is implemented and verified end to end. The pilot used about US$0.24 of the approved US$50 cap. Music output headroom remains a known defect: the generated draft measured +0.2 dBFS true peak. Realtime and Gen remain out of scope for the current loop.

## Step 9 — MIDI recreation

**Status:** Complete — functional live pilot passed; reconstruction quality not approved

Works:

- Added `src/core/midi.ts`, `src/core/midi-bridge.ts`, and `src/core/midi-prompts.ts` with bounded arrangement, analysis, and fidelity-judge contracts.
- Added multi-audio Step Code extension support so Chat receives the original first and reconstruction second.
- Added a Standard MIDI File writer and MIDI-only Pawmusic export with per-track engine, gain, and pan.
- Added an external Pawmusic renderer with engine-local virtualenv detection and captured stderr.
- Added `recreate` orchestration and CLI command with up to three Step 5 revision rounds.
- Added replay fixtures and quota-free tests for validation, MIDI bytes, prompts, export timing, renderer behavior, extension order, and the full loop.
- `npm run check` passes: typecheck plus 78 tests.
- `npm run build` passes.
- Real Pawmusic replay rendering completes two rounds without `PAWMUSIC_PYTHON`; song timing matches the arrangement and all generated MIDI validates with no hanging notes.

Live pilot:

- Input: 20-second, 48 kHz stereo excerpt from the 139.12-second Music draft, attenuated by 1.5 dB to avoid the source true-peak overshoot.
- StepAudio 3 Chat analysed the excerpt; Step 5 planned six bars at 72 BPM; Pawmusic rendered four MIDI tracks.
- Round 1 fidelity scores: 4/5/3/4/3/2. Round 2: 4/5/4/5/4/3. The judge did not mark the reconstruction satisfied.
- Nine generated MIDI files passed Pawmusic `midi validate`; none had hanging notes.
- Final render: 22.0 seconds including the engine's 2-second tail, -25.7 LUFS integrated, -10.2 dBFS true peak. The original excerpt is -16.0 LUFS and -1.5 dBFS true peak.
- The pipeline is functionally verified, but timbre, loudness, and fidelity remain below the approval bar.
- Direct plan-balance measurement was unavailable because `STEP_API_KEY` was unset in the shell; Step Code transcript usage and latencies were recorded instead.
- Independent deepseek-flash review found eleven concrete issues; all were addressed with regression coverage for path traversal, credential isolation/redaction, preflight/retry behavior, revision context, MIDI overlaps, replay provenance, channel rules, CLI bridge validation, and audio ordering. A second deepseek-flash review found no remaining blocking issue.

Evidence: `docs/sample-midi-recreation-run.md`

Next:

- Improve reconstruction quality with better Pawmusic synth parameters, level matching, swing/humanisation, and texture support before calling the MIDI path production-ready.

## Step 10 — Step Code Desktop live companion

**Status:** Implemented and locally verified; Desktop import and owner trial pending

Works:

- Confirmed Step Code Desktop 1.1.3 supports declarative skills and MCP connectors but has no documented custom sidebar or MCP Apps renderer.
- Added plugin version `0.3.0` with a local MCP stdio connector, loopback-only HTTP/SSE server, and dedicated Chrome/Edge companion window.
- Added incremental discovery for music and MIDI runs, including brief-only, draft, judgement, export, render, and round-transition states.
- Added a five-stage Draft → Judge → Export → MIDI → Render pipeline with accessible text state.
- Added original/reconstruction audio transports, judged-round ledger, MIDI track lanes, fidelity scores, fixes, and project paths.
- Added monotonic revisions, serialized refreshes, serialized MCP tool calls, and stale-response rejection.
- Restricted audio responses to audio MIME types with `nosniff`; added Host/Origin checks and canonical workspace containment.
- Stripped credential-shaped environment variables from browser, PowerShell, and file-manager children.
- Required a non-empty render and receipt before exposing partial MIDI audio; kept run results in `exporting` until the Pawmusic project is complete.
- Made MIDI recreation activity promote its owning run during auto-discovery, and updated the skill to pass `runDir` for older-run recreation.
- Changed window/file-manager reporting to distinguish launch requests from verified positioning; missing targets now fail instead of reporting success.
- Added 16 captured UI states at 560×920 and 390×844 with source/PNG provenance sidecars.
- Added a portable ZIP packaging script with an explicit runtime-file allowlist and CRC/name validation.

Validation:

- `npm run check` passes: typecheck plus 107 tests.
- `npm run build` passes.
- `npm run verify:plugin` validates the portable ZIP allowlist, CRC, entry names, and source-byte parity.
- `npm run verify:review` validates all 16 screenshot provenance sidecars against current PNG/source hashes and dimensions.
- The Impeccable detector returns no findings for the shipped UI.
- Final captures show no horizontal overflow at 560 or 390 pixels; both replay audio files load metadata and report a 2-second duration.
- The disconnected capture retains the loaded live run and audio after the event stream is interrupted.

Pending owner-side checks:

- Import `dist/pawmusic-agent-0.3.0.zip` through **Plugins → New → Import plugin**.
- Confirm Desktop starts the MCP connector and opens the companion window.
- Confirm best-effort beside-chat positioning on the owner's display.
- Run the quota-free UI trial and optional replay MIDI recreation trial from a new conversation.

## Step 11 — Workflow integration and release hardening

**Status:** Complete

Works:

- Created protected `main` and made it the default branch.
- Added repository-owned CI for typecheck, tests, build, plugin packaging, screenshot provenance, npm packaging, and replay demo on Linux and Windows with Node 22 and 24.
- Required all seven CI checks and one approving review on `main`.
- Rebased the complete feature stack onto CI-enabled `main` and integrated it through PR #11.
- Closed superseded draft PRs #1–#9.
- Stabilized the flaky UI tests with deterministic launcher tests and event-driven SSE reads.
- Fixed Windows path-alias handling in the live server and added a junction/symlink regression test.
- Aligned package, lockfile, CLI, plugin manifest, and MCP server on version `0.3.0`.
- Added `verify:version`, repeatable `release:check`, manifest-derived plugin ZIP naming, and credential-stripped Step Code child environments.
- Added `AGENTS.md`, `CONTRIBUTING.md`, PR template, and release checklist.

Validation:

- `npm run release:check` passes: typecheck plus 111 tests, build, version gate, plugin packaging, plugin verification, and screenshot provenance.
- Integration CI passed all Linux/Windows Node 22/24 jobs.
- Release-hardening CI passed all Linux/Windows Node 22/24 jobs.
- `node dist/cli.js version` returns `0.3.0`.
- `npm pack --dry-run` includes the built CLI, fixtures, docs, scripts, and plugin source.

Next:

- Run the final release-candidate checklist, including measured audio/MIDI quality gates and owner-side Desktop validation.

## Step 12 — Release candidate validation

**Status:** Automated candidate passes; production release remains blocked by known quality gates

Works:

- Ran the full local release gate on the integrated UI: version alignment, typecheck, 111 tests, build, plugin packaging, plugin verification, and screenshot provenance.
- Passed all seven CI checks on Linux and Windows with Node 22 and 24 for the UI remediation PR.
- Ran a fresh three-round quota-free replay demo and exported a Pawmusic project.
- Measured the replay WAV losslessly: 12.0 s, stereo 22.05 kHz PCM, -17.9 LUFS integrated, -6.6 dBFS true peak.
- Passed the UI gate at 1440, 768, and 390 px in light and dark modes with zero errors and one non-blocking optional-state warning.
- Passed accessibility audits at 560 and 390 px with zero violations; confirmed no horizontal overflow and successful refresh interaction at 390 px.
- Recaptured all 16 shipped UI states from real fixtures and refreshed their provenance hashes.
- Confirmed `npm pack --dry-run` includes the built CLI, fixtures, docs, scripts, and plugin source.

Blockers and owner-side checks:

- Live Music output still needs headroom control and duration acceptance; the recorded pilot measured +0.2 dBFS true peak and exceeded its requested duration.
- MIDI reconstruction fidelity and loudness remain below the approval bar.
- A fresh real-engine render was blocked because the local Pawmusic checkout has no `.venv` and system Python lacks `numpy`.
- Step Code Desktop import, MCP startup, companion launch, and beside-chat positioning still require owner-side verification.
- No new live paid calls were made during final validation; recorded prior spend remains about US$0.24 of the approved US$50 cap.

Evidence: `docs/RELEASE_VALIDATION.md`
