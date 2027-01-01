import assert from "node:assert/strict";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, symlink, utimes, writeFile } from "node:fs/promises";
import http from "node:http";
import { createInterface, type Interface } from "node:readline";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const pluginRoot = fileURLToPath(new URL("../plugins/pawmusic-agent/", import.meta.url));
const stateModule: any = await import(pathToFileURL(path.join(pluginRoot, "server/state.mjs")).href);
const serverModule: any = await import(pathToFileURL(path.join(pluginRoot, "server/live-server.mjs")).href);
const pipelineModule: any = await import(pathToFileURL(path.join(pluginRoot, "ui", "pipeline.js")).href);
const windowModule: any = await import(pathToFileURL(path.join(pluginRoot, "server", "window.mjs")).href);

async function tempDir(prefix: string) {
  return mkdtemp(path.join(os.tmpdir(), prefix));
}

async function writeJson(filePath: string, value: unknown) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(value, null, 2), "utf8");
}

async function readSseUntil(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  predicate: (text: string) => boolean,
  timeoutMs = 5_000,
): Promise<string> {
  const decoder = new TextDecoder();
  const deadline = Date.now() + timeoutMs;
  let text = "";
  while (Date.now() < deadline) {
    const { value, done } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
    if (predicate(text)) return text;
  }
  throw new Error(`Timed out waiting for SSE state. Last events: ${text.slice(-500)}`);
}

