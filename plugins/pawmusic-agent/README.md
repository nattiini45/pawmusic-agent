# Pawmusic Agent plugin source

This declarative plugin exposes the `pawmusic-agent` skill. The skill launches the local CLI because Step Code's plugin format has no supported subscription model-call API.

## Local import

1. Build the CLI with `npm run build` in the repository root.
2. Open Step Code Desktop and choose **Plugins → New → Import plugin**.
3. Select this directory or its packaged ZIP.
4. Confirm the installed plugin id is `pawmusic-agent`.
5. Start a new conversation, select the Pawmusic Agent skill, and send: `Use Pawmusic Agent to make a lo-fi intro with a sadder chorus.`

Installation and the user trial remain pending until observed in Step Code Desktop.
