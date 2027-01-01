# Agent Instructions

## Package Manager
Use **npm** with the committed lockfile.

```bash
npm ci
npm run release:check
```

## File-Scoped Commands
| Task | Command |
| --- | --- |
| Typecheck | `npx tsc -p tsconfig.json --noEmit` |
| Test one file | `npx tsx --test tests/<file>.test.ts` |
| Build | `npm run build` |
| Version gate | `npm run verify:version` |

## Commit Attribution
AI commits MUST include:

```text
Co-Authored-By: StepCode <noreply@stepcode.ai>
```

## Key Conventions
- Keep `src/core` independent of Step Code; model access goes through `StepCodeBridge`.
- Tests are quota-free. Never make live paid calls without an owner-approved cap.
- Never ask for, print, store, or commit credentials. `STEP_API_KEY` is environment-only.
- Target `main` with small PRs; do not create stacked branch chains.
- CI must pass on Linux and Windows with Node 22 and 24.
- Audio or UI changes require measured QA evidence, not only unit tests.
- Record durable decisions in `docs/decisions.md` and status in `docs/PROGRESS.md`.
- See `CONTRIBUTING.md` for the full definition of done.
