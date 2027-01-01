# Release checklist

## Automated gate

- [ ] `npm run verify:version` reports one aligned semantic version.
- [ ] `npm run release:check` passes with a non-zero test count.
- [ ] CI passes on Linux and Windows with Node 22 and 24.
- [ ] `node dist/cli.js version` matches `package.json` and the plugin manifest.
- [ ] `npm run package:plugin` and `npm run verify:plugin` pass.
- [ ] `npm run verify:review` passes for all shipped UI captures.
- [ ] `npm pack --dry-run` contains the built CLI, fixtures, docs, scripts, and plugin source.
- [ ] `npm run demo` completes three judged replay rounds and exports a Pawmusic project.

## Audio quality

- [ ] Music true peak is at or below -1 dBTP.
- [ ] Integrated loudness is within the agreed target range.
- [ ] Duration is within the agreed tolerance of the brief.
- [ ] Sample rate, channel layout, and file format match the export contract.
- [ ] TTS summary is non-silent and has safe headroom.

Current blocker: the recorded live Music pilot measured +0.2 dBFS true peak and exceeded its requested duration. Do not call the current audio path production-approved until headroom control and duration acceptance are resolved.

## MIDI recreation

- [ ] Generated MIDI validates with no hanging notes.
- [ ] Song timing matches the arrangement.
- [ ] Render loudness is matched to the reference.
- [ ] Fidelity judgement meets the approval bar.

Current blocker: the functional pilot passed, but reconstruction fidelity and loudness were not approved.

## Desktop and external engine

- [ ] Import `dist/pawmusic-agent-<version>.zip` through Step Code Desktop.
- [ ] Confirm the MCP connector starts from Desktop.
- [ ] Confirm the companion opens and remains connected through a replay run.
- [ ] Confirm beside-chat positioning on the owner's display.
- [ ] Confirm audio transport, project opening, and disconnect recovery.
- [ ] Confirm `recreate` works with the owner's Pawmusic engine checkout.

## Release record

- Version:
- Commit SHA:
- Plugin ZIP SHA-256:
- npm tarball SHA-512:
- Live spend used and cap:
- Known accepted defects:
- Rollback: revert the release commit, restore the previous package/plugin version, and rerun the replay demo.
