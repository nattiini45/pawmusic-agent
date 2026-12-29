import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  buildPawmusicRenderArgs,
  PawmusicRenderError,
  pawmusicRendererEnv,
  preflightPawmusicRenderer,
  resolvePawmusicPython,
  renderPawmusicProject,
} from "../src/pawmusic/renderer.ts";

test("Pawmusic render args use the external engine and deterministic WAV output", () => {
  assert.deepEqual(
    buildPawmusicRenderArgs({ pawCli: "C:/engine/Tools/paw.py", projectDir: "C:/song", tag: "midi" }),
    [
      "-B",
      "C:/engine/Tools/paw.py",
      "daw",
      "render",
      "C:/song",
      "--tag",
      "midi",
      "--no-cache",
      "--no-flac",
      "--no-loudness",
    ],
  );
});

test("Pawmusic renderer resolves the engine-local virtualenv before the system Python", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-render-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const engineDir = path.join(root, "engine");
  const pythonPath = process.platform === "win32"
    ? path.join(engineDir, ".venv", "Scripts", "python.exe")
    : path.join(engineDir, ".venv", "bin", "python");
  await mkdir(path.dirname(pythonPath), { recursive: true });
  await writeFile(pythonPath, "");
  const previous = process.env.PAWMUSIC_PYTHON;
  delete process.env.PAWMUSIC_PYTHON;
  t.after(() => {
    if (previous === undefined) delete process.env.PAWMUSIC_PYTHON;
    else process.env.PAWMUSIC_PYTHON = previous;
  });
  assert.equal(await resolvePawmusicPython(engineDir), pythonPath);
  assert.equal(await resolvePawmusicPython(engineDir, "custom-python"), "custom-python");
});

test("Pawmusic renderer removes Step Plan credentials from the child environment", () => {
  assert.deepEqual(pawmusicRendererEnv({ STEP_API_KEY: "secret", PATH: "bin", KEEP: "yes" }), {
    PATH: "bin",
    KEEP: "yes",
  });
});

test("Pawmusic renderer preflights the engine and Python before model calls", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-render-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await assert.rejects(
    preflightPawmusicRenderer({ engineDir: root, pythonBin: process.execPath }),
    /CLI not found/u,
  );
  const engineDir = path.join(root, "engine");
  await mkdir(path.join(engineDir, "Tools"), { recursive: true });
  await writeFile(path.join(engineDir, "Tools", "paw.py"), "# fake");
  const result = await preflightPawmusicRenderer({ engineDir, pythonBin: process.execPath });
  assert.equal(result.pawCli, path.join(engineDir, "Tools", "paw.py"));
  assert.equal(result.pythonBin, process.execPath);
  await assert.rejects(
    preflightPawmusicRenderer({ engineDir, pythonBin: "definitely-not-a-real-python-binary" }),
    /Failed to start/u,
  );
});

test("Pawmusic renderer reports missing engines and executables", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-render-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await assert.rejects(
    renderPawmusicProject({ projectDir: root, engineDir: root }),
    (error: unknown) => error instanceof PawmusicRenderError && /not found/u.test(error.message),
  );
  const engineDir = path.join(root, "engine");
  await mkdir(path.join(engineDir, "Tools"), { recursive: true });
  await writeFile(path.join(engineDir, "Tools", "paw.py"), "# fake");
  await assert.rejects(
    renderPawmusicProject({
      projectDir: root,
      engineDir,
      pythonBin: "definitely-not-a-real-python-binary",
      timeoutMs: 1000,
    }),
    (error: unknown) => error instanceof PawmusicRenderError && /Failed to start/u.test(error.message),
  );
});
