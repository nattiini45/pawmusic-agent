import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { ReplayMidiBridge } from "../src/bridges/replay-midi.ts";
import type { PlanMidiArrangementRequest } from "../src/core/midi-bridge.ts";
import type { MusicRunResult, SongBrief } from "../src/core/types.ts";
import { recreateMidiProject } from "../src/midi/recreate.ts";
import { readJson } from "../src/core/run-store.ts";

const brief: SongBrief = {
  title: "Rainy Window",
  genre: "lo-fi",
  mood: "sad",
  bpm: 72,
  key: "Am",
  instrumentation: ["electric piano", "drums", "bass"],
  structure: [{ name: "intro", direction: "sparse" }],
  durationSeconds: 30,
};

test("recreate runs analysis, MIDI export, render, judgement, and revision with replay fixtures", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-recreate-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const audioPath = fileURLToPath(new URL("../fixtures/demo-draft.wav", import.meta.url));
  const runDir = path.join(root, "run");
  await mkdir(runDir, { recursive: true });
  const run: MusicRunResult = {
    runDir,
    bridge: "replay",
    input: { kind: "text", text: "rain" },
    rounds: [{
      round: 1,
      brief,
      draft: { audioPath, stems: [], midi: [], source: "demo", model: "fixture", round: 1 },
      judgement: {
        scores: { melody: 7, arrangement: 7, mix: 7, fitToBrief: 9 },
        top3Fixes: ["a", "b", "c"],
      },
      summary: "summary",
      speech: { status: "unsupported" },
      satisfied: false,
    }],
    finalBrief: brief,
    finalJudgement: {
      scores: { melody: 7, arrangement: 7, mix: 7, fitToBrief: 9 },
      top3Fixes: ["a", "b", "c"],
    },
    satisfied: false,
  };
  await writeFile(path.join(runDir, "result.json"), JSON.stringify(run));
  const bridge = new ReplayMidiBridge();
  const planRequests: PlanMidiArrangementRequest[] = [];
  const plan = bridge.planMidiArrangement.bind(bridge);
  bridge.planMidiArrangement = (request) => {
    planRequests.push(request);
    return plan(request);
  };
  const renderCalls: string[] = [];
  const result = await recreateMidiProject({
    runDir,
    engineDir: path.join(root, "engine"),
    bridge,
    maxRounds: 2,
    renderProject: async ({ projectDir, tag }) => {
      renderCalls.push(projectDir);
      const renderDir = path.join(projectDir, "renders", tag ?? "midi");
      await mkdir(renderDir, { recursive: true });
      const audioPath = path.join(renderDir, "master.wav");
      const receiptPath = path.join(renderDir, "render_receipt.json");
      await writeFile(audioPath, "render");
      await writeFile(receiptPath, "{}");
      return { audioPath, receiptPath, stdout: "", stderr: "" };
    },
  });
  assert.equal(result.rounds.length, 2);
  assert.equal(result.bridge, "replay");
  assert.match(result.notice ?? "", /recorded transcripts/u);
  assert.equal(result.satisfied, true);
  assert.equal(result.finalJudgement.scores.fidelity, 9);
  assert.equal(renderCalls.length, 2);
  assert.equal(planRequests[1]?.previousArrangement?.summary, result.rounds[0]?.arrangement.summary);
  const song = await readJson<{
    bpm: number;
    bars: number;
    time_signature: [number, number];
    tracks: Record<string, { kind: string; engine: { name: string } }>;
  }>(
    path.join(result.projectDir, "song.json"),
  );
  assert.equal(song.bpm, 80);
  assert.equal(song.bars, 4);
  assert.deepEqual(song.time_signature, [4, 4]);
  assert.deepEqual(Object.keys(song.tracks).sort(), ["bass", "chords", "drums", "lead"]);
  assert.ok(Object.values(song.tracks).every((track) => track.kind === "midi"));
  assert.equal(song.tracks.drums?.engine.name, "kit");
  assert.equal(await readFile(result.renderPath, "utf8"), "render");
  const saved = await readJson<{ rounds: unknown[] }>(path.join(runDir, "midi-recreation", "result.json"));
  assert.equal(saved.rounds.length, 2);
  const projectMetadata = await readJson<{ draft: { source: string; model: string } }>(
    path.join(result.projectDir, "pawmusic-agent.json"),
  );
  assert.equal(projectMetadata.draft.source, "demo");
  assert.equal(projectMetadata.draft.model, "replay-midi-plan");
});

