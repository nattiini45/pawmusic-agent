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
  assert.equal(manifest.version, "0.1.0");
  assert.deepEqual(manifest.skills, ["skills"]);
  assert.equal(manifest.entry, undefined);
  assert.equal(manifest.mcpServers, undefined);
  assert.equal((await stat(path.join(pluginRoot, "skills"))).isDirectory(), true);
});

test("plugin skill has valid frontmatter and safe operating rules", async () => {
  const skill = await readFile(
    path.join(pluginRoot, "skills/pawmusic-agent/SKILL.md"),
    "utf8",
  );
  const frontmatter = skill.match(/^---\n([\s\S]*?)\n---\n/u)?.[1];
  assert.ok(frontmatter);
  assert.match(frontmatter, /^name: pawmusic-agent$/mu);
  assert.match(frontmatter, /^description: .+$/mu);
  assert.match(skill, /Never call the StepFun HTTP API directly/u);
  assert.match(skill, /Never ask for, read, print, or store an API key/u);
  assert.match(skill, /pawmusic-agent run --idea/u);
  assert.match(skill, /pawmusic-agent demo/u);
});
