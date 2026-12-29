import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const reviewRoot = path.resolve("plugins/pawmusic-agent/.impeccable/review");
const sidecars = (await readdir(reviewRoot)).filter((name) => name.endsWith(".png.json")).sort();
const expectedSidecars = [
  "active-midi.png.json",
  "active-music.png.json",
  "disconnected.png.json",
  "empty.png.json",
  "error.png.json",
  "exporting.png.json",
  "loading.png.json",
  "midi-analysis.png.json",
  "midi-round2.png.json",
  "mobile-bottom.png.json",
  "mobile.png.json",
  "music-round2.png.json",
  "planning.png.json",
  "rendering.png.json",
  "user-560-bottom.png.json",
  "user-560.png.json",
].sort();
const requiredCodeFiles = [
  "plugins/pawmusic-agent/ui/index.html",
  "plugins/pawmusic-agent/ui/styles.css",
  "plugins/pawmusic-agent/ui/app.js",
  "plugins/pawmusic-agent/ui/pipeline.js",
  "plugins/pawmusic-agent/server/state.mjs",
  "plugins/pawmusic-agent/server/live-server.mjs",
  "plugins/pawmusic-agent/server/mcp-server.mjs",
  "plugins/pawmusic-agent/server/window.mjs",
  "plugins/pawmusic-agent/server/process.mjs",
  "plugins/pawmusic-agent/server/position-window.ps1",
];
if (JSON.stringify(sidecars) !== JSON.stringify(expectedSidecars)) {
  throw new Error("Screenshot provenance set does not match the expected 16 captures.");
}

for (const sidecarName of sidecars) {
  const sidecarPath = path.join(reviewRoot, sidecarName);
  const sidecar = JSON.parse(await readFile(sidecarPath, "utf8"));
  for (const file of requiredCodeFiles) {
    if (!sidecar.codeSha256?.[file]) throw new Error(`Missing source hash in ${sidecarName}: ${file}`);
  }
  const pngPath = path.resolve(sidecar.artifact);
  const png = await readFile(pngPath);
  const sha256 = createHash("sha256").update(png).digest("hex");
  if (sha256 !== sidecar.pngSha256) throw new Error(`PNG hash mismatch: ${sidecar.artifact}`);
  if (png.length < 24 || png.subarray(1, 4).toString("ascii") !== "PNG") {
    throw new Error(`Invalid PNG: ${sidecar.artifact}`);
  }
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  if (width !== sidecar.viewport.width || height !== sidecar.viewport.height) {
    throw new Error(`PNG dimensions mismatch: ${sidecar.artifact}`);
  }
  for (const [file, expected] of Object.entries(sidecar.codeSha256 ?? {})) {
    const actual = createHash("sha256").update(await readFile(file)).digest("hex");
    if (actual !== expected) throw new Error(`Source hash mismatch: ${file}`);
  }
}

console.log(`Verified ${sidecars.length} screenshot provenance sidecars.`);