test("recreate fails before model calls when the engine is missing", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-recreate-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const audioPath = fileURLToPath(new URL("../fixtures/demo-draft.wav", import.meta.url));
  const runDir = path.join(root, "run");
  await mkdir(runDir, { recursive: true });
  const run: MusicRunResult = {
    runDir,
    bridge: "replay",
    input: { kind: "text", text: "rain" },
    rounds: [{
      round: 1,
      brief,
      draft: { audioPath, stems: [], midi: [], source: "demo", model: "fixture", round: 1 },
      judgement: { scores: { melody: 7, arrangement: 7, mix: 7, fitToBrief: 9 }, top3Fixes: ["a", "b", "c"] },
      summary: "summary",
      speech: { status: "unsupported" },
      satisfied: false,
    }],
    finalBrief: brief,
    finalJudgement: { scores: { melody: 7, arrangement: 7, mix: 7, fitToBrief: 9 }, top3Fixes: ["a", "b", "c"] },
    satisfied: false,
  };
  await writeFile(path.join(runDir, "result.json"), JSON.stringify(run));
  const bridge = new ReplayMidiBridge();
  let analyzeCalls = 0;
  bridge.analyzeAudioForMidi = async (request) => {
    analyzeCalls += 1;
    return new ReplayMidiBridge().analyzeAudioForMidi(request);
  };
  await assert.rejects(
    recreateMidiProject({ runDir, engineDir: path.join(root, "missing-engine"), bridge }),
    /CLI not found/u,
  );
  assert.equal(analyzeCalls, 0);
});

test("recreate refuses an existing output directory before model calls", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-recreate-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const audioPath = fileURLToPath(new URL("../fixtures/demo-draft.wav", import.meta.url));
  const runDir = path.join(root, "run");
  await mkdir(path.join(runDir, "midi-recreation"), { recursive: true });
  await writeFile(path.join(runDir, "midi-recreation", "keep.txt"), "keep");
  const run: MusicRunResult = {
    runDir,
    bridge: "replay",
    input: { kind: "text", text: "rain" },
    rounds: [{
      round: 1,
      brief,
      draft: { audioPath, stems: [], midi: [], source: "demo", model: "fixture", round: 1 },
      judgement: { scores: { melody: 7, arrangement: 7, mix: 7, fitToBrief: 9 }, top3Fixes: ["a", "b", "c"] },
      summary: "summary",
      speech: { status: "unsupported" },
      satisfied: false,
    }],
    finalBrief: brief,
    finalJudgement: { scores: { melody: 7, arrangement: 7, mix: 7, fitToBrief: 9 }, top3Fixes: ["a", "b", "c"] },
    satisfied: false,
  };
  await writeFile(path.join(runDir, "result.json"), JSON.stringify(run));
  const bridge = new ReplayMidiBridge();
  let analyzeCalls = 0;
  bridge.analyzeAudioForMidi = async (request) => {
    analyzeCalls += 1;
    return new ReplayMidiBridge().analyzeAudioForMidi(request);
  };
  await assert.rejects(
    recreateMidiProject({
      runDir,
      engineDir: path.join(root, "engine"),
      bridge,
      renderProject: async () => { throw new Error("renderer should not run"); },
    }),
    /already exists/u,
  );
  assert.equal(analyzeCalls, 0);
});