async function writeCompleteProject(projectDir: string) {
  await mkdir(projectDir, { recursive: true });
  await writeJson(path.join(projectDir, "song.json"), { schema_version: 1, sound: 3 });
  await writeFile(path.join(projectDir, "memory.md"), "# Test project\n", "utf8");
  await writeJson(path.join(projectDir, "pawmusic-agent.json"), { schema_version: 1 });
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

function midiResult(projectDir: string, renderPath: string) {
  const judgement = {
    scores: { fidelity: 5, melody: 6, rhythm: 5, harmony: 6, arrangement: 5, timbre: 4 },
    top3Fixes: ["Match loudness"],
  };
  const tracks = [
    { id: "drums", name: "Drums", role: "drums", instrument: "drumkit", channel: 9, gainDb: -8, pan: 0, notes: [{}, {}] },
    { id: "bass", name: "Bass", role: "bass", instrument: "fingered_bass", channel: 0, gainDb: -5, pan: -0.1, notes: [{}] },
  ];
  return {
    runDir: "ignored-by-state",
    bridge: "replay",
    notice: "Recorded transcripts only.",
    originalAudioPath: "ignored-by-state",
    engineDir: "ignored-by-state",
    analysis: { bpm: 72, key: "A minor" },
    rounds: [{ round: 1, arrangement: { bpm: 72, bars: 6, timeSignature: "4/4", tracks }, judgement, satisfied: false, projectDir, renderPath }],
    finalArrangement: { bpm: 72, bars: 6, timeSignature: "4/4", tracks },
    finalJudgement: judgement,
    satisfied: false,
    projectDir,
    renderPath,
  };
}

test("state discovery ignores nested MIDI results and selects the latest run", async (t) => {
  const root = await tempDir("pawmusic-state-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const older = path.join(root, "runs", "older", "result.json");
  const newer = path.join(root, "runs", "newer", "result.json");
  const nestedMidi = path.join(root, "runs", "newer", "midi-recreation", "result.json");
  await writeJson(older, runResult("Older"));
  await writeJson(newer, runResult("Newer"));
  await writeJson(nestedMidi, midiResult(path.join(root, "project"), path.join(root, "render.wav")));
  await writeFile(path.join(root, "render.wav"), Buffer.from([0]));
  await writeJson(path.join(root, "render_receipt.json"), { ok: true });
  await utimes(older, new Date("2026-01-01T00:00:00Z"), new Date("2026-01-01T00:00:00Z"));
  await utimes(newer, new Date("2026-01-02T00:00:00Z"), new Date("2026-01-02T00:00:00Z"));
  await utimes(nestedMidi, new Date("2026-01-03T00:00:00Z"), new Date("2026-01-03T00:00:00Z"));

  assert.equal(await stateModule.discoverLatestRun(root), newer);
  const state = await stateModule.buildPawmusicState(root);
  assert.equal(state.run.title, "Newer");
  assert.equal(state.run.rounds.length, 1);
  assert.equal(state.midi.rounds[0].tracks.length, 2);
  assert.equal(state.error, null);
});

test("state resolves workspace-relative artifacts and rejects escaping run paths", async (t) => {
  const root = await tempDir("pawmusic-state-paths-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const runDir = path.join(root, "runs", "safe");
  const original = path.join(runDir, "original.wav");
  const projectDir = path.join(runDir, "midi-recreation", "round-1", "pawmusic");
  const renderPath = path.join(runDir, "midi-recreation", "round-1", "render.wav");
  await mkdir(projectDir, { recursive: true });
  await writeFile(original, Buffer.alloc(0));
  await writeFile(renderPath, Buffer.from([0]));
  await writeJson(path.join(path.dirname(renderPath), "render_receipt.json"), { ok: true });
  await writeJson(path.join(runDir, "result.json"), runResult("Safe", original));
  await writeJson(path.join(runDir, "midi-recreation", "result.json"), midiResult(projectDir, renderPath));

  const state = await stateModule.buildPawmusicState(root);
  assert.equal(state.audio.original.path, original);
  assert.equal(state.audio.reconstruction.path, renderPath);
  assert.equal(state.midi.projectDir, projectDir);
  await assert.rejects(() => stateModule.buildPawmusicState(root, path.join(root, "..", "outside")), /outside the workspace/u);
});

test("live server accepts a workspace reached through a path alias", async (t) => {
  const root = await tempDir("pawmusic-state-alias-target-");
  const aliasRoot = await tempDir("pawmusic-state-alias-");
  t.after(() => rm(root, { recursive: true, force: true }));
  t.after(() => rm(aliasRoot, { recursive: true, force: true }));
  const alias = path.join(aliasRoot, "workspace");
  await symlink(root, alias, process.platform === "win32" ? "junction" : "dir");
  const runDir = path.join(root, "runs", "aliased");
  const original = path.join(runDir, "original.wav");
  await mkdir(runDir, { recursive: true });
  await writeFile(original, Buffer.from([0, 1, 2, 3]));
  await writeJson(path.join(runDir, "result.json"), runResult("Aliased", original));

  const server = await serverModule.createPawmusicLiveServer({ pluginRoot, workspaceDir: alias });
  t.after(() => server.close());
  const state = await (await fetch(`${server.url}/api/state`)).json();
  assert.equal(state.run?.title, "Aliased", state.error ?? "run missing");
  assert.equal(state.error, null);
});

test("state exposes an active music run before the run-level result exists", async (t) => {
  const root = await tempDir("pawmusic-state-active-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const runDir = path.join(root, "runs", "active");
  const roundDir = path.join(runDir, "round-1");
  const original = path.join(roundDir, "draft.wav");
  await mkdir(roundDir, { recursive: true });
  await writeFile(original, Buffer.alloc(0));
  const result = runResult("Active Session", original);
  await writeJson(path.join(runDir, "input.json"), result.input);
  await writeJson(path.join(runDir, "brief-round-1.json"), result.finalBrief);
  await writeJson(path.join(roundDir, "draft.json"), result.rounds[0]!.draft);
  await writeJson(path.join(roundDir, "judgement.json"), result.finalJudgement);

  const state = await stateModule.buildPawmusicState(root);
  assert.equal(state.run.title, "Active Session");
  assert.equal(state.run.status, "summarizing");
  assert.equal(state.run.rounds.length, 1);
  assert.equal(state.run.rounds[0].status, "summarizing");
  assert.equal(state.audio.original.path, original);
  assert.equal(state.audio.original.source, "demo");
  assert.equal(state.audio.original.model, "replay");
});

test("state exposes in-progress MIDI rounds and normal Pawmusic project paths", async (t) => {
  const root = await tempDir("pawmusic-state-midi-active-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const runDir = path.join(root, "runs", "midi-active");
  const projectDir = path.join(runDir, "pawmusic");
  const midiProject = path.join(runDir, "midi-recreation", "round-1", "pawmusic");
  const renderPath = path.join(midiProject, "renders", "midi", "master.wav");
  await mkdir(projectDir, { recursive: true });
  await writeCompleteProject(projectDir);
  await mkdir(path.dirname(renderPath), { recursive: true });
  await writeFile(renderPath, Buffer.from([0]));
  await writeJson(path.join(path.dirname(renderPath), "render_receipt.json"), { ok: true });
  const result = { ...runResult("MIDI Active"), project: { projectDir } };
  await writeJson(path.join(runDir, "result.json"), result);
  const midi = midiResult(midiProject, renderPath);
  await writeJson(path.join(runDir, "midi-recreation", "round-1", "arrangement.json"), midi.finalArrangement);

  const state = await stateModule.buildPawmusicState(root);
  assert.equal(state.run.projectDir, projectDir);
  assert.equal(state.midi.status, "judging");
  assert.equal(state.midi.rounds.length, 1);
  assert.equal(state.midi.rounds[0].tracks.length, 2);
  assert.equal(state.midi.projectDir, midiProject);
  assert.equal(state.audio.reconstruction.path, renderPath);
  await writeJson(path.join(runDir, "midi-recreation", "round-2", "arrangement.json"), midi.finalArrangement);
  const nextRound = await stateModule.buildPawmusicState(root);
  assert.equal(nextRound.midi.activeRound, 2);
  assert.equal(nextRound.midi.status, "planning");
});

test("audio identity changes when the underlying file changes", async (t) => {
  const root = await tempDir("pawmusic-state-audio-version-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const runDir = path.join(root, "runs", "audio");
  const original = path.join(runDir, "draft.wav");
  await mkdir(runDir, { recursive: true });
  await writeFile(original, Buffer.from([1, 2, 3]));
  await writeJson(path.join(runDir, "result.json"), runResult("Audio", original));
  const first = await stateModule.buildPawmusicState(root);
  await utimes(original, new Date("2026-02-01T00:00:00Z"), new Date("2026-02-01T00:00:00Z"));
  const second = await stateModule.buildPawmusicState(root);
  assert.equal(first.audio.original.path, second.audio.original.path);
  assert.notEqual(first.audio.original.version, second.audio.original.version);
});

test("pipeline derives explicit stages with at most one active step", () => {
  assert.deepEqual(pipelineModule.derivePipelineStages({ run: { status: "planning", rounds: [] } }), {
    draft: "active", judge: "pending", export: "pending", midi: "pending", render: "pending",
  });
  assert.deepEqual(pipelineModule.derivePipelineStages({ run: { status: "drafting", rounds: [{ status: "drafting", hasDraft: false }] } }), {
    draft: "active", judge: "pending", export: "pending", midi: "pending", render: "pending",
  });
  assert.deepEqual(pipelineModule.derivePipelineStages({
    run: { status: "complete", rounds: [{ status: "complete", hasDraft: true }] },
    midi: { status: "analyzing", rounds: [] },
  }), {
    draft: "complete", judge: "complete", export: "complete", midi: "active", render: "pending",
  });
  assert.deepEqual(pipelineModule.derivePipelineStages({
    run: { status: "complete", rounds: [{ status: "complete", hasDraft: true }] },
    midi: { status: "judging", rounds: [], renderPath: "render.wav" },
  }), {
    draft: "complete", judge: "complete", export: "complete", midi: "active", render: "complete",
  });
  assert.deepEqual(pipelineModule.derivePipelineStages({
    run: { status: "complete", rounds: [{ status: "complete", hasDraft: true }] },
    midi: { status: "rendering", rounds: [{ status: "complete" }] },
  }), {
    draft: "complete", judge: "complete", export: "complete", midi: "complete", render: "active",
  });
  assert.deepEqual(pipelineModule.derivePipelineStages({
    run: { status: "drafting", rounds: [{ status: "complete", hasDraft: true }, { status: "drafting", hasDraft: false }] },
  }), {
    draft: "active", judge: "pending", export: "pending", midi: "pending", render: "pending",
  });
  assert.deepEqual(pipelineModule.derivePipelineStages({
    run: { status: "complete", rounds: [{ status: "complete", hasDraft: true }] },
    midi: { status: "planning", rounds: [{ status: "complete" }] },
  }), {
    draft: "complete", judge: "complete", export: "complete", midi: "active", render: "pending",
  });
});

test("MIDI satisfaction is preserved for the status badge", async (t) => {
  const root = await tempDir("pawmusic-state-midi-satisfied-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const runDir = path.join(root, "runs", "satisfied");
  const projectDir = path.join(runDir, "midi-recreation", "round-1", "pawmusic");
  const renderPath = path.join(projectDir, "renders", "midi", "master.wav");
  await mkdir(projectDir, { recursive: true });
  await mkdir(path.dirname(renderPath), { recursive: true });
  await writeFile(renderPath, Buffer.from([0]));
  await writeJson(path.join(path.dirname(renderPath), "render_receipt.json"), { ok: true });
  await writeJson(path.join(runDir, "result.json"), runResult("Satisfied"));
  const midi = {
    ...midiResult(projectDir, renderPath),
    satisfied: true,
    finalJudgement: { scores: { fidelity: 9, melody: 9, rhythm: 8, harmony: 9, arrangement: 8, timbre: 8 }, top3Fixes: [] },
  };
  await writeJson(path.join(runDir, "midi-recreation", "result.json"), midi);
  const state = await stateModule.buildPawmusicState(root);
  assert.equal(state.midi.satisfied, true);
});

test("companion launch reports a failed browser spawn honestly", { timeout: 10_000 }, async () => {
  const previous = process.env.PAWMUSIC_BROWSER;
  process.env.PAWMUSIC_BROWSER = path.join(os.tmpdir(), `missing-pawmusic-browser-${process.pid}.exe`);
  try {
    const result = await windowModule.openPawmusicCompanion("http://127.0.0.1:1");
    assert.equal(result.launched, false);
    assert.equal(result.verified, false);
    assert.equal(result.positioned, false);
  } finally {
    if (previous === undefined) delete process.env.PAWMUSIC_BROWSER;
    else process.env.PAWMUSIC_BROWSER = previous;
  }
});

test("live server serves UI, state, SSE updates, audio ranges, and same-origin actions", async (t) => {
  const root = await tempDir("pawmusic-server-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const runDir = path.join(root, "runs", "live");
  const original = path.join(runDir, "original.wav");
  await mkdir(runDir, { recursive: true });
  await writeFile(original, Buffer.from([0, 1, 2, 3, 4, 5, 6, 7]));
  const resultPath = path.join(runDir, "result.json");
  await writeJson(resultPath, runResult("Live", original));
  const server = await serverModule.createPawmusicLiveServer({ pluginRoot, workspaceDir: root });
  t.after(() => server.close());

  const state = await (await fetch(`${server.url}/api/state`)).json();
  assert.equal(state.run?.title, "Live", state.error ?? "run missing");
  assert.equal(state.revision, 1);
  for (const route of ["/", "/styles.css", "/app.js", "/pipeline.js"]) {
    const response = await fetch(`${server.url}${route}`);
    assert.equal(response.status, 200, route);
  }
  const range = await fetch(`${server.url}/api/audio/original`, { headers: { Range: "bytes=1-4" } });
  assert.equal(range.status, 206);
  assert.equal(range.headers.get("content-range"), "bytes 1-4/8");
  assert.deepEqual([...new Uint8Array(await range.arrayBuffer())], [1, 2, 3, 4]);
  const forbiddenHostStatus = await new Promise<number>((resolve, reject) => {
    const request = http.request(server.url, { headers: { Host: "evil.example" } }, (response) => {
      response.resume();
      resolve(response.statusCode ?? 0);
    });
    request.on("error", reject);
    request.end();
  });
  assert.equal(forbiddenHostStatus, 403);

  const port = new URL(server.url).port;
  const refreshed = await fetch(`${server.url}/api/refresh`, { method: "POST", headers: { Origin: `http://127.0.0.1:${port}` } });
  assert.equal(refreshed.status, 200);
  const forbidden = await fetch(`${server.url}/api/refresh`, { method: "POST", headers: { Origin: "https://evil.example" } });
  assert.equal(forbidden.status, 403);
  assert.equal((await fetch(`${server.url}/package.json`)).status, 404);

  const controller = new AbortController();
  const events = await fetch(`${server.url}/api/events`, { signal: controller.signal });
  const reader = events.body!.getReader();
  try {
    const first = await readSseUntil(reader, (text) => text.includes("event: state"));
    assert.match(first, /event: state/u);
    await writeJson(resultPath, runResult("Updated", original));
    const updated = await server.refresh();
    assert.ok(updated.revision > state.revision);
    const second = await readSseUntil(reader, (text) => text.includes("Updated"));
    assert.match(second, /Updated/u);
  } finally {
    controller.abort();
  }
});

test("live server turns malformed run artifacts into a visible error state", async (t) => {
  const root = await tempDir("pawmusic-server-error-");
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "runs", "broken"), { recursive: true });
  await writeFile(path.join(root, "runs", "broken", "result.json"), "{ broken json", "utf8");
  const server = await serverModule.createPawmusicLiveServer({ pluginRoot, workspaceDir: root });
  t.after(() => server.close());
  const state = await (await fetch(`${server.url}/api/state`)).json();
  assert.equal(state.run, null);
  assert.match(state.error, /JSON/u);
  const port = new URL(server.url).port;
  const refreshed = await fetch(`${server.url}/api/refresh`, { method: "POST", headers: { Origin: `http://127.0.0.1:${port}` } });
  assert.equal(refreshed.status, 200);
  assert.match((await refreshed.json()).error, /JSON/u);
});

test("open-project reports file-manager spawn failures", async (t) => {
  const root = await tempDir("pawmusic-open-project-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const runDir = path.join(root, "runs", "open");
  const projectDir = path.join(runDir, "pawmusic");
  await mkdir(projectDir, { recursive: true });
  await writeJson(path.join(runDir, "result.json"), { ...runResult("Open"), project: { projectDir } });
  const server = await serverModule.createPawmusicLiveServer({ pluginRoot, workspaceDir: root });
  t.after(() => server.close());
  const previousPath = process.env.PATH;
  process.env.PATH = "";
  try {
    const port = new URL(server.url).port;
    const response = await fetch(`${server.url}/api/open-project`, { method: "POST", headers: { Origin: `http://127.0.0.1:${port}` } });
    assert.equal(response.status, 500, await response.text());
  } finally {
    if (previousPath === undefined) delete process.env.PATH;
    else process.env.PATH = previousPath;
  }
});

test("MCP connector initializes, lists live tools, watches without opening a browser, and closes", { timeout: 15_000 }, async (t) => {
  const root = await tempDir("pawmusic-mcp-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const child: ChildProcessWithoutNullStreams = spawn(process.execPath, [path.join(pluginRoot, "server", "mcp-server.mjs")], {
    cwd: pluginRoot,
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
  const stderr: string[] = [];
  child.stderr.on("data", (chunk) => stderr.push(String(chunk)));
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

  const initialized = await call("initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "test", version: "1" } });
  assert.equal(initialized.serverInfo.name, "pawmusic-live");
  const listed = await call("tools/list");
  assert.deepEqual(listed.tools.map((tool: any) => tool.name), [
    "pawmusic_live_watch",
    "pawmusic_live_status",
    "pawmusic_live_open",
    "pawmusic_live_refresh",
    "pawmusic_live_close",
  ]);
  const watched = await call("tools/call", { name: "pawmusic_live_watch", arguments: { workspaceDir: root, open: false } });
  const watchedValue = JSON.parse(watched.content[0].text);
  assert.equal(watchedValue.active, true);
  assert.equal(watchedValue.launch.launched, false);
  assert.match(watchedValue.url, /^http:\/\/127\.0\.0\.1:\d+$/u);
  const status = await call("tools/call", { name: "pawmusic_live_status", arguments: {} });
  assert.equal(JSON.parse(status.content[0].text).active, true);
  await assert.rejects(
    () => call("tools/call", { name: "pawmusic_live_watch", arguments: { workspaceDir: root, runDir: "runs/missing", open: false } }),
    /does not exist/iu,
  );
  const retained = await call("tools/call", { name: "pawmusic_live_status", arguments: {} });
  assert.equal(JSON.parse(retained.content[0].text).url, watchedValue.url);
  const closed = await call("tools/call", { name: "pawmusic_live_close", arguments: {} });
  assert.equal(JSON.parse(closed.content[0].text).active, false);
  assert.deepEqual(stderr, []);
});

test("plugin ships the live UI and declares its local MCP connector", async () => {
  const manifest = JSON.parse(await readFile(path.join(pluginRoot, "step.plugin.json"), "utf8"));
  assert.equal(manifest.version, "0.3.0");
  assert.deepEqual(manifest.mcpServers.pawmusic, { command: "node", args: ["server/mcp-server.mjs"] });
  const html = await readFile(path.join(pluginRoot, "ui", "index.html"), "utf8");
  const app = await readFile(path.join(pluginRoot, "ui", "app.js"), "utf8");
  assert.match(html, /Pawmusic Live/u);
  assert.match(html, /data-audio-player="original"/u);
  assert.match(html, /data-audio-player="reconstruction"/u);
  assert.match(html, /id="loading-state"/u);
  assert.match(html, /id="error-state"/u);
  assert.match(html, /data-states="filled loading empty error"/u);
  assert.match(html, /data-when="filled"/u);
  assert.match(html, /id="empty-refresh-button"/u);
  assert.match(html, /id="original-source"/u);
  assert.match(html, /data-stage-state/u);
  assert.match(app, /new EventSource\("\/api\/events"\)/u);
  assert.match(app, /payload\.path/u);
  assert.match(app, /payload\.version/u);
  assert.match(app, /midi\.activeRound/u);
  assert.match(app, /state\?\.error/u);
  assert.doesNotMatch(app, /innerHTML|STEP_API_KEY|bearer token/iu);
  const css = await readFile(path.join(pluginRoot, "ui", "styles.css"), "utf8");
  assert.doesNotMatch(css, /\n\+\.transport-header/u);
});
