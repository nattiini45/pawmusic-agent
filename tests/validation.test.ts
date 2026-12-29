import assert from "node:assert/strict";
import test from "node:test";
import {
  isJudgeSatisfied,
  parseJsonObject,
  validateJudgeResult,
  validateSongBrief,
} from "../src/core/validation.ts";

const brief = {
  title: " After the Rain ",
  genre: " lo-fi ",
  mood: " sad ",
  bpm: 72,
  key: " A minor ",
  instrumentation: [" electric piano "],
  structure: [{ name: " Intro ", direction: " sparse " }],
  durationSeconds: 30,
};

test("parseJsonObject accepts fenced and surrounded JSON", () => {
  assert.deepEqual(parseJsonObject('```json\n{"ok":true}\n```'), { ok: true });
  assert.deepEqual(parseJsonObject('Result: {"ok":true} done'), { ok: true });
  assert.throws(() => parseJsonObject("not json"), /JSON object/u);
});

test("validateSongBrief trims strings and preserves numeric values", () => {
  assert.deepEqual(validateSongBrief(brief), {
    title: "After the Rain",
    genre: "lo-fi",
    mood: "sad",
    bpm: 72,
    key: "A minor",
    instrumentation: ["electric piano"],
    structure: [{ name: "Intro", direction: "sparse" }],
    durationSeconds: 30,
  });
});

test("validateSongBrief rejects invalid boundaries", () => {
  assert.throws(() => validateSongBrief({ ...brief, bpm: 0 }), /bpm/u);
  assert.throws(() => validateSongBrief({ ...brief, durationSeconds: 601 }), /durationSeconds/u);
  assert.throws(() => validateSongBrief({ ...brief, instrumentation: [] }), /instrumentation/u);
  assert.throws(() => validateSongBrief({ ...brief, structure: [] }), /structure/u);
});

test("validateJudgeResult accepts snake_case and camelCase", () => {
  const snake = {
    scores: { melody: 8, arrangement: 8, mix: 8, fit_to_brief: 8 },
    top_3_fixes: ["one", "two", "three"],
  };
  const camel = {
    scores: { melody: 8, arrangement: 8, mix: 8, fitToBrief: 8 },
    top3Fixes: ["one", "two", "three"],
  };
  assert.deepEqual(validateJudgeResult(snake), validateJudgeResult(camel));
});

test("validateJudgeResult rejects invalid scores and fix counts", () => {
  const valid = {
    scores: { melody: 8, arrangement: 8, mix: 8, fit_to_brief: 8 },
    top_3_fixes: ["one", "two", "three"],
  };
  assert.throws(
    () => validateJudgeResult({ ...valid, scores: { ...valid.scores, melody: 11 } }),
    /melody/u,
  );
  assert.throws(() => validateJudgeResult({ ...valid, top_3_fixes: ["one"] }), /exactly three/u);
});

test("isJudgeSatisfied requires average 8 and no score below 7", () => {
  const judgement = validateJudgeResult({
    scores: { melody: 7, arrangement: 8, mix: 8, fit_to_brief: 9 },
    top_3_fixes: ["one", "two", "three"],
  });
  assert.equal(isJudgeSatisfied(judgement), true);
  assert.equal(
    isJudgeSatisfied({ ...judgement, scores: { ...judgement.scores, melody: 6 } }),
    false,
  );
  assert.equal(
    isJudgeSatisfied({ ...judgement, scores: { melody: 7, arrangement: 7, mix: 7, fitToBrief: 7 } }),
    false,
  );
});
