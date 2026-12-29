import type { JudgeResult, SongBrief } from "./types.ts";

const briefShape = `{
  "title": "string",
  "genre": "string",
  "mood": "string",
  "bpm": 72,
  "key": "A minor",
  "instrumentation": ["string"],
  "structure": [{"name": "Intro", "direction": "string"}],
  "duration_seconds": 30
}`;

export function buildPlanPrompt(idea: string): string {
  return [
    "Create one concise song brief from the idea below.",
    "Keep duration_seconds between 5 and 30 for this hackathon build.",
    "Return only strict JSON with exactly these keys and types:",
    briefShape,
    "No Markdown, no commentary, no extra keys.",
    `Idea: ${idea}`,
  ].join("\n");
}

export function buildRevisePrompt(brief: SongBrief, fixes: string[]): string {
  return [
    "Revise the complete song brief using all three judge fixes.",
    "Preserve the original intent unless a fix explicitly changes it.",
    "Return only strict JSON with exactly the same keys and types:",
    briefShape,
    "No Markdown, no commentary, no extra keys.",
    `Original brief: ${JSON.stringify(brief)}`,
    `Judge fixes: ${JSON.stringify(fixes)}`,
  ].join("\n");
}

export function buildJudgePrompt(brief: SongBrief): string {
  return [
    "Listen to the attached draft and judge it against the brief.",
    "Score melody, arrangement, mix, and fit_to_brief as integers from 1 to 10.",
    "Give exactly three concrete, actionable fixes.",
    "Return only strict JSON with this shape:",
    `{"scores":{"melody":1,"arrangement":1,"mix":1,"fit_to_brief":1},"top_3_fixes":["","",""]}`,
    "No Markdown, no commentary, no extra keys.",
    `Brief: ${JSON.stringify(brief)}`,
  ].join("\n");
}

export function buildSummaryPrompt(brief: SongBrief, judgement: JudgeResult, round: number): string {
  return [
    `Summarize round ${round} for the producer in at most two short sentences.`,
    "Mention the average score out of 10 and the most important fix. Do not use Markdown.",
    `Brief: ${JSON.stringify(brief)}`,
    `Judgement: ${JSON.stringify(judgement)}`,
  ].join("\n");
}

export const PLAN_SYSTEM_PROMPT = "You are Pawmusic's music director. Return only strict JSON. No Markdown.";
export const JUDGE_SYSTEM_PROMPT = "You are a exacting music producer and audio judge. Listen carefully. Return only strict JSON. No Markdown.";
export const SUMMARY_SYSTEM_PROMPT = "You are Pawmusic's concise music producer. Return plain text only.";
