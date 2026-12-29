---
name: "Pawmusic Live"
description: "A local live-session sheet for monitoring Pawmusic runs, audio, judged rounds, MIDI tracks, and project paths."
colors:
  paper: "#f3f5f7"
  surface: "#ffffff"
  white: "#ffffff"
  ink: "#18212b"
  muted: "#536171"
  line: "#d6dde4"
  line-strong: "#b8c3ce"
  header: "#18212b"
  header-muted: "#b9c5d2"
  header-text: "#f7f9fc"
  header-hover: "#273441"
  header-control-border: "#435160"
  header-rule: "#465363"
  header-stage: "#657386"
  connection-idle: "#8b98a6"
  audio-surface: "#fbfcfd"
  badge-surface: "#f7f9fb"
  cobalt: "#2457d6"
  cobalt-dark: "#183f9f"
  cobalt-soft: "#e8efff"
  cobalt-border: "#d4def7"
  orange: "#b45309"
  orange-soft: "#fff1df"
  orange-border: "#f0d0a8"
  signal-orange: "#ffab66"
  green: "#1f6b4f"
  green-soft: "#e5f3ec"
  green-border: "#bfdfcf"
  live-green: "#67d5a5"
  red: "#a12b2b"
  red-soft: "#fdecec"
  red-border: "#edc2c2"
  track-violet: "#7c3aed"
  track-teal: "#0f7490"
  track-rose: "#be365f"
typography:
  display:
    fontFamily: "\"Segoe UI Variable Text\", \"Segoe UI\", system-ui, sans-serif"
    fontSize: "clamp(22px, 5vw, 28px)"
    fontWeight: 700
    lineHeight: 1.12
    letterSpacing: "-0.025em"
  section-title:
    fontFamily: "\"Segoe UI Variable Text\", \"Segoe UI\", system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.015em"
  state-title:
    fontFamily: "\"Segoe UI Variable Text\", \"Segoe UI\", system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1.45
    letterSpacing: "-0.025em"
  body:
    fontFamily: "\"Segoe UI Variable Text\", \"Segoe UI\", system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "normal"
  compact:
    fontFamily: "\"Segoe UI Variable Text\", \"Segoe UI\", system-ui, sans-serif"
    fontSize: "12.5px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "normal"
  control:
    fontFamily: "\"Segoe UI Variable Text\", \"Segoe UI\", system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 650
    lineHeight: 1.45
    letterSpacing: "normal"
  label:
    fontFamily: "\"Segoe UI Variable Text\", \"Segoe UI\", system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 700
    lineHeight: 1.45
    letterSpacing: "normal"
  stage:
    fontFamily: "\"Segoe UI Variable Text\", \"Segoe UI\", system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 650
    lineHeight: 1.45
    letterSpacing: "normal"
  product-label:
    fontFamily: "\"Segoe UI Variable Text\", \"Segoe UI\", system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 700
    lineHeight: 1.45
    letterSpacing: "0.01em"
  workspace-label:
    fontFamily: "\"Segoe UI Variable Text\", \"Segoe UI\", system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 700
    lineHeight: 1.45
    letterSpacing: "0.08em"
  mono:
    fontFamily: "\"Cascadia Code\", \"SFMono-Regular\", Consolas, monospace"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "normal"
rounded:
  score: "7px"
  skip: "8px"
  control: "9px"
  panel: "12px"
  dot: "2px"
  pill: "999px"
  circle: "50%"
spacing:
  hairline: "2px"
  micro: "4px"
  xs: "6px"
  sm: "8px"
  row: "11px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  page: "24px"
  state: "38px"
