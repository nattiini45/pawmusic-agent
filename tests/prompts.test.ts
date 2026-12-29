import assert from "node:assert/strict";
import test from "node:test";
import {
  buildJudgePrompt,
  buildPlanPrompt,
  buildRevisePrompt,
  buildSummaryPrompt,
} from "../src/core/prompts.ts";
import type { JudgeResult, SongBrief } from "../src/core/types.ts";

const brief: SongBrief = {
  title: "Rainy Window",
  genre: "lo-fi",
  mood: "sad",
  bpm: 80,
  key: "Am",
  instrumentation: ["electric piano"],
  structure: [{ name: "intro", direction: "sparse" }],
  durationSeconds: 30,
};

const judgement: JudgeResult = {
  scores: { melody: 8, arrangement: 8, mix: 8, fitToBrief: 8 },
  top3Fixes: ["add drums", "add bass", "add warmth"],
};

test("buildPlanPrompt includes the idea and strict JSON contract", () => {
  const prompt = buildPlanPrompt("lo-fi intro, sadder chorus");
  assert.match(prompt, /lo-fi intro, sadder chorus/u);
  assert.match(prompt, /duration_seconds/u);
  assert.match(prompt, /No Markdown/u);
});

test("buildRevisePrompt includes the complete brief and all fixes", () => {
  const prompt = buildRevisePrompt(brief, judgement.top3Fixes);
  assert.match(prompt, /Rainy Window/u);
  assert.match(prompt, /add drums/u);
  assert.match(prompt, /add bass/u);
  assert.match(prompt, /add warmth/u);
});

test("buildJudgePrompt requests audio scores and exactly three fixes", () => {
  const prompt = buildJudgePrompt(brief);
  assert.match(prompt, /attached draft/u);
  assert.match(prompt, /fit_to_brief/u);
  assert.match(prompt, /exactly three/u);
});

test("buildSummaryPrompt states the round and score scale", () => {
  const prompt = buildSummaryPrompt(brief, judgement, 2);
  assert.match(prompt, /round 2/u);
  assert.match(prompt, /out of 10/u);
  assert.match(prompt, /add drums/u);
});
