import assert from "node:assert/strict";
import test from "node:test";
import {
  buildMidiPlanPrompt,
  buildReconstructionJudgePrompt,
  MIDI_PLAN_SYSTEM_PROMPT,
  RECONSTRUCTION_JUDGE_SYSTEM_PROMPT,
} from "../src/core/midi-prompts.ts";
import type { SongBrief } from "../src/core/types.ts";
import type { AudioAnalysis } from "../src/core/midi.ts";

const brief: SongBrief = {
  title: "Rain",
  genre: "lo-fi",
  mood: "sad",
  bpm: 80,
  key: "Am",
  instrumentation: ["keys"],
  structure: [{ name: "intro", direction: "sparse" }],
  durationSeconds: 30,
};

const analysis: AudioAnalysis = {
  bpm: 80,
  key: "Am",
  durationSeconds: 30,
  sections: [{ name: "intro", direction: "sparse" }],
  chordProgression: ["Am7"],
  melody: "low motif",
  bass: "roots",
  drums: "soft groove",
  instrumentation: ["keys"],
  confidence: 0.7,
};

test("reconstruction judge prompt fixes original-first and reconstruction-second order", () => {
  assert.match(RECONSTRUCTION_JUDGE_SYSTEM_PROMPT, /first audio is the ORIGINAL/u);
  assert.match(RECONSTRUCTION_JUDGE_SYSTEM_PROMPT, /second audio is the MIDI RECONSTRUCTION/u);
  const prompt = buildReconstructionJudgePrompt(brief);
  assert.match(prompt, /ORIGINAL draft \(first audio\)/u);
  assert.match(prompt, /MIDI RECONSTRUCTION \(second audio\)/u);
});

test("MIDI plan prompt includes analysis and prior judge fixes", () => {
  const prompt = buildMidiPlanPrompt({ brief, analysis, fixes: ["raise lead", "add snare"], round: 2 });
  assert.match(prompt, /round 2/u);
  assert.match(prompt, /Audio analysis/u);
  assert.match(prompt, /raise lead/u);
  assert.match(prompt, /add snare/u);
});

test("MIDI plan prompt defines normalized pan values", () => {
  assert.match(MIDI_PLAN_SYSTEM_PROMPT, /pan is normalized from -1\.0 \(hard left\) to 1\.0 \(hard right\)/u);
  assert.match(MIDI_PLAN_SYSTEM_PROMPT, /never send pan as a percentage or decibel value/u);
});

test("MIDI revision prompt includes the previous arrangement", () => {
  const prompt = buildMidiPlanPrompt({
    brief,
    analysis,
    round: 2,
    fixes: ["raise lead"],
    previousArrangement: {
      bpm: 80,
      bars: 2,
      timeSignature: [4, 4],
      tracks: [],
      summary: "previous plan",
    },
  });
  assert.match(prompt, /Previous arrangement/u);
  assert.match(prompt, /previous plan/u);
  assert.match(prompt, /Revise this arrangement/u);
});
