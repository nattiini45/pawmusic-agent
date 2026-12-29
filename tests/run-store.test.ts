import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  createRunDir,
  readJson,
  safeStem,
  sha256File,
  timestampForRun,
  writeJsonAtomic,
  writeTextAtomic,
} from "../src/core/run-store.ts";

test("timestampForRun is deterministic and filesystem-safe", () => {
  assert.equal(timestampForRun(Date.parse("2026-12-29T19:20:21.456Z")), "2026-12-29T19-20-21-456Z");
});

test("run store writes atomic text and JSON under runs/<timestamp>", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-agent-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const runDir = await createRunDir(root, Date.parse("2026-12-29T19:20:21.456Z"));
  assert.equal(path.basename(runDir), "2026-12-29T19-20-21-456Z");
  assert.equal(path.basename(path.dirname(runDir)), "runs");

  const textPath = path.join(runDir, "note.txt");
  await writeTextAtomic(textPath, "hello");
  assert.equal(await readFile(textPath, "utf8"), "hello");

  const jsonPath = path.join(runDir, "nested/result.json");
  await writeJsonAtomic(jsonPath, { ok: true });
  assert.deepEqual(await readJson<{ ok: boolean }>(jsonPath), { ok: true });
});

test("sha256File matches Node crypto and safeStem removes unsafe characters", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-agent-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const filePath = path.join(root, "asset.wav");
  await writeFile(filePath, "audio");
  const expected = createHash("sha256").update("audio").digest("hex");
  assert.equal(await sha256File(filePath), expected);
  assert.equal(safeStem("  Rainy / Window:  "), "Rainy-Window");
  assert.equal(safeStem("***"), "asset");
  assert.equal(safeStem(".."), "asset");
});
