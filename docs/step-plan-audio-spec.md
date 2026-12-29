# Step Plan audio bridge spec

Date: 2026-12-29

## Problem

Step Plan includes StepAudio 3 Music, TTS, ASR Max, Gen, Chat, and Realtime, but Step Code CLI 1.1.3 only exposes chat-completions models. The product needs live Music and TTS to complete the requested flow.

## Decision

Add a `StepPlanBridge` that delegates Step 5 and StepAudio 3 Chat calls to `CliBridge`, and calls the documented Step Plan audio endpoints directly for Music, TTS, and ASR. Usage is billed to Step Plan Credits, not pay-as-you-go.

The earlier no-API-key/no-direct-HTTP rule is superseded for these endpoints. Credentials remain restricted:

- Read the personal key only from `STEP_API_KEY` at runtime; tests may inject a fake environment object.
- Never write the key to run artifacts, transcripts, logs, source, fixtures, or commits.
- Redact authorization headers and key-shaped values from errors.
- Use only `https://api.stepfun.ai/step_plan/v1`; no pay-as-you-go fallback.
- Do not use or read Step Code OAuth tokens.

## Behaviour

### Bridge selection

- `run` defaults to `step-plan`.
- `--bridge cli` remains the chat-only Step Code bridge.
- `--bridge step-plan` selects the hybrid live bridge.
- `--bridge replay` and `demo` remain quota-free.
- `capabilities` reports the selected bridge without making a network call.

### Music

- Submit `text_to_music` with `model_id: stepaudio-3-music`.
- Build `caption` from the validated brief and set `instrumental: true` unless lyrics are supplied.
- Request `wav` output at 48 kHz.
- Poll `music/query` every 5 seconds until `SUCCESS` or `FAILED`.
- Enforce a five-minute timeout.
- Decode the base64 audio to the requested output path.
- Return `source: "live"` and `model: "stepaudio-3-music"`.

### TTS

- Call `audio/speech` with `model: stepaudio-3-tts`.
- Use `voice: zixinnansheng`, `response_format: wav`, and `sample_rate: 24000` by default.
- Write the binary response to the requested output path.

### ASR

- Call `audio/asr/sse` with `model: stepaudio-3-asr-max`.
- Send the input file as base64 with its detected format.
- Accept `ogg`, `mp3`, `wav`, and `m4a`; reject PCM, FLAC, and Opus locally because this bridge does not collect PCM metadata and the ASR SSE contract does not list FLAC/Opus.
- Parse SSE events and return the final `transcript.text.done` text.
- Record a redacted transcript containing latency and response events, never request audio or authorization headers.

### Errors

- Missing `STEP_API_KEY` fails before any request with an actionable configuration error.
- Non-2xx responses fail with status and provider error type, with secrets redacted.
- Quota, authentication, validation, and unavailable-model errors are distinct.
- No automatic retry for quota or authentication failures.
- Transient submit failures may retry at most once; query polling follows the documented interval.

## Out of scope

- StepAudio 3 Gen is not required by the current product loop.
- Realtime remains a stretch goal and is not enabled by this bridge.
- The plugin format remains a launcher; it does not gain a model-call API.

## Test seams

- Inject `fetch` and clock/sleep functions into the audio client.
- Assert exact plan URLs, request bodies, redaction, polling, timeout, SSE parsing, and file writes.
- Run all tests without a real key or network access.
