# Step Code probe

Date: 2026-12-29
Machine: Windows 10/11 x64, PowerShell 5.1, Node 24.19.0
Step Code CLI: `1.1.3` (`~/.stepcode/bin/step.exe`)
Authentication: valid Step Plan Oversea subscription session. No API key was used.

## What was inspected

- Step Code source at `ed1d6c0a8b6323ec6b0053acafe8b02e1b7e7239`.
- Pawmusic engine source at `468933da7c1f06d51833db6124ccec2756649c5f`.
- Pawmusic Desktop at `1d756af2bc4e5d0ecc99aac69a602de0a6696bc7`.
- Current StepFun model and API documentation listed under Sources.

All model calls below were real, short CLI runs. No credential values were printed or stored.

## Plugin API and loading

Step Code's public plugin format is declarative. A plugin root contains `step.plugin.json` with this supported shape:

```json
{
  "id": "example",
  "name": "Example",
  "description": "What it does",
  "version": "0.1.0",
  "skills": ["skills"],
  "commands": ["commands"],
  "agents": ["agents"],
  "mcpServers": {},
  "provision": { "command": "example", "requiresEnv": ["EXAMPLE_TOKEN"] }
}
```

The parser also accepts `entry`, but the runtime diagnostic is explicit: **executable plugin entries are recorded but not loaded by the Step marketplace facade**. Plugins can contribute skills, Markdown commands, agents, and MCP server declarations. They do not expose a supported "call a model on my subscription" API.

Relevant source:

- `packages/coding-agent/src/step/plugins.ts`: manifest parser, installation, resource discovery, MCP declarations.
- `plugins/AGENTS.md`: built-in plugin boundaries.
- `packages/providers/src/step-provider/index.ts`: model catalog filtering.

### Real plugin load probe

A temporary project plugin declared a skill and an `entry.mjs` that would write a marker file. Step Code was run with `--approve --mode json --no-tools`.

Observed:

- The plugin skill appeared as `$pawprobe` in `step.activity` discovery events.
- `entry-ran.txt` was **not** created.
- The model call itself succeeded through the normal CLI session.

Conclusion: declarative plugin resources load, but a plugin cannot invoke Step 5 or audio models through a plugin entry point. An MCP server would need its own model access and credentials; using the Step Plan bearer token for direct HTTP would have violated the project's original constraints. ADR-012 later superseded those constraints for the documented audio API.

### Desktop loading and testing

Desktop plugins are imported through **Plugins → New → Import plugin**. Source-only validation can check JSON, relative paths, skill frontmatter, and declared files. Installation, MCP startup, and a successful business operation are separate checks. The headless CLI probe above is the supported local loading path used here.

## CLI non-interactive contract

Verified flags:

| Purpose | Flag |
| --- | --- |
| Run once and exit | `-p` / `--print` |
| Structured event stream | `--mode json` |
| Select model | `--model <id>` |
| Select provider | `--provider step` |
| Avoid persisted session | `--no-session` |
| Disable tools | `--no-tools` |
| Disable resource discovery | `--no-skills --no-extensions --no-context-files` |
| Load a CLI extension | `-e <path>` / `--extension <path>` |
| Replace system prompt | `--system-prompt <text>` |
| Attach a file | `@path` |
| List subscription models | `--list-models` |
| Check login without printing credentials | `step login status --json` |

There is no Claude-style `--output-format json` flag. `--mode json` emits JSONL session events. The final answer is the text content of the `message_end` event whose `message.role` is `assistant`.

### File input and output

- `@text-file` is inserted as text.
- `@image-file` is attached as an image.
- Audio is **not** attached as audio. The CLI reads unknown files as UTF-8 text. A real `@silence-1s.wav` run produced only a `text` user-content block.
- Files can be written by enabling tools, but the bridge does not need file-writing tools: it captures JSONL from stdout and writes run artifacts itself.
- Long prompts are more reliable through `@prompt.txt` than through PowerShell argument quoting. A direct JSON prompt was fragmented in one PowerShell probe; the same prompt through `@file` returned one clean JSON object.

## Subscription model matrix

"Plugin" means a supported plugin-to-model call, not an MCP server with separate credentials.

