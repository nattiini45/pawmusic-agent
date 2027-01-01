import { ValidationError } from "./errors.ts";
import type { JudgeResult, SongBrief } from "./types.ts";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function tryParseJson(text: string): unknown | undefined {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

export function parseJsonObject(text: string): unknown {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const direct = tryParseJson(cleaned);
  if (direct !== undefined) return direct;
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start >= 0 && end > start) {
    const embedded = tryParseJson(cleaned.slice(start, end + 1));
    if (embedded !== undefined) return embedded;
  }
  throw new ValidationError("Model response did not contain a JSON object.");
}

export function validateSongBrief(value: unknown): SongBrief {
  if (!isRecord(value)) throw new ValidationError("Song brief must be an object.");
  const { title, genre, mood, bpm, key, instrumentation, structure } = value;
  const durationSeconds = value.durationSeconds ?? value.duration_seconds;
  if (!isNonEmptyString(title) || !isNonEmptyString(genre) || !isNonEmptyString(mood) || !isNonEmptyString(key)) {
    throw new ValidationError("Song brief title, genre, mood, and key must be non-empty strings.");
  }
  if (typeof bpm !== "number" || !Number.isFinite(bpm) || bpm < 1 || bpm > 300) {
    throw new ValidationError("Song brief bpm must be a number from 1 to 300.");
  }
  if (typeof durationSeconds !== "number" || !Number.isFinite(durationSeconds) || durationSeconds < 1 || durationSeconds > 600) {
    throw new ValidationError("Song brief durationSeconds must be a number from 1 to 600.");
  }
  if (!Array.isArray(instrumentation) || instrumentation.length === 0 || !instrumentation.every(isNonEmptyString)) {
    throw new ValidationError("Song brief instrumentation must be a non-empty array of strings.");
  }
  if (!Array.isArray(structure) || structure.length === 0) {
    throw new ValidationError("Song brief structure must be a non-empty array.");
  }
  const sections = structure.map((section, index) => {
    if (!isRecord(section) || !isNonEmptyString(section.name) || !isNonEmptyString(section.direction)) {
      throw new ValidationError(`Song brief structure[${index}] must have a name and direction.`);
    }
    return { name: section.name.trim(), direction: section.direction.trim() };
  });
  return {
    title: title.trim(),
    genre: genre.trim(),
    mood: mood.trim(),
    bpm,
    key: key.trim(),
    instrumentation: instrumentation.map((item) => item.trim()),
    structure: sections,
    durationSeconds,
  };
}

export function validateJudgeResult(value: unknown): JudgeResult {
  if (!isRecord(value) || !isRecord(value.scores)) {
    throw new ValidationError("Judge result must contain a scores object.");
  }
  const scoreKeys = ["melody", "arrangement", "mix", "fit_to_brief"] as const;
  const scores: Record<string, number> = {};
  for (const key of scoreKeys) {
    const rawKey = key;
    const camelKey = key === "fit_to_brief" ? "fitToBrief" : key;
    const score = value.scores[rawKey] ?? value.scores[camelKey];
    if (typeof score !== "number" || !Number.isInteger(score) || score < 1 || score > 10) {
      throw new ValidationError(`Judge score ${rawKey} must be an integer from 1 to 10.`);
    }
    scores[camelKey] = score;
  }
  if (!Array.isArray(value.top_3_fixes) && !Array.isArray(value.top3Fixes)) {
    throw new ValidationError("Judge result must contain top_3_fixes.");
  }
  const fixes = (value.top_3_fixes ?? value.top3Fixes) as unknown[];
  if (fixes.length !== 3 || !fixes.every(isNonEmptyString)) {
    throw new ValidationError("Judge top_3_fixes must contain exactly three non-empty strings.");
  }
  return {
    scores: {
      melody: scores.melody!,
      arrangement: scores.arrangement!,
      mix: scores.mix!,
      fitToBrief: scores.fitToBrief!,
    },
    top3Fixes: fixes.map((fix) => fix.trim()),
  };
}

export function isJudgeSatisfied(judgement: JudgeResult): boolean {
  const values = Object.values(judgement.scores);
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  return average >= 8 && Math.min(...values) >= 7;
}
