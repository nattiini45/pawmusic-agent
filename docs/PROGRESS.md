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
- `stepaudio-3-music`, `stepaudio-3-tts`, `stepaudio-3-asr-max`, `stepaudio-3-gen`, and `stepaudio-3-realtime` returned `404 model_invalid` through the allowed route.
- Music failed three attempts: documented ID, preview ID, provider-prefixed ID.

Evidence: `docs/stepcode-probe.md`
Decision: `docs/decisions.md`

## Step 2 — Decide and scaffold

**Status:** In progress

Next:

- Create the TypeScript package, bridge interface, CLI bridge, plugin adapter, replay fixtures, tests, README, and ignore rules.
- Keep unsupported music/TTS/realtime operations explicit and tested.

## Current blocker

The subscription's Step Code CLI path reaches Step 5 and StepAudio 3 Chat, but not the music, TTS, ASR Max, Gen, or Realtime endpoints. The project will not use an API key or direct StepFun HTTP calls to work around this. The core loop and Pawmusic export will be completed and validated with recorded transcripts and a labeled demo draft.
