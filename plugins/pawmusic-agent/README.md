# Pawmusic Agent plugin source

This declarative plugin exposes the `pawmusic-agent` skill. The skill launches the local CLI because Step Code's plugin format has no supported subscription model-call API. The CLI's `step-plan` bridge uses Step Code for Step 5/Chat and the Step Plan audio API for Music, TTS, and ASR.

The skill can also recreate a judged draft as editable Pawmusic MIDI, render it with the external Pawmusic engine, and judge the render against the original audio.

## Local import

1. Build the CLI with `npm run build` in the repository root.
2. Open Step Code Desktop and choose **Plugins → New → Import plugin**.
3. Select this directory or its packaged ZIP.
4. Confirm the installed plugin id is `pawmusic-agent`.
5. Start a new conversation, select the Pawmusic Agent skill, and send: `Use Pawmusic Agent to make a lo-fi intro with a sadder chorus.`

Live audio runs require a personal StepFun API key in `STEP_API_KEY`. The key is read only at runtime and is never written by the plugin or CLI.

MIDI recreation additionally requires a Pawmusic engine checkout. Pass it with `--engine-dir` or `PAWMUSIC_ENGINE_DIR`; the CLI uses the engine's virtualenv when available.

Installation and the user trial remain pending until observed in Step Code Desktop.
