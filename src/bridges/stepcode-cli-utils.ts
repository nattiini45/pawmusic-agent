import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const audioMimeTypes: Record<string, string> = {
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".flac": "audio/flac",
  ".opus": "audio/opus",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4",
};

const SENSITIVE_NAME = /(?:API_?KEY|ACCESS_?KEY|PRIVATE_?KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|AUTH)/iu;

export function sanitizedChildEnv(extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  const merged = { ...process.env, ...extra };
  return Object.fromEntries(Object.entries(merged).filter(([name, value]) => (
    value !== undefined && !SENSITIVE_NAME.test(name)
  )));
}

function resolveExtensionPath(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.join(here, "stepcode-audio-extension.js"),
    path.join(here, "stepcode-audio-extension.ts"),
  ];
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) throw new Error("Step Code audio extension was not found.");
  return found;
}

export function buildStepArgs(input: {
  model: string;
  systemPrompt: string;
  promptFile: string;
  audioPath?: string;
  audioPaths?: string[];
}): string[] {
  const audioPaths = input.audioPaths ?? (input.audioPath ? [input.audioPath] : []);
  const args = [
    "--provider",
    "step",
    "--model",
    input.model,
    "--thinking",
    "off",
    "--system-prompt",
    input.systemPrompt,
    "--no-session",
    "--no-tools",
    "--no-skills",
    "--no-extensions",
    "--no-context-files",
    "--no-update-check",
    "--non-interactive-approval",
    "deny",
    "--mode",
    "json",
    "--print",
  ];
  if (audioPaths.length > 0) args.push("-e", resolveExtensionPath());
  args.push(`@${input.promptFile}`);
  return args;
}

export function audioMimeType(audioPath: string): string {
  return audioMimeTypes[path.extname(audioPath).toLowerCase()] ?? "audio/wav";
}

export function audioExtensionEnv(audioPaths: string | string[]): NodeJS.ProcessEnv {
  const paths = Array.isArray(audioPaths) ? audioPaths : [audioPaths];
  const items = paths.map((audioPath) => ({
    audioPath: path.resolve(audioPath),
    mimeType: audioMimeType(audioPath),
  }));
  return {
    PAWMUSIC_AUDIO_FILES: JSON.stringify(items),
    ...(items.length === 1
      ? { PAWMUSIC_AUDIO_FILE: items[0]!.audioPath, PAWMUSIC_AUDIO_MIME: items[0]!.mimeType }
      : {}),
  };
}

export async function readAudioForExtension(audioPath: string): Promise<{ data: string; mimeType: string }> {
  const data = await readFile(audioPath);
  return { data: data.toString("base64"), mimeType: audioMimeType(audioPath) };
}