components:
  primary-button:
    backgroundColor: "{colors.cobalt}"
    textColor: "{colors.white}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "0 15px"
    height: "40px"
  primary-button-hover:
    backgroundColor: "{colors.cobalt-dark}"
    textColor: "{colors.white}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "0 15px"
    height: "40px"
  icon-button:
    backgroundColor: "transparent"
    textColor: "{colors.header-text}"
    rounded: "{rounded.control}"
    width: "36px"
    height: "36px"
  icon-button-hover:
    backgroundColor: "{colors.header-hover}"
    textColor: "{colors.header-text}"
    rounded: "{rounded.control}"
    width: "36px"
    height: "36px"
  play-button:
    backgroundColor: "{colors.cobalt}"
    textColor: "{colors.white}"
    rounded: "{rounded.circle}"
    width: "36px"
    height: "36px"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "0px"
    padding: "17px 20px"
  pipeline-stage:
    backgroundColor: "transparent"
    textColor: "{colors.muted}"
    typography: "{typography.stage}"
    rounded: "0px"
    padding: "10px 0 0"
  audio-player:
    backgroundColor: "{colors.audio-surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.panel}"
    padding: "10px 12px 9px"
  status-badge:
    backgroundColor: "{colors.badge-surface}"
    textColor: "{colors.muted}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
    height: "23px"
  status-badge-good:
    backgroundColor: "{colors.green-soft}"
    textColor: "{colors.green}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
    height: "23px"
  status-badge-warn:
    backgroundColor: "{colors.orange-soft}"
    textColor: "{colors.orange}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
    height: "23px"
  score-chip:
    backgroundColor: "{colors.cobalt-soft}"
    textColor: "{colors.cobalt-dark}"
    rounded: "{rounded.score}"
    padding: "4px 7px"
  round-row:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "0px"
    padding: "11px 0"
  track-row:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "0px"
    padding: "11px 0"
  path-row:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "0px"
    padding: "9px 0"
  error-banner:
    backgroundColor: "{colors.red-soft}"
    textColor: "{colors.red}"
    typography: "{typography.body}"
    rounded: "{rounded.panel}"
    padding: "13px 14px"
  toast:
    backgroundColor: "{colors.header}"
    textColor: "{colors.white}"
    typography: "{typography.compact}"
    rounded: "{rounded.control}"
    padding: "11px 14px"
---

# Design System: Pawmusic Live

## Overview

**Creative North Star: "The Live Session Sheet"**

Pawmusic Live is a narrow Operate surface for monitoring a local music run beside Step Code chat. Its visual world is a live session sheet: cool paper and white evidence fields, graphite header ink, cobalt actions, and signal-orange attention. The interface keeps the current stage, audio, judged rounds, MIDI tracks, and project action in one scrolling column rather than a dashboard card grid.

Density comes from ruled rows, thin dividers, compact tabular values, and a fixed header/action frame. Depth is tonal and structural, not glassy or gradient-based. Status is written as text as well as color, and the shipped CSS authors no transitions or animations.

**Key Characteristics:**
- Cool paper and white surfaces under a graphite transport header.
- Cobalt for primary actions, playback, score data, and the header rule.
- Signal orange for focus, active stages, and warnings; green for complete or satisfied states; red for errors.
- Ruled rows and compact monospace, tabular-numeral evidence.
- 12px evidence corners with 9px controls and 7px score chips.
- Authored inline SVG transport and status icons; no gradients or glass.
- A single-column companion with two-up audio transports at 481px and wider.

## Colors

The palette separates cool neutral paper and ink from cobalt action, signal-orange attention, and explicit green/red status roles.

### Primary
- **Cobalt**: primary buttons, play buttons, the brand mark, the header underline, seek progress, default track dots, and score-chip surfaces.
- **Cobalt Dark**: primary/play hover states, disclosure labels, skip-link text, and score-chip text.
- **Cobalt Soft**: score-chip backgrounds and selected text.

### Secondary
- **Signal Orange**: warning badge text, active pipeline stages, connection trouble, and the global keyboard-focus ring.
- **Signal Orange Soft**: warning badge backgrounds.
- **Bright Signal Orange**: the bright active-stage and disconnected/error connection indicator.

### Tertiary
- **Success Green**: satisfied or complete badge text.
- **Success Green Soft**: satisfied or complete badge backgrounds.
- **Live Green**: live connection dots and completed pipeline stages.
- **Error Red**: error icons, error banners, audio errors, and fatal-state emphasis.
- **Error Red Soft**: error-banner backgrounds.
- **Track Violet, Track Teal, Track Rose**: the reusable MIDI-track accent sequence after cobalt, green, and orange.

### Neutral
- **Cool Paper**: the page background and bottom action bar.
- **Surface**: white content panels, state pages, and control details.
- **White**: text and icons on cobalt, graphite, and toast surfaces.
- **Ink**: primary copy, headings, track names, and path values.
- **Muted**: secondary copy, counts, times, metadata, and inactive labels.
- **Line**: panel dividers, ruled rows, input tracks, and default badge borders.
- **Line Strong**: scrollbar thumb, toast border, and stronger neutral separation.
- **Graphite Header**: the transport header and toast background.
- **Header Muted**: connection copy and run metadata on graphite.
- **Header Text**: primary header copy and icon-button glyphs.
- **Header Hover**: icon-button hover fill.
- **Audio Surface**: the faint cool surface inside audio transports.
- **Badge Surface**: the neutral status-badge fill.

