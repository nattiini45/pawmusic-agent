import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { readJson, sha256File } from "../src/core/run-store.ts";
import type { MusicDraft, SongBrief } from "../src/core/types.ts";
import { exportPawmusicProject } from "../src/pawmusic/adapter.ts";

const brief: SongBrief = {
  title: "Rainy Window",
  genre: "lo-fi",
  mood: "sad",
  bpm: 80,
  key: "Am",
  instrumentation: ["electric piano"],
  structure: [{ name: "intro", direction: "sparse" }],
  durationSeconds: 30,
};

function draft(audioPath: string, overrides: Partial<MusicDraft> = {}): MusicDraft {
  return {
    audioPath,
    stems: [],
    midi: [],
    source: "demo",
    model: "test fixture",
    round: 1,
    ...overrides,
  };
}

test("Pawmusic adapter writes the stereo-audio fallback with a content-hash recording", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-agent-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const audioPath = path.join(root, "draft.wav");
  await writeFile(audioPath, "audio");
  const projectDir = path.join(root, "project");
  const result = await exportPawmusicProject({
    projectDir,
    brief,
    draft: draft(audioPath),
    createdAt: "2026-12-29T20:00:00.000Z",
  });
  const song = await readJson<{
    schema_version: number;
    sound: number;
    bars: number;
    tracks: Record<string, { kind: string; source: string; engine: { type: string; params?: Record<string, unknown> } }>;
  }>(result.songPath);
  assert.equal(song.schema_version, 1);
  assert.equal(song.sound, 3);
  assert.equal(song.bars, 10);
  assert.deepEqual(result.tracks, ["mix"]);
  assert.equal(song.tracks.mix?.kind, "stem");
  assert.deepEqual(song.tracks.mix?.engine, { type: "audio" });
  const hash = await sha256File(audioPath);
  assert.equal(song.tracks.mix?.source, `recordings/mix-${hash.slice(0, 8)}.wav`);
  assert.equal(await readFile(path.join(projectDir, song.tracks.mix!.source), "utf8"), "audio");
  assert.match(await readFile(result.memoryPath, "utf8"), /Rainy Window/u);
});

test("Pawmusic adapter writes one track per stem and MIDI asset", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-agent-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const stemsDir = path.join(root, "sources");
  await mkdir(stemsDir, { recursive: true });
  const drums = path.join(stemsDir, "drums.wav");
  const bass = path.join(stemsDir, "bass.wav");
  const lead = path.join(stemsDir, "lead.mid");
  await writeFile(drums, "drums");
  await writeFile(bass, "bass");
  await writeFile(lead, "midi");
  const result = await exportPawmusicProject({
    projectDir: path.join(root, "project"),
    brief,
    draft: draft(drums, {
      stems: [
        { name: "drums", path: drums },
        { name: "bass", path: bass },
      ],
      midi: [{ name: "lead", path: lead }],
    }),
  });
  const song = await readJson<{
    tracks: Record<string, { kind: string; source: string; engine: { type: string; params?: Record<string, unknown> } }>;
  }>(result.songPath);
  assert.deepEqual(result.tracks.sort(), ["bass", "drums", "lead"]);
  assert.equal(song.tracks.drums?.kind, "stem");
  assert.equal(song.tracks.bass?.kind, "stem");
  assert.equal(song.tracks.lead?.kind, "midi");
  assert.equal(song.tracks.lead?.engine.type, "synth");
  assert.deepEqual(song.tracks.lead?.engine.params, { tuning: "tuned" });
  assert.match(song.tracks.lead?.source ?? "", /^midi\/lead-[0-9a-f]{8}\.mid$/u);
});

test("Pawmusic adapter preserves reserved track ids as own properties", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-agent-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const audioPath = path.join(root, "draft.wav");
  await writeFile(audioPath, "audio");
  const result = await exportPawmusicProject({
    projectDir: path.join(root, "project"),
    brief,
    draft: draft(audioPath, { stems: [{ name: "__proto__", path: audioPath }] }),
  });
  const song = await readJson<{ tracks: Record<string, { source: string }> }>(result.songPath);
  assert.deepEqual(result.tracks, ["__proto__"]);
  assert.equal(Object.hasOwn(song.tracks, "__proto__"), true);
  assert.match(song.tracks.__proto__?.source ?? "", /^recordings\/__proto__-/u);
});

test("Pawmusic adapter refuses to overwrite a non-empty project directory", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-agent-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const projectDir = path.join(root, "project");
  await mkdir(projectDir, { recursive: true });
  await writeFile(path.join(projectDir, "keep.txt"), "keep");
  await assert.rejects(
    exportPawmusicProject({ projectDir, brief, draft: draft(path.join(root, "missing.wav")) }),
    /must be empty/u,
  );
});
