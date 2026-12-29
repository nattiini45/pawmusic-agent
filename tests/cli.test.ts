import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { parseCliArgs, runCli } from "../src/cli.ts";

test("parseCliArgs handles commands, flags, and invalid values", () => {
  assert.deepEqual(parseCliArgs(["demo", "--idea", "rainy", "--output", "out"]), {
    command: "demo",
    bridge: "replay",
    outputRoot: "out",
    idea: "rainy",
  });
  assert.equal(parseCliArgs(["demo"]).outputRoot, ".");
  assert.equal(parseCliArgs(["--version"]).command, "version");
  assert.throws(() => parseCliArgs(["demo", "--bridge", "other"]), /Unsupported bridge/u);
  assert.throws(() => parseCliArgs(["demo", "--output"]), /requires a value/u);
});

test("demo command writes a replay result without subscription calls", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-agent-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const result = (await runCli(["demo", "--output", root, "--idea", "lo-fi intro"])) as {
    notice: string;
    runDir: string;
    brief: { title: string };
    judgement: { scores: { melody: number } };
  };
  assert.match(result.notice, /not StepAudio 3 Music/u);
  assert.equal(result.brief.title, "After the Rain");
  assert.equal(result.judgement.scores.melody, 3);
  const saved = JSON.parse(await readFile(path.join(result.runDir, "demo-result.json"), "utf8"));
  assert.equal(saved.brief.title, "After the Rain");
});
