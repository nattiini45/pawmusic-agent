import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { parseCliArgs, runCli } from "../src/cli.ts";
import { fileURLToPath } from "node:url";

test("parseCliArgs handles commands, flags, and invalid values", () => {
  assert.deepEqual(parseCliArgs(["demo", "--idea", "rainy", "--output", "out", "--max-rounds", "2"]), {
    command: "demo",
    bridge: "replay",
    outputRoot: "out",
    idea: "rainy",
    maxRounds: 2,
  });
  assert.equal(parseCliArgs(["demo"]).idea, "lo-fi intro, sadder chorus");
  assert.equal(parseCliArgs(["run"]).bridge, "step-plan");
  assert.equal(parseCliArgs(["run", "--bridge", "cli"]).bridge, "cli");
  assert.equal(parseCliArgs(["run", "--audio", "idea.wav"]).audioPath, "idea.wav");
  const audioDemo = parseCliArgs(["demo", "--audio", "idea.wav"]);
  assert.equal(audioDemo.idea, undefined);
  assert.equal(audioDemo.audioPath, "idea.wav");
  assert.equal(parseCliArgs(["--version"]).command, "version");
  assert.throws(() => parseCliArgs(["demo", "--bridge", "other"]), /Unsupported bridge/u);
  assert.throws(() => parseCliArgs(["demo", "--output"]), /requires a value/u);
  assert.throws(() => parseCliArgs(["run", "--max-rounds", "x"]), /must be an integer/u);
});

test("step-plan capabilities are inspectable without a key or network call", async () => {
  const result = (await runCli(["capabilities", "--bridge", "step-plan"])) as {
    bridge: string;
    capabilities: { generateMusic: boolean; synthesizeSpeech: boolean; realtime: boolean };
  };
  assert.equal(result.bridge, "step-plan");
  assert.equal(result.capabilities.generateMusic, true);
  assert.equal(result.capabilities.synthesizeSpeech, true);
  assert.equal(result.capabilities.realtime, false);
});

test("recreate command parses run, engine, bridge, and round options", async (t) => {
  const previous = process.env.PAWMUSIC_ENGINE_DIR;
  delete process.env.PAWMUSIC_ENGINE_DIR;
  t.after(() => {
    if (previous === undefined) delete process.env.PAWMUSIC_ENGINE_DIR;
    else process.env.PAWMUSIC_ENGINE_DIR = previous;
  });
  assert.deepEqual(
    parseCliArgs([
      "recreate",
      "--run-dir",
      "runs/demo",
      "--engine-dir",
      "engine/Pawmusic",
      "--bridge",
      "replay",
      "--max-rounds",
      "2",
    ]),
    {
      command: "recreate",
      bridge: "replay",
      outputRoot: ".",
      runDir: "runs/demo",
      engineDir: "engine/Pawmusic",
      maxRounds: 2,
    },
  );
  assert.throws(() => parseCliArgs(["recreate", "--engine-dir", "engine"]), /requires --run-dir/u);
  assert.throws(() => parseCliArgs(["recreate", "--run-dir", "run"]), /requires --engine-dir/u);
  assert.throws(
    () => parseCliArgs(["recreate", "--run-dir", "run", "--engine-dir", "engine", "--bridge", "plugin"]),
    /recreate supports only replay or cli/u,
  );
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

test("demo command accepts audio input without injecting the default idea", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-agent-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const audioPath = fileURLToPath(new URL("../fixtures/demo-draft.wav", import.meta.url));
  const result = (await runCli([
    "demo",
    "--audio",
    audioPath,
    "--output",
    root,
    "--max-rounds",
    "1",
  ])) as {
    input: { kind: string; text: string };
    rounds: unknown[];
    project: { projectDir: string };
  };
  assert.equal(result.input.kind, "audio");
  assert.equal(result.input.text, "Mik Alufi Intro Vis A Sed Koras");
  assert.equal(result.rounds.length, 1);
  await readFile(path.join(result.project.projectDir, "song.json"), "utf8");
});
