import { spawn } from "node:child_process";
import { stat } from "node:fs/promises";
import path from "node:path";
import { redactSecrets } from "../core/redaction.ts";

export interface PawmusicRenderOptions {
  projectDir: string;
  engineDir: string;
  tag?: string;
  pythonBin?: string;
  timeoutMs?: number;
}

export interface PawmusicRenderResult {
  audioPath: string;
  receiptPath: string;
  stdout: string;
  stderr: string;
}

export interface PawmusicPreflightResult {
  pawCli: string;
  pythonBin: string;
}

export class PawmusicRenderError extends Error {
  readonly exitCode: number | null;
  readonly stderr: string;

  constructor(message: string, exitCode: number | null, stderr: string) {
    super(message);
    this.name = "PawmusicRenderError";
    this.exitCode = exitCode;
    this.stderr = stderr.trim();
  }
}

export async function resolvePawmusicPython(engineDir: string, pythonBin?: string): Promise<string> {
  if (pythonBin) return pythonBin;
  const configured = process.env.PAWMUSIC_PYTHON;
  if (configured) return configured;
  const candidates = process.platform === "win32"
    ? [
        path.join(engineDir, ".venv", "Scripts", "python.exe"),
        path.join(engineDir, "venv", "Scripts", "python.exe"),
      ]
    : [
        path.join(engineDir, ".venv", "bin", "python"),
        path.join(engineDir, "venv", "bin", "python"),
      ];
  for (const candidate of candidates) {
    try {
      if ((await stat(candidate)).isFile()) return candidate;
    } catch {
      // Try the next conventional virtualenv location.
      continue;
    }
  }
  return "python";
}

export function pawmusicRendererEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const childEnv = { ...env };
  delete childEnv.STEP_API_KEY;
  return childEnv;
}

export async function preflightPawmusicRenderer(options: {
  engineDir: string;
  pythonBin?: string;
  timeoutMs?: number;
}): Promise<PawmusicPreflightResult> {
  const engineDir = path.resolve(options.engineDir);
  const pawCli = path.join(engineDir, "Tools", "paw.py");
  try {
    if (!(await stat(pawCli)).isFile()) throw new Error("not a file");
  } catch (error) {
    throw new PawmusicRenderError(`Pawmusic engine CLI not found: ${pawCli}`, null, redactSecrets(String(error)));
  }
  const pythonBin = await resolvePawmusicPython(engineDir, options.pythonBin);
  const timeoutMs = options.timeoutMs ?? 10_000;
  const result = await new Promise<{ code: number | null; stderr: string; timedOut: boolean }>((resolve, reject) => {
    const child = spawn(pythonBin, ["--version"], {
      cwd: engineDir,
      env: pawmusicRendererEnv(),
      windowsHide: true,
      shell: false,
      stdio: ["ignore", "ignore", "pipe"],
    });
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
    }, timeoutMs);
    child.stderr?.setEncoding("utf8");
    child.stderr?.on("data", (chunk: string) => { stderr += chunk; });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(new PawmusicRenderError(
        `Failed to start Pawmusic renderer: ${error.message}`,
        null,
        redactSecrets(error.message, process.env.STEP_API_KEY),
      ));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stderr, timedOut });
    });
  });
  if (result.timedOut) {
    throw new PawmusicRenderError(
      `Pawmusic renderer preflight timed out after ${timeoutMs} ms.`,
      result.code,
      redactSecrets(result.stderr, process.env.STEP_API_KEY),
    );
  }
  if (result.code !== 0) {
    throw new PawmusicRenderError(
      `Pawmusic renderer preflight failed with exit code ${result.code ?? "unknown"}.`,
      result.code,
      redactSecrets(result.stderr, process.env.STEP_API_KEY),
    );
  }
  return { pawCli, pythonBin };
}

export function buildPawmusicRenderArgs(input: {
  pawCli: string;
  projectDir: string;
  tag?: string;
}): string[] {
  const tag = input.tag ?? "midi";
  return ["-B", input.pawCli, "daw", "render", input.projectDir, "--tag", tag, "--no-cache", "--no-flac", "--no-loudness"];
}

export async function renderPawmusicProject(options: PawmusicRenderOptions): Promise<PawmusicRenderResult> {
  const engineDir = path.resolve(options.engineDir);
  const projectDir = path.resolve(options.projectDir);
  const tag = options.tag ?? "midi";
  const timeoutMs = options.timeoutMs ?? 600_000;
  const { pawCli, pythonBin } = await preflightPawmusicRenderer({
    engineDir,
    ...(options.pythonBin ? { pythonBin: options.pythonBin } : {}),
  });

  const args = buildPawmusicRenderArgs({ pawCli, projectDir, tag });
  const result = await new Promise<{ code: number | null; stdout: string; stderr: string; timedOut: boolean }>(
    (resolve, reject) => {
      const child = spawn(pythonBin, args, {
        cwd: engineDir,
        env: pawmusicRendererEnv(),
        windowsHide: true,
        shell: false,
        stdio: ["ignore", "pipe", "pipe"],
      });
      let stdout = "";
      let stderr = "";
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        child.kill("SIGTERM");
      }, timeoutMs);
      child.stdout?.setEncoding("utf8");
      child.stderr?.setEncoding("utf8");
      child.stdout?.on("data", (chunk: string) => {
        stdout += chunk;
      });
      child.stderr?.on("data", (chunk: string) => {
        stderr += chunk;
      });
      child.on("error", (error) => {
        clearTimeout(timer);
        reject(new PawmusicRenderError(
          `Failed to start Pawmusic renderer: ${error.message}`,
          null,
          redactSecrets(error.message, process.env.STEP_API_KEY),
        ));
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        resolve({ code, stdout, stderr, timedOut });
      });
    },
  );
  if (result.timedOut) {
    throw new PawmusicRenderError(
      `Pawmusic render timed out after ${timeoutMs} ms.`,
      result.code,
      redactSecrets(result.stderr, process.env.STEP_API_KEY),
    );
  }
  if (result.code !== 0) {
    const safeOutput = redactSecrets(result.stderr || result.stdout, process.env.STEP_API_KEY);
    throw new PawmusicRenderError(
      `Pawmusic render failed with exit code ${result.code ?? "unknown"}.`,
      result.code,
      safeOutput,
    );
  }
  const audioPath = path.join(projectDir, "renders", tag, "master.wav");
  const receiptPath = path.join(projectDir, "renders", tag, "render_receipt.json");
  try {
    if (!(await stat(audioPath)).isFile()) throw new Error("not a file");
    await stat(receiptPath);
  } catch (error) {
    throw new PawmusicRenderError(
      "Pawmusic render did not produce master.wav and render_receipt.json.",
      result.code,
      redactSecrets(String(error), process.env.STEP_API_KEY),
    );
  }
  return { audioPath, receiptPath, stdout: result.stdout, stderr: result.stderr };
}
