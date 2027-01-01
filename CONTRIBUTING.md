# Contributing

## Setup

```bash
npm ci
npm run check
npm run build
```

Node.js 22.19 or newer is required. Live Step Plan audio also requires the Step Code CLI and an active subscription.

## Development loop

1. Open or link an issue for the change.
2. Branch from the current `main`.
3. Keep the PR to one cohesive capability, ideally under 500 changed lines.
4. Add the smallest failing test that proves the bug or contract.
5. Run focused tests while working, then the full gate before review.
6. Open a PR to `main` with evidence, risks, and rollback notes.
7. Address review, merge with a linear history, and delete the branch.

Do not stack PRs on unmerged feature branches. `main` is protected and requires the CI checks plus one approval.

## Definition of done

- `npm run release:check` passes locally.
- CI passes on Linux and Windows with Node 22 and 24.
- Tests replay fixtures and do not consume subscription quota.
- No secrets, local paths, or credential material appear in the diff.
- Audio changes include true-peak, loudness, duration, and format measurements.
- UI changes include state, responsive, keyboard, and error-path evidence.
- Docs and ADRs are updated when behavior or decisions change.
- Live calls have an explicit owner-approved spend cap and a recorded result.

## Security and live calls

- `STEP_API_KEY` is read only from the process environment.
- Never put credentials in prompts, fixtures, logs, commits, or screenshots.
- The package never reads Step Code OAuth tokens or `auth.json`.
- Live Music, TTS, and ASR calls draw from Step Plan Credits; record usage and stop at the approved cap.
- Unsupported capabilities must fail explicitly rather than silently substituting a model.

## Release candidate

```bash
npm run release:check
node dist/cli.js version
npm pack --dry-run
```

Follow `docs/RELEASE_CHECKLIST.md`. A green build is necessary but not sufficient: known audio-quality defects and owner-side Desktop checks must be resolved or explicitly accepted before a production release.

## Commit style

Use conventional commits such as `fix:`, `feat:`, `docs:`, `test:`, or `chore:`. AI-authored commits include the attribution required by `AGENTS.md`.
