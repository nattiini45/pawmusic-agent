import type { SongBrief } from "./types.ts";
import type { AudioAnalysis, MidiArrangementPlan } from "./midi.ts";

export const MIDI_ANALYSIS_SYSTEM_PROMPT = `You analyse music audio for a MIDI reconstruction agent.
Return only one strict JSON object with this shape:
{
  "bpm": 80,
  "key": "A minor",
  "durationSeconds": 30,
  "sections": [{"name":"intro","direction":"sparse keys"}],
  "chordProgression": ["Am7", "Fmaj7"],
  "melody": "short description of contour, register, rhythm",
  "bass": "short description of bass movement",
  "drums": "short description of groove and kit pattern",
  "instrumentation": ["electric piano", "soft drums"],
  "confidence": 0.7
}
Be concrete and concise. Do not invent notes you cannot hear.`;

export const MIDI_PLAN_SYSTEM_PROMPT = `You are a Pawmusic MIDI arranger.
Return only one strict JSON object with this shape:
{
  "bpm": 80,
  "bars": 8,
  "timeSignature": [4, 4],
  "tracks": [
    {
      "id": "drums",
      "name": "Drums",
      "role": "drums",
      "instrument": "kit",
      "channel": 9,
      "gainDb": -6,
      "pan": 0,
      "notes": [{"startBeat":0,"durationBeats":0.5,"pitch":36,"velocity":100}]
    }
  ],
  "summary": "what was reconstructed"
}
Rules:
- Use 1-8 tracks. Roles: drums, bass, chords, lead, pad.
- Instruments: kit, sub_bass, pad, pluck, saw, square, triangle, sine.
- Drum tracks must use kit on channel 9. Other tracks use channels 0-8 or 10-15.
- gainDb is a decibel number. pan is normalized from -1.0 (hard left) to 1.0 (hard right), with 0 center; never send pan as a percentage or decibel value.
- Quantise starts to 1/8 beat. Use MIDI pitch numbers, not note names.
- Keep the plan bounded: at most 4096 notes per track and no notes past bars * beatsPerBar.
- Recreate the heard structure, groove, harmony, and melody; do not add unrelated parts.`;

export const RECONSTRUCTION_JUDGE_SYSTEM_PROMPT = `You compare two music recordings.
The first audio is the ORIGINAL draft. The second audio is the MIDI RECONSTRUCTION.
Judge how faithfully the reconstruction reproduces the original, not merely whether it fits the brief.
Return only one strict JSON object:
{
  "scores": {
    "fidelity": 7,
    "melody": 7,
    "rhythm": 7,
    "harmony": 7,
    "arrangement": 7,
    "timbre": 7
  },
  "top_3_fixes": ["specific fix", "specific fix", "specific fix"]
}
Scores are integers from 1 to 10. Give exactly three concrete, actionable fixes.`;

export function buildMidiAnalysisPrompt(brief: SongBrief): string {
  return [
    "Analyse the attached original draft for MIDI reconstruction.",
    `Title: ${brief.title}`,
    `Brief: ${brief.genre}; ${brief.mood}; ${brief.bpm} BPM; ${brief.key}; ${brief.instrumentation.join(", ")}`,
    `Target duration: ${brief.durationSeconds} seconds`,
    "Return the strict JSON analysis only.",
  ].join("\n");
}

export function buildMidiPlanPrompt(input: {
  brief: SongBrief;
  analysis: AudioAnalysis;
  previousArrangement?: MidiArrangementPlan;
  fixes?: string[];
  round: number;
}): string {
  const lines = [
    `Create MIDI recreation round ${input.round} for the analysed original.`,
    `Brief: ${JSON.stringify(input.brief)}`,
    `Audio analysis: ${JSON.stringify(input.analysis)}`,
  ];
  if (input.previousArrangement) {
    lines.push(`Previous arrangement: ${JSON.stringify(input.previousArrangement)}`);
    lines.push("Revise this arrangement rather than starting from scratch. Preserve what already works and apply the judge fixes with the smallest musical changes.");
  }
  if (input.fixes?.length) lines.push(`Judge fixes to apply: ${JSON.stringify(input.fixes)}`);
  lines.push("Return the strict MIDI arrangement JSON only.");
  return lines.join("\n");
}

export function buildReconstructionJudgePrompt(brief: SongBrief): string {
  return [
    "Compare the attached ORIGINAL draft (first audio) with the MIDI RECONSTRUCTION (second audio).",
    `Title: ${brief.title}`,
    `Brief: ${brief.genre}; ${brief.mood}; ${brief.bpm} BPM; ${brief.key}`,
    "Score fidelity to the original and return exactly three fixes for the next MIDI revision.",
  ].join("\n");
}

export function midiPlanSchemaHint(): string {
  return JSON.stringify({
    bpm: 80,
    bars: 8,
    timeSignature: [4, 4],
    tracks: [],
    summary: "string",
  } satisfies MidiArrangementPlan);
}
