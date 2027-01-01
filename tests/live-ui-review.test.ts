import assert from "node:assert/strict";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdtemp, mkdir, readFile, realpath, rm, utimes, writeFile } from "node:fs/promises";
import { createInterface, type Interface } from "node:readline";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const pluginRoot = fileURLToPath(new URL("../plugins/pawmusic-agent/", import.meta.url));
const stateModule: any = await import(pathToFileURL(path.join(pluginRoot, "server/state.mjs")).href);
const serverModule: any = await import(pathToFileURL(path.join(pluginRoot, "server/live-server.mjs")).href);
const pipelineModule: any = await import(pathToFileURL(path.join(pluginRoot, "ui", "pipeline.js")).href);
const windowModule: any = await import(pathToFileURL(path.join(pluginRoot, "server/window.mjs")).href);

async function tempDir(prefix: string) {
  return mkdtemp(path.join(os.tmpdir(), prefix));
}

async function writeJson(filePath: string, value: unknown) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(value, null, 2), "utf8");
}

function runResult(title: string, audioPath?: string) {
  return {
    runDir: "ignored-by-state",
    bridge: "replay",
    input: { kind: "text", text: "test idea" },
    rounds: [{
      round: 1,
      brief: { title, genre: "Lo-fi", mood: "Calm", bpm: 72, key: "A minor", durationSeconds: 20 },
      draft: { audioPath, stems: [], midi: [], source: "demo", model: "replay", round: 1 },
      judgement: { scores: { melody: 7, arrangement: 8, mix: 7, fitToBrief: 8 }, top3Fixes: ["Warm the keys"] },
      summary: "A clear late-night mood.",
      speech: { status: "unsupported" },
      satisfied: false,
    }],
    finalBrief: { title, genre: "Lo-fi", mood: "Calm", bpm: 72, key: "A minor", durationSeconds: 20 },
    finalJudgement: { scores: { melody: 7, arrangement: 8, mix: 7, fitToBrief: 8 }, top3Fixes: ["Warm the keys"] },
    satisfied: false,
  };
}

test("spawned children do not inherit credential environment variables", async () => {
  const processModule: any = await import(pathToFileURL(path.join(pluginRoot, "server/process.mjs")).href);
  const previousKey = process.env.STEP_API_KEY;
  const previousToken = process.env.STEPCODE_TOKEN;
  const previousGoogle = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  const previousAws = process.env.AWS_ACCESS_KEY_ID;
  const previousPrivate = process.env.PRIVATE_KEY;
  process.env.STEP_API_KEY = "pawmusic-test-key-canary";
  process.env.STEPCODE_TOKEN = "pawmusic-test-token-canary";
  process.env.GOOGLE_APPLICATION_CREDENTIALS = "pawmusic-test-google-canary";
  process.env.AWS_ACCESS_KEY_ID = "pawmusic-test-aws-canary";
  process.env.PRIVATE_KEY = "pawmusic-test-private-canary";
  try {
     const output = await new Promise<string>((resolve, reject) => {
       const child = processModule.spawnSanitized(process.execPath, [
         "-e",
        "process.stdout.write([process.env.STEP_API_KEY ? 'key' : 'clear', process.env.STEPCODE_TOKEN ? 'token' : 'clear', process.env.GOOGLE_APPLICATION_CREDENTIALS ? 'google' : 'clear', process.env.AWS_ACCESS_KEY_ID ? 'aws' : 'clear', process.env.PRIVATE_KEY ? 'private' : 'clear'].join(','))",
      ], { stdio: ["ignore", "pipe", "pipe"] });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (chunk: Buffer | string) => { stdout += String(chunk); });
      child.stderr.on("data", (chunk: Buffer | string) => { stderr += String(chunk); });
      child.once("error", reject);
      child.once("close", (code: number | null) => code === 0 ? resolve(stdout) : reject(new Error(stderr || `child exited ${code}`)));
    });
    assert.equal(output, "clear,clear,clear,clear,clear");
  } finally {
    if (previousKey === undefined) delete process.env.STEP_API_KEY;
    else process.env.STEP_API_KEY = previousKey;
    if (previousToken === undefined) delete process.env.STEPCODE_TOKEN;
    else process.env.STEPCODE_TOKEN = previousToken;
    if (previousGoogle === undefined) delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
    else process.env.GOOGLE_APPLICATION_CREDENTIALS = previousGoogle;
    if (previousAws === undefined) delete process.env.AWS_ACCESS_KEY_ID;
    else process.env.AWS_ACCESS_KEY_ID = previousAws;
    if (previousPrivate === undefined) delete process.env.PRIVATE_KEY;
    else process.env.PRIVATE_KEY = previousPrivate;
  }
 });

