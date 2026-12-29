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
}): string[] {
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
  if (input.audioPath) args.push("-e", resolveExtensionPath());
  args.push(`@${input.promptFile}`);
  return args;
}

export function audioMimeType(audioPath: string): string {
  return audioMimeTypes[path.extname(audioPath).toLowerCase()] ?? "audio/wav";
}

export function audioExtensionEnv(audioPath: string): NodeJS.ProcessEnv {
  return {
    PAWMUSIC_AUDIO_FILE: path.resolve(audioPath),
    PAWMUSIC_AUDIO_MIME: audioMimeType(audioPath),
  };
}

export async function readAudioForExtension(audioPath: string): Promise<{ data: string; mimeType: string }> {
  const data = await readFile(audioPath);
  return { data: data.toString("base64"), mimeType: audioMimeType(audioPath) };
}