| Model | Plugin subscription reachability | CLI subscription reachability | Accepted input | Returned output | Limits / latency |
| --- | --- | --- | --- | --- | --- |
| `step-5` | No supported plugin model API | **Yes**, text | Text; images according to catalog | Text | Simple reply ~7.3 s; brief ~12.9 s; revision ~7.8 s in this probe. |
| `stepaudio-3-asr-max` | No | **No**: explicit model returned `404 model_invalid` | Docs: audio | Docs: text over SSE | Docs support `ogg`, `mp3`, `wav`, `pcm`, `m4a`; no duration bound found in the cited page. Latency not measurable through the allowed route. |
| `stepaudio-3-chat` | No | **Yes**, text; audio only through a CLI extension payload hook | Text; docs support base64 `mp3`/`wav` audio | Text | Text ~7.3 s; audio transcription/judging roughly 8–12 s in small probes. No audio duration bound found in the cited page. |
| `stepaudio-3-gen` | No | **No**: `404 model_invalid` | Docs: text, audio, role and script descriptions | Docs: unified audio clip | `instruction`/`roles` ≤500 chars; `scripts` ≤1,000 chars. Output `wav`, `mp3`, `flac`, `opus`, `pcm`. Latency not measurable. |
| `stepaudio-3-music` | No | **No**: `404 model_invalid` on three attempts | Docs: text, lyrics, vocals, reference audio | Docs: one mixed audio file; no stems or MIDI | Typically 1–3 minutes; tens of seconds to a few minutes. Native 48 kHz stereo. Output `wav`, `flac`, `opus`, `mp3`, `pcm`. |
| `stepaudio-3-realtime` | No | **No**: `404 model_invalid` | Docs: audio and text over WebSocket | Docs: streaming audio plus text transcript | `pcm16` input/output; Chinese and English. No session-length bound found. Latency not measurable. |
| `stepaudio-3-tts` | No | **No**: `404 model_invalid` | Docs: text | Docs: speech audio | Input ≤1,000 chars; `wav`, `mp3`, `flac`, `opus`, `pcm`; streaming supported. Latency not measurable. |

`step --list-models` returned only:

```text
deepseek-v4.1-flash
step-3.5-flash
step-3.5-flash-2603
step-3.7-flash
step-5
```

The Step provider source explains why: it keeps only chat-capable model types and filters TTS, ASR, realtime voice, image, and similar types from the coding-agent catalog. Explicit unknown model IDs fall back to a custom chat-completions model, which is why `stepaudio-3-chat` works while the other audio IDs return `model_invalid`.

## Step Plan entitlement clarification

StepFun's [December 2026 announcement](https://platform.stepfun.ai/docs/en/announcements/step-plan-stepaudio-3) states that, as of December 28, 2026, Step Plan Credits can call six StepAudio 3 models: Realtime, Chat, TTS, Gen, Music, and ASR Max. The five model guides linked from the plan page confirm the model IDs and link to the Step Plan audio integration.

