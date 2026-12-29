# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Static HTML, CSS, and JavaScript served by a loopback-only Node HTTP server. A local MCP stdio connector starts the server and opens a dedicated browser companion window. No runtime package beyond Node is required.

## Users

Primary user: a musician or producer using Step Code Desktop to plan, judge, revise, export, and recreate a song with the Pawmusic Agent. They work in a desktop conversation and need the run state visible without switching away from the agent.

Assumption from the request: the companion is a single-user local tool, not a hosted multi-user product.

## Product Purpose

Show the active Pawmusic run as it happens: brief, judged rounds, original audio, MIDI reconstruction, render, scores, tracks, and project location. Success means the user can understand progress and inspect the result beside the chat while the agent works.

## Positioning

A local-first live session monitor for Pawmusic work inside Step Code. It reads run artifacts from disk and pushes changes to the browser; it does not call models, hold credentials, or modify the Pawmusic engine.

## Operating Context

- Step Code Desktop 1.1.3 on Windows, with the companion positioned beside the chat when space permits.
- Narrow app window, nominally 560 by 920 CSS pixels.
- Pawmusic run artifacts under `runs/**/result.json` or `.pawstack/audio-pilot/**/result.json`.
- MIDI recreation artifacts under each run's `midi-recreation/result.json`.
- The user may start a live run, a replay demo, or MIDI recreation from the installed skill.

## Capabilities and Constraints

- Display empty, loading, live, export-in-progress, MIDI reconstruction, error, and disconnected states.
- Play original and reconstruction audio through loopback URLs with range support.
- Show round summaries, score entries, fixes, MIDI tracks, and render/project paths.
- Refresh state manually and reopen the Pawmusic project folder.
- Bind only to `127.0.0.1`; serve only declared UI files and workspace-contained audio/project paths.
- Never expose `STEP_API_KEY`, Step Code tokens, session credentials, or arbitrary filesystem reads.
- Step Code Desktop 1.1.3 has no supported custom sidebar or MCP Apps renderer. The supported surface is a separate companion browser window, not a native embedded panel.

## Brand Commitments

- Product name: Pawmusic Agent.
- Voice: direct, specific, and calm; report real state rather than hype.
- Keep the music and run evidence primary. Decoration must not imply progress, scores, or audio that are not present.

## Evidence on Hand

- Reproducible replay fixtures and tests in this repository.
- Sample run documentation under `docs/`.
- Real run result schemas in `src/core/types.ts` and the MIDI recreation result schema in `src/midi/recreate.ts`.

## Product Principles

1. Live truth over decorative activity.
2. Local artifacts and local audio; credentials never enter the UI.
3. The current stage and next useful action are understandable at a glance.
4. Dense evidence remains scannable in a narrow window.
5. Failures name the problem and the recovery action.

## Accessibility & Inclusion

- Keyboard-operable controls with visible focus.
- Semantic headings, lists, regions, and native audio controls or accessible custom equivalents.
- Text contrast at least 4.5:1 for body copy and 3:1 for large text.
- Status is conveyed with text as well as color.
- Respect reduced-motion preferences.