### Named Rules
**The Signal Rule.** Cobalt marks actionable controls and score data; orange marks active/warning/focus states; green marks complete or satisfied states; red marks failures. Every status color is paired with text.

## Typography

**Display Font:** "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif
**Body Font:** "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif
**Label/Mono Font:** "Cascadia Code", "SFMono-Regular", Consolas, monospace

**Character:** A single system sans stack carries the interface; the mono stack is reserved for evidence that benefits from stable widths. Tight display tracking and compact 11–13px labels keep the narrow companion readable without decorative type.

### Hierarchy
- **Display** (700, clamp(22px, 5vw, 28px), 1.12): the run title, capped at 22ch and reduced to 22px at 430px and below.
- **Section Title** (700, 17px, 1.2): panel headings such as Listen, Judged rounds, MIDI reconstruction, and Session paths.
- **State Title** (700, 24px, 1.45): loading, empty, and fatal-error headings.
- **Body** (400, 14px, 1.45): default UI copy and control labels.
- **Compact** (400, 12.5px, 1.45): section notes, round summaries, toast copy, and empty-row copy.
- **Control** (650, 14px, 1.45): primary buttons.
- **Label** (700, 11px, 1.45): status badges and the uppercase workspace label.
- **Stage** (650, 11px, 1.45): Draft, Judge, Export, MIDI, and Render pipeline labels.
- **Product Label** (700, 13px, 1.45, 0.01em): Pawmusic Live in the header.
- **Mono** (400, 11px, 1.45): counts, score values, times, track metadata/statistics, and filesystem paths; numeric evidence uses tabular numerals.

### Named Rules
**The Evidence Rule.** Use the mono stack and tabular numerals for times, counts, scores, track statistics, and paths; keep explanatory copy in the sans stack.

## Layout

The app shell is a full-viewport grid with three rows: auto header, scrollable main content, and auto action bar. The body does not scroll; only the main evidence column scrolls. There is no maximum-width container, so the surface fills the companion window and is designed around a nominal 560px width.

The graphite header uses 14px top, 18px side, and 13px bottom padding, with a 3px cobalt bottom rule. It contains the brand/connection row, run heading, and a five-column pipeline with 7px gaps. The main column is a continuous stack of white panels separated by 1px rules, not spaced cards. Panels use 17px vertical and 20px horizontal padding.

The bottom action bar uses 12px vertical and 20px horizontal padding. It keeps a truncated workspace path beside the primary project action. At 430px and below, header, panel, and action-bar side padding drops to 16px; the path label column drops from 92px to 78px; and primary-button horizontal padding drops from 15px to 12px.

Audio transports stack with an 8px gap by default. At 481px and wider they become two equal columns; labels stack above their controls and the time moves below the seek track. Judged rounds, MIDI tracks, and session paths use ruled rows with compact two- or three-column alignments. State pages center their content vertically within the main row and constrain copy to 46ch.

## Elevation & Depth

The system is flat by default. Cool paper, white panels, the graphite header, and 1px dividers carry most separation. Four localized shadows add hierarchy without glass or gradients: the toast, the upward action-bar separation, the seek thumb, and the active-stage halo.

### Shadow Vocabulary
- **Toast shadow** (`box-shadow: 0 10px 30px rgb(24 33 43 / 8%)`): the graphite toast only.
- **Action-bar shadow** (`box-shadow: 0 -8px 24px rgb(24 33 43 / 4%)`): lifts the bottom action frame above scrolling evidence.
- **Seek-thumb shadow** (`box-shadow: 0 1px 4px rgb(24 33 43 / 22%)`): gives the range thumb a small physical edge.
- **Active-stage halo** (`box-shadow: 0 0 0 4px rgb(255 171 102 / 12%)`): emphasizes the current pipeline marker.

### Named Rules
**The Flat Evidence Rule.** Use surface tone and 1px rules for separation; reserve shadows for the toast, action bar, seek thumb, and active-stage halo.

## Shapes

The 12px radius token is used by audio players and error banners; content panels remain square-edged. Buttons, icon buttons, and toasts use 9px; score chips use 7px; the skip link uses 8px; track dots use 2px. Badges and seek tracks use 999px pills, while play buttons, connection dots, and stage markers use circles.

Borders are thin and structural: 1px neutral dividers and control strokes, 2px pipeline rules, and the 3px cobalt header underline. The recurring silhouettes are the ruled ledger row, the compact transport control, and the tabular data row. The shipped UI contains no gradients, backdrop filters, or glass surfaces.

## Components

