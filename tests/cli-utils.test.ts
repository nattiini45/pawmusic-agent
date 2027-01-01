import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  audioExtensionEnv,
  audioMimeType,
  buildStepArgs,
  readAudioForExtension,
  sanitizedChildEnv,
} from "../src/bridges/stepcode-cli-utils.ts";

test("sanitizedChildEnv strips credentials and preserves runtime variables", () => {
  const env = sanitizedChildEnv({
    PATH: "/runtime/bin",
    STEP_API_KEY: "step-secret",
    STEPCODE_TOKEN: "stepcode-secret",
    GITHUB_TOKEN: "github-secret",
    AWS_ACCESS_KEY_ID: "aws-secret",
    PAWMUSIC_AUDIO_FILE: "C:/audio/draft.wav",
  });
  assert.equal(env.PATH, "/runtime/bin");
  assert.equal(env.PAWMUSIC_AUDIO_FILE, "C:/audio/draft.wav");
  assert.equal(env.STEP_API_KEY, undefined);
  assert.equal(env.STEPCODE_TOKEN, undefined);
  assert.equal(env.GITHUB_TOKEN, undefined);
  assert.equal(env.AWS_ACCESS_KEY_ID, undefined);
});

test("buildStepArgs uses the non-interactive subscription route", () => {
  const args = buildStepArgs({
    model: "step-5",
    systemPrompt: "Return JSON.",
    promptFile: "C:/prompts/plan.txt",
  });
  assert.deepEqual(args.slice(0, 6), ["--provider", "step", "--model", "step-5", "--thinking", "off"]);
  assert.ok(args.includes("--no-session"));
  assert.ok(args.includes("--no-tools"));
  assert.ok(args.includes("--mode"));
  assert.ok(args.includes("--print"));
  assert.equal(args.at(-1), "@C:/prompts/plan.txt");
  assert.ok(!args.includes("-e"));
});

test("buildStepArgs adds the audio extension only for audio requests", () => {
  const args = buildStepArgs({
    model: "stepaudio-3-chat",
    systemPrompt: "Judge.",
    promptFile: "C:/prompts/judge.txt",
    audioPath: "C:/audio/draft.wav",
  });
  const extensionIndex = args.indexOf("-e");
  assert.ok(extensionIndex >= 0);
  assert.match(args[extensionIndex + 1]!, /stepcode-audio-extension\.(?:ts|js)$/u);
});

test("buildStepArgs supports multiple audio inputs", () => {
  const args = buildStepArgs({
    model: "stepaudio-3-chat",
    systemPrompt: "Compare.",
    promptFile: "C:/prompts/compare.txt",
    audioPaths: ["C:/audio/original.wav", "C:/audio/reconstruction.wav"],
  });
  assert.ok(args.includes("-e"));
  assert.equal(args.at(-1), "@C:/prompts/compare.txt");
});

test("audio helpers map MIME types, environment, and base64 data", async (t) => {
  assert.equal(audioMimeType("draft.WAV"), "audio/wav");
  assert.equal(audioMimeType("draft.mp3"), "audio/mpeg");
  assert.equal(audioMimeType("draft.unknown"), "audio/wav");
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-agent-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const audioPath = path.join(root, "draft.wav");
  await writeFile(audioPath, Buffer.from([1, 2, 3]));
  assert.equal(audioExtensionEnv(audioPath).PAWMUSIC_AUDIO_MIME, "audio/wav");
  const reconstructionPath = path.join(root, "reconstruction.mp3");
  await writeFile(reconstructionPath, Buffer.from([4, 5, 6]));
  const multi = audioExtensionEnv([audioPath, reconstructionPath]);
  assert.deepEqual(JSON.parse(multi.PAWMUSIC_AUDIO_FILES!), [
    { audioPath, mimeType: "audio/wav" },
    { audioPath: reconstructionPath, mimeType: "audio/mpeg" },
  ]);
  assert.deepEqual(await readAudioForExtension(audioPath), {
    data: "AQID",
    mimeType: "audio/wav",
  });
});
