import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { ReplayBridge } from "../src/bridges/replay.ts";
import { UnsupportedCapabilityError } from "../src/core/errors.ts";

test("ReplayBridge returns recorded plan, revision, judge, transcription, and summary", async () => {
  const bridge = new ReplayBridge();
  const plan = await bridge.plan({ idea: "ignored", workDir: "." });
  assert.equal(plan.brief.title, "After the Rain");
  const revised = await bridge.revise({ brief: plan.brief, fixes: ["fix"], round: 2, workDir: "." });
  assert.equal(revised.brief.title, "Rainy Window");
  const transcribed = await bridge.transcribe({ audioPath: "ignored.wav", workDir: "." });
  assert.equal(transcribed.text, "Mik Alufi Intro Vis A Sed Koras");
  const judged = await bridge.judge({ audioPath: "ignored.wav", brief: plan.brief, workDir: "." });
  assert.equal(judged.judgement.scores.melody, 3);
  assert.equal(judged.judgement.top3Fixes.length, 3);
  const summary = await bridge.summarize({
    brief: plan.brief,
    judgement: judged.judgement,
    round: 1,
    workDir: ".",
  });
  assert.match(summary.text, /Average score: 3\/10/u);
});

test("ReplayBridge copies the labeled demo draft and rejects TTS", async (t) => {
  const bridge = new ReplayBridge();
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-agent-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const outputPath = path.join(root, "draft.wav");
  const draft = await bridge.generateMusic({
    brief: {} as never,
    round: 1,
    outputPath,
    workDir: root,
  });
  assert.equal(draft.source, "demo");
  assert.match(draft.model, /not StepAudio 3 Music/u);
  assert.equal((await readFile(outputPath)).length, 1058444);
  await assert.rejects(
    bridge.synthesizeSpeech({ text: "hello", outputPath, workDir: root }),
    (error: unknown) => {
      assert.ok(error instanceof UnsupportedCapabilityError);
      assert.match(error.reason, /Step Plan includes stepaudio-3-tts/u);
      assert.match(error.reason, /personal API key/u);
      return true;
    },
  );
});