### Buttons
- **Shape:** 9px corners, 40px minimum height, 8px icon/label gap, 18px SVG icons.
- **Primary:** cobalt background, white text, 650 weight, 0px 15px padding; used for Open project, Open MIDI project, Open run folder, and Try again.
- **Hover / Focus:** cobalt-dark background and border on hover; 3px signal-orange focus ring with 3px offset. Disabled controls keep their colors at 48% opacity and use a not-allowed cursor.
- **Icon:** 36px square, transparent background, 1px cool header border, header-text glyph; hover uses header-hover fill and a stronger border.
- **Play:** 36px cobalt circle with an 18px inline play/pause glyph; hover uses cobalt-dark.

### Chips
- **Status Badge:** 23px minimum height, 2px 8px padding, 999px radius, 11px 700 label; neutral by default, green-soft/green for good, orange-soft/orange for warn.
- **Score Chip:** cobalt-soft background, cobalt-dark text, 1px cool blue border, 7px radius, 4px 7px padding; the value uses 11px mono tabular numerals.

### Cards / Containers
- **Corner Style:** panels are square-edged; audio players and error banners use 12px.
- **Background:** white panels, faint cool audio surfaces, red-soft alerts.
- **Shadow Strategy:** none on panels or audio players; see Elevation & Depth for the four localized shadows.
- **Border:** 1px line dividers and control strokes; panels use a bottom rule rather than a full card outline.
- **Internal Padding:** 17px 20px for panels, 10px 12px 9px for audio players, 13px 14px for error banners.

### Inputs / Fields
- **Style:** the seek input is an 18px-high native range with a 4px neutral track and cobalt thumb/progress.
- **Focus:** the global 3px signal-orange ring with 3px offset.
- **Error / Disabled:** disabled seeks use a not-allowed cursor; audio errors appear as red status copy and disable the affected play/seek controls.

### Navigation
- **Style:** the header pipeline is a five-column ordered list with 2px top rules, 7px gaps, 11px 650 labels, and 7px markers.
- **States:** pending uses cool gray; active uses bright signal orange, white text, and a 12% halo; complete uses live green and pale green text. Connection state uses a matching text label plus gray, live-green, or bright-orange dot.
- **Mobile treatment:** the pipeline remains five columns at every width; only surrounding padding and title size change.

### Audio Transport
Each transport pairs a circular play button, seek range, and monospace current/total time in a 36px / flexible / auto grid. At 481px and wider, or 430px and below, the time moves beneath the seek. The play glyph swaps between authored play and pause SVG paths, and each source can be hidden independently when its artifact is unavailable.

### Judged Round Ledger
Rounds are ruled list rows rather than cards. Each row pairs a round heading with a text status badge, a wrapping score-chip row, an optional summary, and an optional Top fixes disclosure. Complete unsatisfied rounds use warning tones; satisfied rounds use good tones.

### MIDI Track Lanes
Track rows use a 10px / flexible / auto grid with an 8px accent dot, truncated name and mono metadata, and right-aligned note/mix statistics. Dot colors cycle through cobalt, green, orange, violet, teal, and rose by track index.

### Session Paths
Path rows use a 92px label column and a flexible monospace value column at standard widths, narrowing the label column to 78px at 430px and below. Values wrap anywhere and expose the full path through a title attribute.

### State Pages and Feedback
Loading, empty, and fatal-error pages share a left-aligned vertical composition with a 38px icon, 24px heading, and 46ch copy limit. Error banners use red-soft surfaces and inline alert SVGs. Toasts use graphite surfaces, white text, a 9px radius, and the toast shadow; they appear for 3200ms.

## Do's and Don'ts

### Do:
- Do keep the graphite transport header, five-stage pipeline, and bottom action bar in the app-shell grid while only the main evidence column scrolls.
- Do use the shipped font stacks: "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif for UI copy and "Cascadia Code", "SFMono-Regular", Consolas, monospace for tabular evidence.
- Do use 12px corners for audio players and alerts; 9px for buttons and toasts; 7px for score chips.
- Do pair every status color with its text label, and preserve the 3px signal-orange focus ring with 3px offset.
- Do keep audio side by side only at 481px and wider; retain the single-column transport at 430px and narrower.

### Don't:
- Don't add gradients, glass, backdrop blur, or decorative motion; the shipped surface uses none.
- Don't replace ruled rows and compact tabular data with a generic dashboard card grid.
- Don't use cobalt for warning or error states; orange and red already carry those roles.
- Don't imply progress, scores, tracks, or audio before the corresponding artifacts exist.
- Don't use color alone to convey stage, connection, or status.
