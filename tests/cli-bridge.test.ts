import assert from "node:assert/strict";
import test from "node:test";
import {
  CliBridge,
  extractAssistantText,
  parseJsonl,
  parseJudgeFromText,
  validateBriefFromText,
} from "../src/bridges/cli.ts";
import { UnsupportedCapabilityError } from "../src/core/errors.ts";

test("parseJsonl ignores diagnostics and extractAssistantText picks the final answer", () => {
  const events = parseJsonl(
    [
      "diagnostic line",
      JSON.stringify({ type: "message_end", message: { role: "assistant", content: [{ type: "text", text: "first" }] } }),
      JSON.stringify({ type: "message_end", message: { role: "user", content: [{ type: "text", text: "question" }] } }),
      JSON.stringify({ type: "message_end", message: { role: "assistant", content: [{ type: "text", text: "final" }] } }),
    ].join("\n"),
  );
  assert.equal(events.length, 3);
  assert.equal(extractAssistantText(events), "final");
  assert.equal(extractAssistantText([]), "");
});

test("CLI response parsers validate model JSON", () => {
  const brief = validateBriefFromText(
    '```json\n{"title":"Rain","genre":"lofi","mood":"sad","bpm":80,"key":"Am","instrumentation":["keys"],"structure":[{"name":"intro","direction":"sparse"}],"duration_seconds":30}\n```',
  );
  assert.equal(brief.durationSeconds, 30);
  const judgement = parseJudgeFromText(
    '{"scores":{"melody":8,"arrangement":8,"mix":8,"fit_to_brief":8},"top_3_fixes":["a","b","c"]}',
  );
  assert.equal(judgement.scores.fitToBrief, 8);
  assert.throws(() => parseJudgeFromText('{"scores":{},"top_3_fixes":[]}'));
});

test("CliBridge reports reachable capabilities and explicit audio blockers", async () => {
  const bridge = new CliBridge();
  assert.deepEqual(bridge.capabilities(), {
    plan: true,
    revise: true,
    transcribe: true,
    judgeAudio: true,
    summarize: true,
    generateMusic: false,
    synthesizeSpeech: false,
    realtime: false,
  });
  await assert.rejects(
    bridge.generateMusic({ brief: {} as never, round: 1, outputPath: "out.wav", workDir: "." }),
    (error: unknown) => {
      assert.ok(error instanceof UnsupportedCapabilityError);
      assert.match(error.reason, /chat-only Step Code bridge/u);
      assert.match(error.reason, /--bridge step-plan/u);
      return true;
    },
  );
  await assert.rejects(
    bridge.synthesizeSpeech({ text: "hello", outputPath: "out.wav", workDir: "." }),
    (error: unknown) => {
      assert.ok(error instanceof UnsupportedCapabilityError);
      assert.match(error.reason, /chat-only Step Code bridge/u);
      assert.match(error.reason, /--bridge step-plan/u);
      return true;
    },
  );
});
