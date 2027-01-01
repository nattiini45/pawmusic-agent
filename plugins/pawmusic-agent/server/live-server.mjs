import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { spawnSanitized, waitForSuccessfulLaunch } from "./process.mjs";
import { buildPawmusicState } from "./state.mjs";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
};

const AUDIO_MIME = {
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".flac": "audio/flac",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
};

function isInside(parent, candidate) {
  const relative = path.relative(path.resolve(parent), path.resolve(candidate));
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function sameOrigin(request, port) {
  const origin = request.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === `127.0.0.1:${port}`; } catch { return false; }
}

function allowedHost(request, port) {
  const host = String(request.headers.host ?? "").toLowerCase();
  return host === `127.0.0.1:${port}` || host === `localhost:${port}`;
}

function contentTypeFor(filePath, fallback = "application/octet-stream") {
  return MIME[path.extname(filePath).toLowerCase()] ?? fallback;
}

function audioContentTypeFor(filePath) {
  return AUDIO_MIME[path.extname(filePath).toLowerCase()] ?? null;
}

async function canonicalPath(filePath) {
  return realpath(filePath);
}

async function openInFileManager(target) {
  const command = process.platform === "win32" ? "explorer.exe" : process.platform === "darwin" ? "open" : "xdg-open";
  const child = spawnSanitized(command, [target], { detached: true, stdio: "ignore", windowsHide: true });
  const launched = await waitForSuccessfulLaunch(child);
  child.unref();
  if (!launched) throw new Error("The file manager could not be started.");
}

async function sendFile(response, filePath, contentType, range, extraHeaders = {}) {
  const info = await stat(filePath);
  const total = info.size;
  if (total === 0) {
    response.writeHead(200, {
      "Content-Type": contentType,
      "Content-Length": 0,
      "Accept-Ranges": "bytes",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders,
      "Cache-Control": "no-store",
    });
    response.end();
    return;
  }
  let start = 0;
  let end = total - 1;
  let status = 200;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/u.exec(range);
    if (!match) {
      response.writeHead(416, { "Content-Range": `bytes */${total}` });
      response.end();
      return;
    }
    if (match[1]) {
      start = Number(match[1]);
      end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
    } else if (match[2]) {
      start = Math.max(0, total - Number(match[2]));
      end = total - 1;
    }
    if (start > end || start >= total) {
      response.writeHead(416, { "Content-Range": `bytes */${total}` });
      response.end();
      return;
    }
    status = 206;
  }
  response.writeHead(status, {
    "Content-Type": contentType,
    "Content-Length": end - start + 1,
    "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
    ...extraHeaders,
    ...(status === 206 ? { "Content-Range": `bytes ${start}-${end}/${total}` } : {}),
    "Cache-Control": "no-store",
  });
  const stream = createReadStream(filePath, { start, end });
  stream.on("error", () => response.destroy());
  stream.pipe(response);
}

