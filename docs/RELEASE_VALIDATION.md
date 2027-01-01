# Release candidate validation

Date: 2027-01-01
Version: `0.3.0`
Validated runtime commit: `82bde45e0a50f12a974cfe864bcc5daf5127ce70`

## Result

The release candidate passes the automated gate, cross-platform CI, replay demo, plugin packaging, screenshot provenance, UI gate, and accessibility checks. It is **not production-audio-approved**: live Music headroom/duration and MIDI reconstruction fidelity remain open, and Desktop import/MCP/window placement still require owner-side verification.

## Automated gate

- `npm ci`: 6 packages, 0 vulnerabilities.
- `npm run verify:version`: one aligned semantic version, `0.3.0`.
- `npm run release:check`: typecheck plus 111/111 tests, build, version gate, plugin packaging, plugin verification, and screenshot provenance pass.
- CI: all seven checks pass on Linux and Windows with Node 22 and 24 for PR #14.
- `node dist/cli.js version`: `0.3.0`.
- `npm run demo -- --idea "lo-fi intro, sadder chorus"`: three judged replay rounds complete and export a Pawmusic project.
- `npm run verify:review`: all 16 screenshot provenance sidecars pass.
- `npm pack --dry-run`: built CLI, fixtures, docs, scripts, and plugin source are included.

Plugin ZIP SHA-256: `3addab6e2c5be4e457615a00a27d0c6cd91c7f7c49d1788465d5af2142a0df74`

The npm tarball SHA-512 is recorded in the release PR/final report because embedding it in this file would change the tarball hash.

## Replay audio measurement

Measured losslessly with FFmpeg 8.1:

- Duration: 12.0 seconds.
- Format: PCM signed 16-bit little-endian WAV.
- Sample rate: 22,050 Hz.
- Channels: stereo.
- Integrated loudness: -17.9 LUFS.
- Loudness range: 1.3 LU.
- True peak: -6.6 dBFS.

This is the labeled replay fixture, not StepAudio 3 Music output.

## UI and accessibility

- UI gate at 1440, 768, and 390 px, light and dark: 0 errors; 1 non-blocking warning about optional denied/offline/partial states.
- Accessibility audit at 560 px and 390 px: 0 violations.
- Mobile layout at 390 px: no horizontal overflow.
- Refresh interaction: succeeds and confirms updated state.
- All 16 shipped screenshots were recaptured from real fixture states after the UI changes.

## MIDI and external engine

- Replay tests cover MIDI validation, writing, export timing, renderer behavior, and the full recreation loop.
- The recorded live pilot previously validated nine generated MIDI files with no hanging notes and matching song timing.
- A fresh real-engine render could not run in this environment because `C:/Projects/pawmusic` has no `.venv`, and system Python 3.14.3 lacks `numpy`.
- Reconstruction fidelity and loudness remain below the approval bar.

## Remaining release blockers

- Live Music pilot measured +0.2 dBFS true peak and exceeded its requested duration.
- MIDI reconstruction fidelity and loudness are not approved.
- Step Code Desktop import, MCP startup, companion launch, and beside-chat positioning require owner-side verification.
- Realtime remains intentionally out of scope.

## Spend and rollback

- No new live paid calls were made during this validation.
- Recorded prior live spend: about US$0.24 of the owner-approved US$50 cap.
- Rollback: revert the release commit, restore the previous package/plugin version, and rerun the quota-free replay demo.
