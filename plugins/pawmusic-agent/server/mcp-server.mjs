import { createInterface } from "node:readline";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPawmusicLiveServer } from "./live-server.mjs";
import { openPawmusicCompanion } from "./window.mjs";

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(await readFile(path.join(pluginRoot, "step.plugin.json"), "utf8"));
const serverInfo = { name: "pawmusic-live", version: manifest.version };
let live = null;
let workspaceDir = null;
let runDir = null;

const tools = [
  {
    name: "pawmusic_live_watch",
    description: "Watch a Pawmusic workspace or run and open the live companion window beside Step Code.",
    inputSchema: {
      type: "object",
      properties: {
        workspaceDir: { type: "string", description: "Workspace containing runs/ or .pawstack/audio-pilot/." },
        runDir: { type: "string", description: "Optional specific run directory or result.json." },
        open: { type: "boolean", description: "Open the companion window. Defaults to true." },
      },
      required: ["workspaceDir"],
    },
  },
  {
    name: "pawmusic_live_status",
    description: "Return the current live Pawmusic UI state.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "pawmusic_live_open",
    description: "Open or focus the live Pawmusic companion window.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "pawmusic_live_refresh",
    description: "Refresh the live Pawmusic UI state from disk.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "pawmusic_live_close",
    description: "Stop the local Pawmusic live server. The browser window can be closed normally.",
    inputSchema: { type: "object", properties: {} },
  },
];

function textResult(value) {
  return {
    content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
    structuredContent: value,
  };
}

async function ensureWorkspace(value) {
  const resolved = path.resolve(value);
  const info = await stat(resolved).catch(() => null);
  if (!info?.isDirectory()) throw new Error(`Workspace directory does not exist: ${resolved}`);
  return resolved;
}

async function watch(input) {
  const nextWorkspace = await ensureWorkspace(input.workspaceDir);
  const nextRun = input.runDir ? path.resolve(nextWorkspace, input.runDir) : undefined;
  if (!live || workspaceDir !== nextWorkspace || runDir !== nextRun) {
    const nextLive = await createPawmusicLiveServer({
      pluginRoot,
      workspaceDir: nextWorkspace,
      ...(nextRun ? { runDir: nextRun } : {}),
    });
    if (nextRun && nextLive.state?.error) {
      await nextLive.close();
      throw new Error(nextLive.state.error);
    }
    await live?.close();
    live = nextLive;
    workspaceDir = nextWorkspace;
    runDir = nextRun;
  } else {
    await live.refresh();
  }
  if (nextRun && live.state?.error) throw new Error(live.state.error);
  const launch = input.open === false ? { launched: false, verified: false } : await openPawmusicCompanion(live.url);
  return { active: true, url: live.url, launch, state: live.state };
}

async function callTool(name, args) {
  if (name === "pawmusic_live_watch") return watch(args ?? {});
  if (name === "pawmusic_live_status") return { active: Boolean(live), url: live?.url ?? null, state: live?.state ?? null };
  if (name === "pawmusic_live_open") {
    if (!live) throw new Error("Pawmusic live is not active. Call pawmusic_live_watch first.");
    return { active: true, url: live.url, launch: await openPawmusicCompanion(live.url) };
  }
  if (name === "pawmusic_live_refresh") {
    if (!live) throw new Error("Pawmusic live is not active. Call pawmusic_live_watch first.");
    return { active: true, url: live.url, state: await live.refresh() };
  }
  if (name === "pawmusic_live_close") {
    await live?.close();
    live = null;
    workspaceDir = null;
    runDir = null;
    return { active: false };
  }
  throw new Error(`Unknown tool: ${name}`);
}

async function handle(message) {
  if (message.method === "notifications/initialized") return null;
  if (message.method === "initialize") {
    return {
      protocolVersion: message.params?.protocolVersion ?? "2024-11-05",
      capabilities: { tools: {} },
      serverInfo,
    };
  }
  if (message.method === "ping") return {};
  if (message.method === "tools/list") return { tools };
  if (message.method === "tools/call") {
    const value = await callTool(message.params?.name, message.params?.arguments ?? {});
    return textResult(value);
  }
  throw new Error(`Unsupported method: ${message.method}`);
}

const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
let messageQueue = Promise.resolve();

async function processLine(line) {
  let message;
  try { message = JSON.parse(line); } catch { return; }
  try {
    const result = await handle(message);
    if (message.id !== undefined) process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: message.id, result })}\n`);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    if (message.id !== undefined) {
      process.stdout.write(`${JSON.stringify({
        jsonrpc: "2.0",
        id: message.id,
        error: { code: -32602, message: detail },
      })}\n`);
    } else {
      process.stderr.write(`${detail}\n`);
    }
  }
}

input.on("line", (line) => {
  if (!line.trim()) return;
  messageQueue = messageQueue.then(() => processLine(line));
});

async function shutdown() {
  await live?.close();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
input.on("close", shutdown);
