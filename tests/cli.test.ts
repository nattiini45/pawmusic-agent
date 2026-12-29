import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { parseCliArgs, runCli } from "../src/cli.ts";

test("parseCliArgs handles commands, flags, and invalid values", () => {
  assert.deepEqual(parseCliArgs(["demo", "--idea", "rainy", "--output", "out", "--max-rounds", "2"]), {
    command: "demo",
    bridge: "replay",
    outputRoot: "out",
    idea: "rainy",
    maxRounds: 2,
  });
  assert.equal(parseCliArgs(["demo"]).idea, "lo-fi intro, sadder chorus");
  assert.equal(parseCliArgs(["run"]).bridge, "cli");
  assert.equal(parseCliArgs(["run", "--audio", "idea.wav"]).audioPath, "idea.wav");
  assert.equal(parseCliArgs(["--version"]).command, "version");
  assert.throws(() => parseCliArgs(["demo", "--bridge", "other"]), /Unsupported bridge/u);
  assert.throws(() => parseCliArgs(["demo", "--output"]), /requires a value/u);
  assert.throws(() => parseCliArgs(["run", "--max-rounds", "x"]), /must be an integer/u);
});

test("demo command writes a replay result without subscription calls", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-agent-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const result = (await runCli(["demo", "--output", root, "--idea", "lo-fi intro"])) as {
    notice: string;
    runDir: string;
    rounds: Array<{ round: number; speech: { status: string } }>;
    finalBrief: { title: string };
    finalJudgement: { scores: { melody: number } };
    project: { projectDir: string; tracks: string[] };
  };
  assert.match(result.notice, /not StepAudio 3 Music/u);
  assert.equal(result.finalBrief.title, "Rainy Window");
  assert.equal(result.finalJudgement.scores.melody, 3);
  assert.equal(result.rounds.length, 3);
  assert.ok(result.rounds.every((round) => round.speech.status === "unsupported"));
  assert.deepEqual(result.project.tracks, ["mix"]);
  const saved = JSON.parse(await readFile(path.join(result.runDir, "result.json"), "utf8"));
  assert.equal(saved.finalBrief.title, "Rainy Window");
  assert.equal(saved.rounds.length, 3);
  assert.equal(saved.project.projectDir, result.project.projectDir);
});
