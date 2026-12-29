# Pawmusic Agent Desktop plugin

This plugin adds the Pawmusic Agent skill and a live companion window to Step Code Desktop. The companion watches local Pawmusic run artifacts and shows planning, drafting, judging, export, MIDI reconstruction, rendering, scores, audio, tracks, and project paths beside the chat.

Step Code Desktop 1.1.3 has no supported custom sidebar or MCP Apps renderer. The plugin therefore starts a loopback-only local server and requests a dedicated Chrome or Edge app window. On Windows it makes a best-effort attempt to position that window beside Step Code.

## Prerequisites

- Node.js 22.19.0 or newer available to Desktop's MCP launcher.
- The Pawmusic Agent CLI available on `PATH` as `pawmusic-agent`.
- Chrome or Edge installed for the companion window.
- `STEP_API_KEY` in the environment only for live Step Plan audio calls. Never put it in a file, prompt, plugin package, or commit.
- A Pawmusic engine checkout only for MIDI recreation. Pass it with `--engine-dir` or `PAWMUSIC_ENGINE_DIR`.

From this repository, prepare the CLI and package:

```bash
npm install
npm run check
npm run build
npm link
npm run package:plugin
npm run verify:plugin
```

The package is written to `dist/pawmusic-agent-0.3.0.zip`. The packaging script includes only the manifest, skill, local connector, UI, and README. It excludes design-review artifacts, caches, credentials, `node_modules`, and Git data.

To rebuild an existing archive after changing reviewed plugin files, run `python scripts/package-plugin.py --replace`, then `npm run verify:plugin`.

## Import into Step Code Desktop

1. Open Step Code Desktop.
2. Choose **Plugins → New → Import plugin**.
3. Select `dist/pawmusic-agent-0.3.0.zip`.
4. Confirm the installed plugin id is `pawmusic-agent` and the version is `0.3.0`.
5. Start a new conversation.
6. Select the installed **Pawmusic Agent** skill in the composer.
7. Send the trial prompt below.

Existing installations are not overwritten silently. If Desktop reports a version conflict, inspect the installed plugin and obtain approval before removing or replacing it.

## Quota-free UI trial

```text
Use Pawmusic Agent to run the quota-free replay demo for a lo-fi intro with a sadder chorus, and keep the live companion open.
```

Expected result:

- A `Pawmusic Live` companion window opens or is positioned beside Step Code.
- The connection reads `Live · local workspace`.
- The Draft, Judge, and Export stages complete in order.
- The replay audio is labeled `Replay fixture` and explicitly identified as not StepAudio 3 Music output.
- The judged round, scores, summary, and Pawmusic project path appear.
- The companion URL is returned in chat.

This trial consumes no model quota and needs no `STEP_API_KEY`.

## MIDI recreation trial

With a Pawmusic engine checkout available:

```text
Use Pawmusic Agent to recreate the judged draft from runs/<timestamp> as editable Pawmusic MIDI with --bridge replay, then compare the render with the original and keep the live companion open.
```

Expected result: the companion follows the selected run, shows MIDI analysis/planning, track lanes, rendering, fidelity scores, fixes, and the final MIDI project/render paths. The skill passes the source run as `runDir` so an older run is not replaced by a newer unrelated run.

## Live audio

Set `STEP_API_KEY` in the process environment or secret manager before a live run. The CLI reads it at runtime and never persists or logs it. The plugin does not read Step Code bearer tokens or session credentials.

## Security boundaries

- The HTTP server binds only to `127.0.0.1`.
- Host and same-origin checks reject cross-site requests.
- Static files, audio, and project paths are constrained to the plugin UI or current workspace.
- Audio routes accept only audio MIME types and send `X-Content-Type-Options: nosniff`.
- Browser, PowerShell, and file-manager children receive a credential-stripped environment.
- There is no arbitrary file-read endpoint.
- The companion never receives `STEP_API_KEY` or Step Code session credentials.

## Validation status

- Quota-free unit/integration tests cover state discovery, incremental music/MIDI runs, export and render completion, SSE revisions, audio ranges, MIME rejection, Host/Origin checks, child-environment stripping, MCP serialization, and failure reporting.
- The UI has captured loading, empty, error, active, exporting, rendering, complete, narrow, and disconnected states under `.impeccable/review/` in the source repository. Those review artifacts are not shipped in the plugin ZIP.
- Desktop import, MCP startup through Desktop, companion launch, and beside-chat placement remain owner-side checks until observed in Step Code Desktop.
