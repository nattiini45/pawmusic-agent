import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { StepPlanAudioError } from "../src/core/errors.ts";
import type { SongBrief } from "../src/core/types.ts";
import {
  buildMusicCaption,
  parseAsrSse,
  redactStepPlanSecret,
  STEP_PLAN_AUDIO_BASE_URL,
  StepPlanAudioClient,
} from "../src/bridges/step-plan-audio.ts";

const brief: SongBrief = {
  title: "Rain",
  genre: "lo-fi",
  mood: "sad",
  bpm: 80,
  key: "A minor",
  instrumentation: ["electric piano", "soft drums"],
  structure: [{ name: "intro", direction: "sparse" }],
  durationSeconds: 30,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function fakeKey(): string {
  return ["sk", "test-step-plan-key-1234567890"].join("-");
}

test("music caption and secret redaction preserve useful non-secret text", () => {
  const caption = buildMusicCaption(brief);
  assert.match(caption, /lo-fi/u);
  assert.match(caption, /80 BPM/u);
  assert.match(caption, /electric piano/u);
  assert.match(caption, /concise instrumental sketch/u);
  const key = fakeKey();
  const redacted = redactStepPlanSecret(`Authorization: Bearer ${key}; key=${key}`, key);
  assert.doesNotMatch(redacted, /1234567890/u);
  assert.match(redacted, /\[redacted\]/u);
});

test("generateMusic submits an instrumental task and polls until success", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-audio-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const outputPath = path.join(root, "draft.wav");
  const calls: Array<{ url: string; body: unknown; authorization: string | null }> = [];
  let now = 0;
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    const body = JSON.parse(String(init?.body)) as unknown;
    calls.push({
      url,
      body,
      authorization: new Headers(init?.headers).get("authorization"),
    });
    if (url.endsWith("/audio/music/submit")) return jsonResponse({ task_id: "task-1" });
    if (calls.length === 2) return jsonResponse({ status: "RUNNING" });
    return jsonResponse({ status: "SUCCESS", audio: Buffer.from("draft-audio").toString("base64") });
  };
  const client = new StepPlanAudioClient({
    env: { STEP_API_KEY: fakeKey() },
    fetch: fetchImpl,
    now: () => now,
    sleep: async (milliseconds) => {
      now += milliseconds;
    },
    timeoutMs: 30_000,
    pollIntervalMs: 5_000,
  });

  const draft = await client.generateMusic({ brief, round: 1, outputPath, workDir: root });

  assert.equal(draft.source, "live");
  assert.equal(draft.model, "stepaudio-3-music");
  assert.equal(await readFile(outputPath, "utf8"), "draft-audio");
  assert.equal(calls.length, 3);
  assert.ok(calls.every((call) => call.url.startsWith(`${STEP_PLAN_AUDIO_BASE_URL}/`)));
  assert.ok(calls.every((call) => call.authorization === `Bearer ${fakeKey()}`));
  assert.deepEqual(calls[0]?.body, {
    task: "text_to_music",
    model_id: "stepaudio-3-music",
    caption: buildMusicCaption(brief),
    instrumental: true,
    response_format: "wav",
    sample_rate: 48000,
  });
  assert.deepEqual(calls[1]?.body, { task_id: "task-1" });
});

test("generateMusic reports provider failures and timeout without leaking the key", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-audio-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const key = fakeKey();
  const failedFetch: typeof fetch = async (input) => {
    if (String(input).endsWith("/audio/music/submit")) return jsonResponse({ task_id: "task-2" });
    return jsonResponse({
      status: "FAILED",
      error: { stage: "censor", message: `blocked ${key}` },
    });
  };
  const failed = new StepPlanAudioClient({
    env: { STEP_API_KEY: key },
    fetch: failedFetch,
    sleep: async () => {},
    timeoutMs: 30_000,
  });
  await assert.rejects(
    failed.generateMusic({ brief, round: 1, outputPath: path.join(root, "failed.wav"), workDir: root }),
    (error: unknown) => {
      assert.ok(error instanceof StepPlanAudioError);
      assert.equal(error.code, "censor");
      assert.doesNotMatch(error.message, /1234567890/u);
      return true;
    },
  );

  let now = 0;
  const timedOut = new StepPlanAudioClient({
    env: { STEP_API_KEY: key },
    fetch: async (input) =>
      String(input).endsWith("/audio/music/submit")
        ? jsonResponse({ task_id: "task-3" })
        : jsonResponse({ status: "RUNNING" }),
    now: () => now,
    sleep: async (milliseconds) => {
      now += milliseconds;
    },
    timeoutMs: 1,
    pollIntervalMs: 5,
  });
  await assert.rejects(
    timedOut.generateMusic({ brief, round: 1, outputPath: path.join(root, "timeout.wav"), workDir: root }),
    (error: unknown) => {
      assert.ok(error instanceof StepPlanAudioError);
      assert.equal(error.code, "music_timeout");
      return true;
    },
  );
});

test("synthesizeSpeech writes binary WAV data and enforces the input limit", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-audio-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const outputPath = path.join(root, "summary.wav");
  let requestBody: Record<string, unknown> | undefined;
  const client = new StepPlanAudioClient({
    env: { STEP_API_KEY: fakeKey() },
    fetch: async (_input, init) => {
      requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(Buffer.from("wav-bytes"), { status: 200 });
    },
  });
  const speech = await client.synthesizeSpeech({ text: "Round one average 3 out of 10.", outputPath, workDir: root });
  assert.equal(speech.audioPath, outputPath);
  assert.equal(await readFile(outputPath, "utf8"), "wav-bytes");
  assert.deepEqual(requestBody, {
    model: "stepaudio-3-tts",
    input: "Round one average 3 out of 10.",
    voice: "zixinnansheng",
    response_format: "wav",
    sample_rate: 24000,
  });
  await assert.rejects(
    client.synthesizeSpeech({ text: "x".repeat(1_001), outputPath, workDir: root }),
    /exceeds 1,000 characters/u,
  );
});