export async function createPawmusicLiveServer(options) {
  const pluginRoot = path.resolve(options.pluginRoot);
  const workspaceDir = path.resolve(options.workspaceDir);
  const uiRoot = path.join(pluginRoot, "ui");
  const buildState = options.buildState ?? buildPawmusicState;
  const openTarget = options.openTarget ?? openInFileManager;
  const clients = new Set();
  let currentState = null;
  let currentSerialized = "";
  let currentDataSerialized = "";
  let revision = 0;
  let activeRefresh = null;
  let closed = false;

  const server = http.createServer(async (request, response) => {
    try {
      if (!allowedHost(request, server.address().port)) {
        response.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
        response.end("Forbidden host");
        return;
      }
      const url = new URL(request.url ?? "/", `http://127.0.0.1:${server.address().port}`);
      if (request.method === "GET" && url.pathname === "/api/state") {
        response.writeHead(200, { "Content-Type": MIME[".json"], "Cache-Control": "no-store" });
        response.end(JSON.stringify(currentState));
        return;
      }
      if (request.method === "GET" && url.pathname === "/api/events") {
        response.writeHead(200, {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          "X-Accel-Buffering": "no",
        });
        response.write(`event: state\ndata: ${currentSerialized}\n\n`);
        clients.add(response);
        const keepAlive = setInterval(() => response.write(": keepalive\n\n"), 15_000);
        request.on("close", () => {
          clearInterval(keepAlive);
          clients.delete(response);
        });
        return;
      }
      if (request.method === "GET" && url.pathname === "/api/audio/original") {
        const filePath = currentState?.audio?.original?.path;
        if (!filePath || !isInside(workspaceDir, filePath)) throw new Error("Original audio is unavailable.");
        const canonicalRoot = await canonicalPath(workspaceDir);
        const canonicalFile = await canonicalPath(filePath);
        if (!isInside(canonicalRoot, canonicalFile)) throw new Error("Original audio is unavailable.");
        const contentType = audioContentTypeFor(canonicalFile);
        if (!contentType) {
          response.writeHead(415, { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" });
          response.end("Unsupported audio type.");
          return;
        }
        await sendFile(response, canonicalFile, contentType, request.headers.range, { "Content-Security-Policy": "default-src 'none'; sandbox" });
        return;
      }
      if (request.method === "GET" && url.pathname === "/api/audio/reconstruction") {
        const filePath = currentState?.audio?.reconstruction?.path;
        if (!filePath || !isInside(workspaceDir, filePath)) throw new Error("Reconstruction audio is unavailable.");
        const canonicalRoot = await canonicalPath(workspaceDir);
        const canonicalFile = await canonicalPath(filePath);
        if (!isInside(canonicalRoot, canonicalFile)) throw new Error("Reconstruction audio is unavailable.");
        const contentType = audioContentTypeFor(canonicalFile);
        if (!contentType) {
          response.writeHead(415, { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" });
          response.end("Unsupported audio type.");
          return;
        }
        await sendFile(response, canonicalFile, contentType, request.headers.range, { "Content-Security-Policy": "default-src 'none'; sandbox" });
        return;
      }
      if (request.method === "POST" && (url.pathname === "/api/open-project" || url.pathname === "/api/refresh")) {
        if (!sameOrigin(request, server.address().port)) {
          response.writeHead(403);
          response.end("Forbidden");
          return;
        }
        if (url.pathname === "/api/refresh") {
          await refresh();
          response.writeHead(200, { "Content-Type": MIME[".json"] });
          response.end(JSON.stringify(currentState));
          return;
        }
        const midiProject = currentState?.midi?.projectDir;
        const runProject = currentState?.run?.projectDir;
        const target = midiProject ?? runProject ?? currentState?.run?.dir;
        const targetKind = midiProject ? "midi-project" : runProject ? "project" : "run-folder";
        if (!target || !isInside(workspaceDir, target)) throw new Error("Project path is outside the workspace.");
        const canonicalRoot = await canonicalPath(workspaceDir);
        const canonicalTarget = await canonicalPath(target);
        if (!isInside(canonicalRoot, canonicalTarget)) throw new Error("Project path is outside the workspace.");
        try {
          await openTarget(canonicalTarget);
        } catch (error) {
          response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
          response.end(error instanceof Error ? error.message : "Could not open the project folder.");
          return;
        }
        response.writeHead(200, { "Content-Type": MIME[".json"] });
        response.end(JSON.stringify({ requested: true, kind: targetKind, target: canonicalTarget }));
        return;
      }
      if (request.method !== "GET") {
        response.writeHead(405);
        response.end();
        return;
      }
      const relative = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
      const filePath = path.resolve(uiRoot, relative);
      if (!isInside(uiRoot, filePath)) throw new Error("Not found.");
      const canonicalUiRoot = await canonicalPath(uiRoot);
      const canonicalFile = await canonicalPath(filePath);
      if (!isInside(canonicalUiRoot, canonicalFile)) throw new Error("Not found.");
      const info = await stat(canonicalFile);
      if (!info.isFile()) throw new Error("Not found.");
      const contentType = contentTypeFor(canonicalFile);
      await sendFile(response, canonicalFile, contentType, request.headers.range);
    } catch (error) {
      if (!response.headersSent) response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      response.end(error instanceof Error ? error.message : "Not found.");
    }
  });

  function emitState() {
    const payload = `event: state\ndata: ${currentSerialized}\n\n`;
    for (const client of clients) client.write(payload);
  }

  async function refreshOnce() {
    try {
      const next = await buildState(workspaceDir, options.runDir);
      const dataSerialized = JSON.stringify(next);
      if (dataSerialized !== currentDataSerialized) {
        const runPath = next.run?.dir ?? workspaceDir;
        const [canonicalRoot, canonicalRun] = await Promise.all([
          realpath(workspaceDir).catch(() => workspaceDir),
          realpath(runPath).catch(() => runPath),
        ]);
        if (!isInside(canonicalRoot, canonicalRun)) throw new Error("Run path is outside the workspace.");
        revision += 1;
        currentState = { ...next, revision };
        currentDataSerialized = dataSerialized;
        currentSerialized = JSON.stringify(currentState);
        emitState();
        options.onState?.(next);
      }
      return currentState;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const next = {
        schema_version: 1,
        updated_at: currentState?.error === message ? currentState.updated_at : new Date().toISOString(),
        workspace_dir: workspaceDir,
        error: message,
        run: null,
        midi: null,
        audio: { original: null, reconstruction: null },
      };
      const dataSerialized = JSON.stringify(next);
      if (dataSerialized !== currentDataSerialized) {
        revision += 1;
        currentState = { ...next, revision };
        currentDataSerialized = dataSerialized;
        currentSerialized = JSON.stringify(currentState);
        emitState();
        options.onState?.(next);
      }
      return currentState;
    }
  }

  async function refresh() {
    if (closed) return currentState;
    while (activeRefresh) await activeRefresh;
    if (closed) return currentState;
    const task = refreshOnce();
    activeRefresh = task;
    try {
      return await task;
    } finally {
      if (activeRefresh === task) activeRefresh = null;
    }
  }

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  const url = `http://127.0.0.1:${address.port}`;
  await refresh();
  const timer = setInterval(() => { void refresh().catch(() => {}); }, 500);
  timer.unref();

  return {
    url,
    get state() { return currentState; },
    refresh,
    async close() {
      if (closed) return;
      closed = true;
      clearInterval(timer);
      for (const client of clients) client.end();
      clients.clear();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}
