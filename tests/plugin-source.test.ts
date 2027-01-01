import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const pluginRoot = fileURLToPath(new URL("../plugins/pawmusic-agent/", import.meta.url));

test("plugin manifest declares only real declarative resources", async () => {
  const manifest = JSON.parse(await readFile(path.join(pluginRoot, "step.plugin.json"), "utf8"));
  assert.equal(manifest.id, "pawmusic-agent");
  assert.equal(manifest.name, "Pawmusic Agent");
  assert.equal(manifest.version, "0.3.0");
  assert.deepEqual(manifest.skills, ["skills"]);
  assert.deepEqual(manifest.mcpServers, {
    pawmusic: { command: "node", args: ["server/mcp-server.mjs"] },
  });
  assert.equal(manifest.entry, undefined);
  assert.equal((await stat(path.join(pluginRoot, "skills"))).isDirectory(), true);
});

test("release versions stay aligned", async () => {
  const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  const lockfile = JSON.parse(await readFile(new URL("../package-lock.json", import.meta.url), "utf8"));
  const manifest = JSON.parse(await readFile(path.join(pluginRoot, "step.plugin.json"), "utf8"));
  assert.equal(packageJson.version, "0.3.0");
  assert.equal(lockfile.version, packageJson.version);
  assert.equal(lockfile.packages[""].version, packageJson.version);
  assert.equal(manifest.version, packageJson.version);
});

test("plugin skill has valid frontmatter and safe operating rules", async () => {
  const skill = (await readFile(
    path.join(pluginRoot, "skills/pawmusic-agent/SKILL.md"),
    "utf8",
  )).replace(/\r\n/gu, "\n");
  const frontmatter = skill.match(/^---\n([\s\S]*?)\n---\n/u)?.[1];
  assert.ok(frontmatter);
  assert.match(frontmatter, /^name: pawmusic-agent$/mu);
  assert.match(frontmatter, /^description: .+$/mu);
  assert.match(skill, /Use the CLI's `step-plan` bridge for audio calls/u);
  assert.match(skill, /Never ask for, print, or store `STEP_API_KEY`/u);
  assert.match(skill, /pawmusic-agent run --idea/u);
  assert.match(skill, /pawmusic-agent demo/u);
  assert.match(skill, /pawmusic-agent recreate --run-dir/u);
  assert.match(skill, /pawmusic_live_watch/u);
  assert.match(skill, /pawmusic_live_refresh/u);
});

test("window positioning verifies the native SetWindowPos result", async () => {
  const positioner = await readFile(path.join(pluginRoot, "server", "position-window.ps1"), "utf8");
  assert.match(positioner, /if \(-not \[PawmusicWindowNative\]::SetWindowPos/u);
  assert.match(positioner, /exit 4/u);
});
