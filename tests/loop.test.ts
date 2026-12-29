import assert from "node:assert/strict";
import { access, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { ReplayBridge } from "../src/bridges/replay.ts";
import type { JudgeRequest, SynthesizeSpeechRequest } from "../src/core/bridge.ts";
import { UnsupportedCapabilityError, ValidationError } from "../src/core/errors.ts";
import { runMusicLoop } from "../src/core/loop.ts";
import type { JudgeResult } from "../src/core/types.ts";

const highJudgement: JudgeResult = {
  scores: { melody: 9, arrangement: 9, mix: 9, fitToBrief: 9 },
  top3Fixes: ["polish", "master", "export"],
};

class SatisfiedBridge extends ReplayBridge {
  override async judge(request: JudgeRequest) {
    const result = await super.judge(request);
    return { ...result, judgement: highJudgement };
  }
}

class SpeakingBridge extends ReplayBridge {
  override capabilities() {
    return { ...super.capabilities(), synthesizeSpeech: true };
  }

  override async synthesizeSpeech(request: SynthesizeSpeechRequest) {
    await writeFile(request.outputPath, "speech");
    return { audioPath: request.outputPath };
  }
}

class NoReviseBridge extends ReplayBridge {
  calls = 0;

  override capabilities() {
    return { ...super.capabilities(), revise: false };
  }

  override async plan(request: Parameters<ReplayBridge["plan"]>[0]) {
    this.calls += 1;
    return super.plan(request);
  }
}

test("music loop runs three judged drafts and revises between rounds", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-agent-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const result = await runMusicLoop({
    idea: "lo-fi intro",
    bridge: new ReplayBridge(),
    outputRoot: root,
    now: Date.parse("2026-12-29T20:00:00.000Z"),
  });
  assert.equal(result.rounds.length, 3);
  assert.equal(result.finalBrief.title, "Rainy Window");
  assert.equal(result.satisfied, false);
  assert.ok(result.rounds.every((round) => round.speech.status === "unsupported"));
  assert.equal(path.basename(result.runDir), "2026-12-29T20-00-00-000Z");
  await access(path.join(result.runDir, "brief-round-1.json"));
  await access(path.join(result.runDir, "brief-round-2.json"));
  await access(path.join(result.runDir, "brief-round-3.json"));
  await access(path.join(result.runDir, "round-3/result.json"));
  const saved = JSON.parse(await readFile(path.join(result.runDir, "result.json"), "utf8"));
  assert.equal(saved.rounds.length, 3);
});

test("music loop accepts audio input and stores the transcription", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-agent-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const audioPath = path.join(root, "idea.wav");
  await writeFile(audioPath, "audio");
  const result = await runMusicLoop({
    audioPath,
    bridge: new ReplayBridge(),
    outputRoot: root,
    maxRounds: 1,
  });
  assert.equal(result.input.kind, "audio");
  assert.equal(result.input.text, "Mik Alufi Intro Vis A Sed Koras");
  assert.equal(
    await readFile(path.join(result.runDir, "transcription.txt"), "utf8"),
    "Mik Alufi Intro Vis A Sed Koras",
  );
});

test("music loop stops early when the judge is satisfied", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-agent-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const result = await runMusicLoop({
    idea: "lo-fi intro",
    bridge: new SatisfiedBridge(),
    outputRoot: root,
  });
  assert.equal(result.rounds.length, 1);
  assert.equal(result.satisfied, true);
  await assert.rejects(access(path.join(result.runDir, "brief-round-2.json")), { code: "ENOENT" });
});

test("music loop records generated speech when the bridge supports TTS", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-agent-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const result = await runMusicLoop({
    idea: "lo-fi intro",
    bridge: new SpeakingBridge(),
    outputRoot: root,
    maxRounds: 1,
  });
  assert.equal(result.rounds[0]?.speech.status, "generated");
  await access(result.rounds[0]!.speech.audioPath!);
});

test("music loop validates input and round limits before model calls", async () => {
  const bridge = new ReplayBridge();
  await assert.rejects(
    runMusicLoop({ idea: "x", bridge, outputRoot: ".", maxRounds: 4 }),
    ValidationError,
  );
  await assert.rejects(runMusicLoop({ bridge, outputRoot: "." }), /exactly one input/u);
  await assert.rejects(
    runMusicLoop({ idea: "x", audioPath: "idea.wav", bridge, outputRoot: "." }),
    /exactly one input/u,
  );
  const { PluginBridge } = await import("../src/bridges/plugin.ts");
  await assert.rejects(
    runMusicLoop({ idea: "x", bridge: new PluginBridge(), outputRoot: "." }),
    UnsupportedCapabilityError,
  );
});

test("music loop preflights revision capability when multiple rounds are allowed", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-agent-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const bridge = new NoReviseBridge();
  await assert.rejects(
    runMusicLoop({ idea: "lo-fi", bridge, outputRoot: root, maxRounds: 2 }),
    UnsupportedCapabilityError,
  );
  assert.equal(bridge.calls, 0);
  const oneRound = await runMusicLoop({ idea: "lo-fi", bridge, outputRoot: root, maxRounds: 1 });
  assert.equal(oneRound.rounds.length, 1);
});