test("audio routes reject active same-origin content types", async (t) => {
  const root = await tempDir("pawmusic-audio-mime-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const runDir = path.join(root, "runs", "mime");
  const payload = path.join(runDir, "payload.html");
  await mkdir(runDir, { recursive: true });
  await writeFile(payload, "<script>fetch('/api/state')</script>", "utf8");
  await writeJson(path.join(runDir, "result.json"), runResult("MIME", payload));
  const server = await serverModule.createPawmusicLiveServer({ pluginRoot, workspaceDir: root });
  t.after(() => server.close());
  const response = await fetch(`${server.url}/api/audio/original`);
  assert.equal(response.status, 415);
  assert.doesNotMatch(await response.text(), /script/iu);
});

test("partial MIDI renders require a receipt and non-empty audio", async (t) => {
  const root = await tempDir("pawmusic-render-receipt-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const runDir = path.join(root, "runs", "render");
  const projectDir = path.join(runDir, "pawmusic");
  const midiProject = path.join(runDir, "midi-recreation", "round-1", "pawmusic");
  const renderPath = path.join(midiProject, "renders", "midi", "master.wav");
  await mkdir(projectDir, { recursive: true });
  await mkdir(path.dirname(renderPath), { recursive: true });
  await writeFile(renderPath, Buffer.alloc(0));
  await writeJson(path.join(runDir, "result.json"), { ...runResult("Render"), project: { projectDir } });
  await writeJson(path.join(runDir, "midi-recreation", "round-1", "arrangement.json"), { bpm: 72, bars: 6, timeSignature: "4/4", tracks: [] });
  const state = await stateModule.buildPawmusicState(root);
  assert.equal(state.midi.status, "rendering");
  assert.equal(state.midi.renderPath, null);
  assert.equal(state.audio.reconstruction, null);
});

test("run results without a completed Pawmusic export stay in exporting state", async (t) => {
  const root = await tempDir("pawmusic-export-state-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const runDir = path.join(root, "runs", "export");
  await mkdir(path.join(runDir, "pawmusic"), { recursive: true });
  await writeJson(path.join(runDir, "result.json"), runResult("Exporting"));
  const state = await stateModule.buildPawmusicState(root);
  assert.equal(state.run.status, "exporting");
  assert.equal(state.run.projectDir, null);
});

test("declared but incomplete Pawmusic projects stay in exporting state", async (t) => {
  const root = await tempDir("pawmusic-declared-export-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const runDir = path.join(root, "runs", "declared-export");
  const projectDir = path.join(runDir, "pawmusic");
  await mkdir(projectDir, { recursive: true });
  await writeJson(path.join(runDir, "result.json"), { ...runResult("Declared Export"), project: { projectDir } });
  const state = await stateModule.buildPawmusicState(root);
  assert.equal(state.run.status, "exporting");
  assert.equal(state.run.projectDir, null);
});

test("completed MIDI results reject zero-byte renders without receipts", async (t) => {
  const root = await tempDir("pawmusic-midi-result-render-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const runDir = path.join(root, "runs", "midi-result");
  const projectDir = path.join(runDir, "pawmusic");
  const midiProject = path.join(runDir, "midi-recreation", "round-1", "pawmusic");
  const renderPath = path.join(midiProject, "renders", "midi", "master.wav");
  await mkdir(projectDir, { recursive: true });
  await mkdir(path.dirname(renderPath), { recursive: true });
  await writeFile(renderPath, Buffer.alloc(0));
  await writeJson(path.join(runDir, "result.json"), { ...runResult("MIDI Result"), project: { projectDir } });
  await writeJson(path.join(runDir, "midi-recreation", "result.json"), {
    bridge: "replay",
    rounds: [{ round: 1, projectDir: midiProject, renderPath, satisfied: true }],
    projectDir: midiProject,
    renderPath,
    satisfied: true,
  });
  await assert.rejects(() => stateModule.buildPawmusicState(root), /render is incomplete/iu);
});

test("missing explicit run directories fail instead of watching an empty state", async (t) => {
  const root = await tempDir("pawmusic-missing-run-");
  t.after(() => rm(root, { recursive: true, force: true }));
  await assert.rejects(() => stateModule.buildPawmusicState(root, path.join(root, "runs", "missing")), /does not exist/iu);
});

test("brief-only partial runs expose their brief and round", async (t) => {
  const root = await tempDir("pawmusic-brief-only-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const runDir = path.join(root, "runs", "brief");
  await writeJson(path.join(runDir, "brief-round-1.json"), runResult("Brief Only").finalBrief);
  const state = await stateModule.buildPawmusicState(root);
  assert.equal(state.run.title, "Brief Only");
  assert.equal(state.run.status, "drafting");
  assert.equal(state.run.activeRound, 1);
  assert.equal(state.run.rounds.length, 1);
  assert.equal(state.run.rounds[0].status, "drafting");
});

test("pipeline marks export active only after music judging completes", () => {
  assert.deepEqual(pipelineModule.derivePipelineStages({
    run: { status: "exporting", rounds: [{ status: "complete", hasDraft: true }] },
    midi: null,
  }), {
    draft: "complete",
    judge: "complete",
    export: "active",
    midi: "pending",
    render: "pending",
  });
});

test("concurrent refreshes serialize behind an in-flight stale read", async (t) => {
  const root = await tempDir("pawmusic-refresh-race-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const runDir = path.join(root, "runs", "refresh");
  const resultPath = path.join(runDir, "result.json");
  await writeJson(resultPath, runResult("Old"));
  let hold = false;
  let releaseHold = () => {};
  let markStarted = () => {};
  const holdStarted = new Promise<void>((resolve) => { markStarted = resolve; });
  const holdGate = new Promise<void>((resolve) => { releaseHold = resolve; });
  const server = await serverModule.createPawmusicLiveServer({
    pluginRoot,
    workspaceDir: root,
    buildState: async (workspace: string, selectedRun?: string) => {
      if (hold) {
        markStarted();
        await holdGate;
        return server.state;
      }
      return stateModule.buildPawmusicState(workspace, selectedRun);
    },
  });
  t.after(() => server.close());
  await writeJson(resultPath, runResult("New"));
  hold = true;
  const firstPromise = server.refresh();
  await holdStarted;
  hold = false;
  const secondPromise = server.refresh();
  releaseHold();
  const [first, second] = await Promise.all([firstPromise, secondPromise]);
  assert.equal(first.run?.title, "Old", first.error ?? "run missing");
  assert.equal(second.run?.title, "New", second.error ?? "run missing");
});

test("open-project labels the run-folder fallback when the project is incomplete", async (t) => {
  const root = await tempDir("pawmusic-missing-target-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const runDir = path.join(root, "runs", "missing");
  const missingProject = path.join(runDir, "does-not-exist");
  await writeJson(path.join(runDir, "result.json"), { ...runResult("Missing"), project: { projectDir: missingProject } });
  let openedTarget = null;
  const server = await serverModule.createPawmusicLiveServer({
    pluginRoot,
    workspaceDir: root,
    openTarget: async (target: string) => { openedTarget = target; },
  });
  t.after(() => server.close());
  const port = new URL(server.url).port;
  const response = await fetch(`${server.url}/api/open-project`, {
    method: "POST",
    headers: { Origin: `http://127.0.0.1:${port}` },
  });
  const responseBody = await response.text();
  assert.equal(response.status, 200, responseBody);
  const canonicalRunDir = await realpath(runDir);
  assert.equal(openedTarget, canonicalRunDir);
  assert.deepEqual(JSON.parse(responseBody), { requested: true, kind: "run-folder", target: canonicalRunDir });
});

test("MIDI activity promotes its owning run during auto-discovery", async (t) => {
  const root = await tempDir("pawmusic-midi-discovery-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const older = path.join(root, "runs", "older");
  const newer = path.join(root, "runs", "newer");
  await writeJson(path.join(older, "result.json"), runResult("Older"));
  await writeJson(path.join(newer, "result.json"), runResult("Newer"));
  await utimes(path.join(older, "result.json"), new Date("2026-01-01T00:00:00Z"), new Date("2026-01-01T00:00:00Z"));
  await utimes(path.join(newer, "result.json"), new Date("2026-01-02T00:00:00Z"), new Date("2026-01-02T00:00:00Z"));
  const arrangement = path.join(older, "midi-recreation", "round-1", "arrangement.json");
  await writeJson(arrangement, { bpm: 72, bars: 6, timeSignature: "4/4", tracks: [] });
  await utimes(arrangement, new Date("2026-01-03T00:00:00Z"), new Date("2026-01-03T00:00:00Z"));
  assert.equal(await stateModule.discoverLatestRunRoot(root), older);
});

test("launch waiter rejects a child that exits during the grace period", async () => {
  const processModule: any = await import(pathToFileURL(path.join(pluginRoot, "server/process.mjs")).href);
  const child = new EventEmitter();
  const result = processModule.waitForSuccessfulLaunch(child, 1_000, 50);
  child.emit("spawn");
  setTimeout(() => child.emit("close", 1), 10);
  assert.equal(await result, false);
});

test("launch waiter accepts a child that survives the grace period", async () => {
  const processModule: any = await import(pathToFileURL(path.join(pluginRoot, "server/process.mjs")).href);
  const child = new EventEmitter();
  const result = processModule.waitForSuccessfulLaunch(child, 1_000, 10);
  child.emit("spawn");
  assert.equal(await result, true);
});

test("concurrent MCP watches serialize and close the previous server", { timeout: 15_000 }, async (t) => {
  const root = await tempDir("pawmusic-mcp-race-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const workspaceA = path.join(root, "a");
  const workspaceB = path.join(root, "b");
  await mkdir(workspaceA, { recursive: true });
  await mkdir(workspaceB, { recursive: true });
  const child: ChildProcessWithoutNullStreams = spawn(process.execPath, [path.join(pluginRoot, "server", "mcp-server.mjs")], {
    cwd: pluginRoot,
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
  const lines: Interface = createInterface({ input: child.stdout });
  const pending = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }>();
  let nextId = 1;
  lines.on("line", (line) => {
    const message = JSON.parse(line);
    const waiter = pending.get(message.id);
    if (!waiter) return;
    pending.delete(message.id);
    if (message.error) waiter.reject(new Error(message.error.message));
    else waiter.resolve(message.result);
  });
  const call = (method: string, params?: unknown) => new Promise<any>((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
  });
  t.after(async () => {
    lines.close();
    if (child.exitCode === null) {
      child.stdin.end();
      await new Promise((resolve) => child.once("exit", resolve));
    }
  });

  const [watchA, watchB] = await Promise.all([
    call("tools/call", { name: "pawmusic_live_watch", arguments: { workspaceDir: workspaceA, open: false } }),
    call("tools/call", { name: "pawmusic_live_watch", arguments: { workspaceDir: workspaceB, open: false } }),
  ]);
  const valueA = JSON.parse(watchA.content[0].text);
  const valueB = JSON.parse(watchB.content[0].text);
  assert.notEqual(valueA.url, valueB.url);
  const status = await call("tools/call", { name: "pawmusic_live_status", arguments: {} });
  assert.equal(JSON.parse(status.content[0].text).url, valueB.url);
  await assert.rejects(() => fetch(valueA.url));
});

test("plugin UI exposes an accessible export stage", async () => {
  const html = await readFile(path.join(pluginRoot, "ui", "index.html"), "utf8");
  assert.match(html, /data-stage="export"/u);
  assert.match(html, /data-stage-state/u);
});