test("transcribe sends base64 audio and returns the final SSE transcript", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-audio-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const audioPath = path.join(root, "idea.wav");
  await writeFile(audioPath, Buffer.from("audio-input"));
  let requestBody: Record<string, unknown> | undefined;
  const client = new StepPlanAudioClient({
    env: { STEP_API_KEY: fakeKey() },
    fetch: async (_input, init) => {
      requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(
        [
          'data: {"type":"transcript.text.delta","delta":"lo-fi "}',
          "",
          'data: {"type":"transcript.text.done","text":"lo-fi intro"}',
          "",
          "data: [DONE]",
          "",
        ].join("\n"),
        { status: 200, headers: { "content-type": "text/event-stream" } },
      );
    },
  });
  const result = await client.transcribe({ audioPath, workDir: root });
  assert.equal(result.text, "lo-fi intro");
  assert.equal(result.transcript.model, "stepaudio-3-asr-max");
  assert.equal(result.transcript.rawEvents.length, 2);
  assert.doesNotMatch(JSON.stringify(result.transcript), /Authorization|Bearer|sk-test/u);
  const audio = requestBody?.audio as { data?: string; input?: { transcription?: { model?: string } } };
  assert.equal(audio.data, Buffer.from("audio-input").toString("base64"));
  assert.equal(audio.input?.transcription?.model, "stepaudio-3-asr-max");
});

test("transcribe redacts non-sk keys from SSE errors", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-audio-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const audioPath = path.join(root, "idea.wav");
  await writeFile(audioPath, Buffer.from("audio-input"));
  const key = "step-secret-1234567890";
  const client = new StepPlanAudioClient({
    env: { STEP_API_KEY: key },
    fetch: async () =>
      new Response(`data: {"type":"error","message":"bad key ${key}"}\n\n`, {
        status: 200,
        headers: { "content-type": "text/event-stream" },
      }),
  });
  await assert.rejects(client.transcribe({ audioPath, workDir: root }), (error: unknown) => {
    assert.ok(error instanceof StepPlanAudioError);
    assert.equal(error.code, "asr_error");
    assert.doesNotMatch(error.message, /1234567890/u);
    return true;
  });
});

test("transcribe rejects unsupported ASR formats before reading or fetching", async () => {
  let called = false;
  const client = new StepPlanAudioClient({
    env: { STEP_API_KEY: fakeKey() },
    fetch: async () => {
      called = true;
      return jsonResponse({});
    },
  });
  for (const extension of ["flac", "opus", "pcm"]) {
    await assert.rejects(
      client.transcribe({ audioPath: `idea.${extension}`, workDir: "." }),
      /convert PCM\/FLAC\/Opus first/u,
    );
  }
  assert.equal(called, false);
});

test("the default client reads STEP_API_KEY from process.env", async (t) => {
  const previous = process.env.STEP_API_KEY;
  process.env.STEP_API_KEY = fakeKey();
  t.after(() => {
    if (previous === undefined) delete process.env.STEP_API_KEY;
    else process.env.STEP_API_KEY = previous;
  });
  let authorization: string | null = null;
  const client = new StepPlanAudioClient({
    fetch: async (_input, init) => {
      authorization = new Headers(init?.headers).get("authorization");
      return new Response(Buffer.from("speech"), { status: 200 });
    },
  });
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-audio-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await client.synthesizeSpeech({ text: "hello", outputPath: path.join(root, "summary.wav"), workDir: root });
  assert.equal(authorization, `Bearer ${fakeKey()}`);
});

test("missing keys and provider errors fail safely", async () => {
  let called = false;
  const missing = new StepPlanAudioClient({
    env: {},
    fetch: async () => {
      called = true;
      return jsonResponse({});
    },
  });
  await assert.rejects(missing.synthesizeSpeech({ text: "hello", outputPath: "out.wav", workDir: "." }), /STEP_API_KEY/u);
  assert.equal(called, false);

  const key = fakeKey();
  const unauthorized = new StepPlanAudioClient({
    env: { STEP_API_KEY: key },
    fetch: async () => jsonResponse({ error: { type: "not_allowed", message: `bad key ${key}` } }, 401),
  });
  await assert.rejects(
    unauthorized.synthesizeSpeech({ text: "hello", outputPath: "out.wav", workDir: "." }),
    (error: unknown) => {
      assert.ok(error instanceof StepPlanAudioError);
      assert.equal(error.code, "not_allowed");
      assert.equal(error.status, 401);
      assert.doesNotMatch(error.message, /1234567890/u);
      return true;
    },
  );
});

test("ASR SSE parser handles done, delta fallback, and error events", () => {
  assert.equal(parseAsrSse('data: {"type":"transcript.text.done","text":"final"}\n\n').text, "final");
  assert.equal(
    parseAsrSse('data: {"type":"transcript.text.delta","delta":"one "}\n\ndata: {"type":"transcript.text.delta","delta":"two"}\n\n').text,
    "one two",
  );
  assert.throws(
    () => parseAsrSse('data: {"type":"error","message":"bad audio"}\n\n'),
    (error: unknown) => error instanceof StepPlanAudioError && error.code === "asr_error",
  );
});