The [Audio Model Integration guide](https://platform.stepfun.ai/docs/en/step-plan/integrations/audio-api) documents the transport precisely: use a **personal API key** and the `/step_plan/v1/audio/...` endpoints. Music uses `POST /step_plan/v1/audio/music/submit` and `POST /step_plan/v1/audio/music/query`; TTS, ASR, Gen, and Realtime have equivalent direct HTTP or WebSocket endpoints.

Therefore the models are included in the subscription. They are unavailable only through the Step Code plugin and CLI chat provider: the plugin has no subscription model-call API, and the CLI provider is a chat-completions client. The initial probe did not use the documented personal-key audio API because of the original project constraint; ADR-012 later superseded that constraint.

## Audio chat extension probe

The CLI extension hook `before_provider_request` can replace the outgoing chat-completions payload. A temporary extension read a local WAV, base64-encoded it, and added an `input_audio` content block. This chat path stays inside Step Code's subscription request route; the separate Step Plan audio client added by ADR-012 handles only the documented audio endpoints.

Two real runs:

1. A 3.4-second Windows SAPI WAV saying “Make a lo-fi intro with a sad chorus” was sent to `stepaudio-3-chat`. The model returned an imperfect transcription, proving audio bytes reached the model.
2. A 12-second local chord-loop draft was sent with a strict judge prompt. The model returned valid JSON:

```json
{
  "scores": { "melody": 3, "arrangement": 2, "mix": 4, "fit_to_brief": 3 },
  "top_3_fixes": [
    "Add authentic lo-fi production elements: vinyl crackle, tape warmth/saturation, and a soft drum loop (muffled kick, brushed snare) at 80 BPM",
    "Introduce clear section contrast — strip back for the intro, then bring in a sadder, lower-register melody and darker harmony for the chorus",
    "Layer the arrangement with sub-bass, minor-key chord pads, and subtle melodic variation; add gentle reverb and stereo width to fix the thin, dry mix"
  ]
}
```

This makes `stepaudio-3-chat` the judge model and the speech-input fallback for the chat-only `CliBridge`. `StepPlanBridge` uses ASR Max for spoken input.

## Pawmusic format findings

A Pawmusic project is a directory containing:

```text
song.json
memory.md
.gitignore
midi/
stems/
takes/
renders/
recordings/        # created when audio is imported
```

`song.json` uses `schema_version: 1` and `sound: 3` in the inspected engine. A track has `kind: "midi" | "stem"`, a relative `source`, an `engine`, clips, gain, pan, mute/solo, FX, sends, automation, lock state, and provenance. Audio tracks use `engine: {"type":"audio"}`; MIDI tracks can use the default synth engine.

The engine's own ingest path copies audio into `recordings/` with a content hash in the filename. The adapter in this repository will follow that convention without importing or vendoring engine code.

StepAudio 3 Music documentation describes a single mixed audio output, not stems or MIDI. Therefore the expected Pawmusic result is one editable audio track containing the full mix. That limitation is recorded in `docs/decisions.md`.

## Decision

Choose the **CLI bridge**.

Evidence:

1. The plugin route has no supported model-invocation API and does not execute `entry` scripts.
2. The CLI reaches `step-5` and `stepaudio-3-chat` through the existing Step Plan session.
3. A CLI extension can attach audio to `stepaudio-3-chat` without direct HTTP or credential handling.
4. Music, TTS, ASR Max, Gen, and Realtime are included in Step Plan but are not reachable through the CLI chat-completions path. Music was tried three ways and failed the same way. The official Step Plan audio route requires a personal API key and direct audio endpoints, which the project forbade at the time; ADR-012 superseded that policy.

The core will keep a `StepCodeBridge` interface. The CLI implementation supports planning, revision, speech fallback, and audio judging. Unsupported audio operations will fail with a specific error rather than silently substituting another model. A replay/demo path will use the recorded transcripts above plus a clearly labeled local draft so the judge, revision policy, and Pawmusic export remain testable.

## Implementation update

ADR-012 supersedes the initial transport restriction. `StepPlanBridge` now keeps Step 5 and Chat on `CliBridge` and calls the documented Step Plan audio endpoints for Music, TTS, and ASR Max. The CLI `run` command defaults to this bridge. Requests are restricted to `https://api.stepfun.ai/step_plan/v1`, and the personal key is read only from `STEP_API_KEY` at runtime.

The implementation is covered by quota-free tests with injected fetch responses. A capped live pilot remains pending until the owner approves a credit limit.

## Sources

- https://github.com/stepfun-ai/Step-Code
- https://platform.stepfun.ai/docs/en/step-code/desktop/extensions
- https://platform.stepfun.ai/docs/en/step-code/configuration/models
- https://platform.stepfun.ai/docs/en/api-reference/chat/chat-completion-create
- https://platform.stepfun.ai/docs/en/guides/models/stepaudio-3-asr
- https://platform.stepfun.ai/docs/en/api-reference/audio/asr-sse
- https://platform.stepfun.ai/docs/en/guides/models/stepaudio-3-gen
- https://platform.stepfun.ai/docs/en/api-reference/audio/generate
- https://platform.stepfun.ai/docs/en/guides/models/stepaudio-3-music
- https://platform.stepfun.ai/docs/en/api-reference/audio/music
- https://platform.stepfun.ai/docs/en/guides/models/stepaudio-3-realtime
- https://platform.stepfun.ai/docs/en/api-reference/realtime
- https://platform.stepfun.ai/docs/en/guides/models/stepaudio-3-tts
- https://platform.stepfun.ai/docs/en/api-reference/audio/create-audio
- https://github.com/nattiini45/pawmusic-engine
- https://github.com/nattiini45/pawmusic-desktop
