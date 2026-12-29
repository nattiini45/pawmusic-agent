import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { StepPlanAudioError, ValidationError } from "../core/errors.ts";
import type { GenerateMusicRequest, SynthesizeSpeechRequest, TranscribeRequest } from "../core/bridge.ts";
import type { MusicDraft, SongBrief, SpeechResult, TranscriptionResult } from "../core/types.ts";

export const STEP_PLAN_AUDIO_BASE_URL = "https://api.stepfun.ai/step_plan/v1";

export interface StepPlanAudioClientOptions {
  env?: NodeJS.ProcessEnv;
  fetch?: typeof fetch;
  sleep?: (milliseconds: number) => Promise<void>;
  now?: () => number;
  timeoutMs?: number;
  pollIntervalMs?: number;
}

interface ProviderError {
  type: string;
  message: string;
}

const audioFormats: Record<string, string> = {
  ".ogg": "ogg",
  ".mp3": "mp3",
  ".wav": "wav",
  ".m4a": "m4a",
};

export function redactStepPlanSecret(text: string, secret?: string): string {
  let redacted = secret ? text.split(secret).join("[redacted]") : text;
  redacted = redacted.replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]");
  return redacted.replace(/\bsk-[A-Za-z0-9_-]{16,}\b/g, "[redacted-api-key]");
}

function providerError(body: string): ProviderError {
  try {
    const parsed = JSON.parse(body) as { error?: { type?: unknown; message?: unknown } };
    return {
      type: typeof parsed.error?.type === "string" ? parsed.error.type : "provider_error",
      message: typeof parsed.error?.message === "string" ? parsed.error.message : body,
    };
  } catch {
    return { type: "provider_error", message: body };
  }
}

async function parseJsonResponse(response: Response, context: string): Promise<Record<string, unknown>> {
  try {
    const parsed = (await response.json()) as unknown;
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Fall through to a typed provider-response error.
  }
  throw new StepPlanAudioError(`${context} returned invalid JSON.`, "invalid_provider_response");
}

function planAudioUrl(pathname: string): string {
  const url = new URL(`${STEP_PLAN_AUDIO_BASE_URL}/${pathname.replace(/^\/+/u, "")}`);
  if (url.origin !== "https://api.stepfun.ai" || !url.pathname.startsWith("/step_plan/v1/")) {
    throw new StepPlanAudioError("Refusing a non-Step-Plan audio URL.", "invalid_plan_url");
  }
  return url.toString();
}

export function buildMusicCaption(brief: SongBrief): string {
  const structure = brief.structure.map((section) => `${section.name}: ${section.direction}`).join("; ");
  return [
    brief.title,
    brief.genre,
    brief.mood,
    `${brief.bpm} BPM`,
    brief.key,
    `instruments: ${brief.instrumentation.join(", ")}`,
    `structure: ${structure}`,
    `target duration: ${brief.durationSeconds} seconds`,
    "concise instrumental sketch",
  ].join("; ");
}

export class StepPlanAudioClient {
  private readonly env: NodeJS.ProcessEnv;
  private readonly fetchImpl: typeof fetch;
  private readonly sleepImpl: (milliseconds: number) => Promise<void>;
  private readonly nowImpl: () => number;
  private readonly timeoutMs: number;
  private readonly pollIntervalMs: number;

  constructor(options: StepPlanAudioClientOptions = {}) {
    this.env = options.env ?? process.env;
    this.fetchImpl = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
    this.sleepImpl = options.sleep ?? ((milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)));
    this.nowImpl = options.now ?? Date.now;
    this.timeoutMs = options.timeoutMs ?? 300_000;
    this.pollIntervalMs = options.pollIntervalMs ?? 5_000;
  }

  private resolveApiKey(): string {
    const key = this.env.STEP_API_KEY?.trim();
    if (!key) {
      throw new StepPlanAudioError(
        "STEP_API_KEY is required for Step Plan audio calls. Set it to a personal StepFun API key; it is used only in memory.",
        "missing_api_key",
      );
    }
    return key;
  }

  assertConfigured(): void {
    this.resolveApiKey();
  }

  private async post(
    pathname: string,
    body: unknown,
    accept: string,
    timeoutMs: number,
  ): Promise<Response> {
    const key = this.resolveApiKey();
    const url = planAudioUrl(pathname);
    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method: "POST",
        headers: {
          authorization: `Bearer ${key}`,
          "content-type": "application/json; charset=utf-8",
          accept,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(Math.max(1, timeoutMs)),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new StepPlanAudioError(
        `Step Plan audio request failed: ${redactStepPlanSecret(message, key)}`,
        "network_error",
        null,
      );
    }
    if (!response.ok) {
      const raw = await response.text().catch(() => "");
      const failure = providerError(raw);
      const type = redactStepPlanSecret(failure.type, key);
      throw new StepPlanAudioError(
        `Step Plan audio request failed with HTTP ${response.status} (${type}): ${redactStepPlanSecret(failure.message, key)}`,
        type,
        response.status,
      );
    }
    return response;
  }

  async generateMusic(request: GenerateMusicRequest): Promise<MusicDraft> {
    const startedAt = this.nowImpl();
    const key = this.resolveApiKey();
    const submitResponse = await this.post(
      "/audio/music/submit",
      {
        task: "text_to_music",
        model_id: "stepaudio-3-music",
        caption: buildMusicCaption(request.brief),
        instrumental: true,
        response_format: "wav",
        sample_rate: 48000,
      },
      "application/json",
      this.timeoutMs,
    );
    const submitBody = await parseJsonResponse(submitResponse, "Music submission");
    const taskId = submitBody.task_id;
    if (typeof taskId !== "string" || !taskId.trim()) {
      throw new StepPlanAudioError("Music submission returned no task_id.", "invalid_music_response");
    }

    const deadline = startedAt + this.timeoutMs;
    while (true) {
      const remaining = deadline - this.nowImpl();
      if (remaining <= 0) {
        throw new StepPlanAudioError("Music generation timed out.", "music_timeout");
      }
      await this.sleepImpl(Math.min(this.pollIntervalMs, remaining));
      const queryTimeout = deadline - this.nowImpl();
      if (queryTimeout <= 0) {
        throw new StepPlanAudioError("Music generation timed out.", "music_timeout");
      }
      const queryResponse = await this.post(
        "/audio/music/query",
        { task_id: taskId },
        "application/json",
        Math.min(this.timeoutMs, queryTimeout),
      );
      const result = await parseJsonResponse(queryResponse, "Music query");
      const status = result.status;
      if (status === "SUCCESS") {
        if (typeof result.audio !== "string" || !result.audio) {
          throw new StepPlanAudioError("Music success response contained no audio.", "invalid_music_response");
        }
        await mkdir(path.dirname(request.outputPath), { recursive: true });
        await writeFile(request.outputPath, Buffer.from(result.audio, "base64"));
        return {
          audioPath: request.outputPath,
          stems: [],
          midi: [],
          source: "live",
          model: "stepaudio-3-music",
          round: request.round,
        };
      }
      if (status === "FAILED") {
        const failure =
          typeof result.error === "object" && result.error !== null
            ? (result.error as Record<string, unknown>)
            : {};
        const stage = typeof failure.stage === "string" ? failure.stage : "music_failed";
        const message = typeof failure.message === "string" ? failure.message : "Music generation failed.";
        throw new StepPlanAudioError(
          `Music generation failed (${stage}): ${redactStepPlanSecret(message, key)}`,
          stage,
        );
      }
      if (status !== "PENDING" && status !== "RUNNING") {
        throw new StepPlanAudioError(`Music query returned unknown status: ${String(status)}.`, "invalid_music_response");
      }
    }
  }

  async synthesizeSpeech(request: SynthesizeSpeechRequest): Promise<SpeechResult> {
    const text = request.text.trim();
    if (!text) throw new ValidationError("Speech synthesis input is empty.");
    if (text.length > 1_000) throw new ValidationError("Speech synthesis input exceeds 1,000 characters.");
    const response = await this.post(
      "/audio/speech",
      {
        model: "stepaudio-3-tts",
        input: text,
        voice: "zixinnansheng",
        response_format: "wav",
        sample_rate: 24000,
      },
      "audio/wav",
      this.timeoutMs,
    );
    const audio = Buffer.from(await response.arrayBuffer());
    if (audio.length === 0) throw new StepPlanAudioError("TTS returned empty audio.", "empty_tts_response");
    await mkdir(path.dirname(request.outputPath), { recursive: true });
    await writeFile(request.outputPath, audio);
    return { audioPath: request.outputPath };
  }

  async transcribe(request: TranscribeRequest): Promise<TranscriptionResult> {
    const startedAt = this.nowImpl();
    const format = audioFormats[path.extname(request.audioPath).toLowerCase()];
    if (!format) {
      throw new ValidationError(
        `Unsupported ASR audio format: ${request.audioPath}. Use ogg, mp3, wav, or m4a; convert PCM/FLAC/Opus first.`,
      );
    }
    const key = this.resolveApiKey();
    const audio = await readFile(request.audioPath);
    const response = await this.post(
      "/audio/asr/sse",
      {
        audio: {
          data: audio.toString("base64"),
          input: {
            transcription: { model: "stepaudio-3-asr-max", language: "en" },
            format: { type: format },
          },
        },
      },
      "text/event-stream",
      this.timeoutMs,
    );
    const parsed = parseAsrSse(await response.text(), key);
    return {
      text: parsed.text,
      transcript: {
        model: "stepaudio-3-asr-max",
        latencyMs: this.nowImpl() - startedAt,
        prompt: `Transcribe ${path.basename(request.audioPath)}`,
        response: parsed.text,
        rawEvents: parsed.events,
      },
    };
  }
}

export function parseAsrSse(
  body: string,
  secret?: string,
): { events: Array<Record<string, unknown>>; text: string } {
  const events: Array<Record<string, unknown>> = [];
  for (const block of body.split(/\r?\n\r?\n/u)) {
    const data = block
      .split(/\r?\n/u)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!data || data === "[DONE]") continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(data);
    } catch {
      continue;
    }
    if (typeof parsed !== "object" || parsed === null) continue;
    const event = parsed as Record<string, unknown>;
    events.push(event);
    if (event.type === "error") {
      const message = typeof event.message === "string" ? event.message : "ASR stream failed.";
      throw new StepPlanAudioError(`ASR failed: ${redactStepPlanSecret(message, secret)}`, "asr_error");
    }
  }
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event?.type === "transcript.text.done" && typeof event.text === "string") {
      return { events, text: event.text };
    }
  }
  const delta = events
    .filter((event) => event.type === "transcript.text.delta" && typeof event.delta === "string")
    .map((event) => event.delta as string)
    .join("");
  if (delta) return { events, text: delta };
  throw new StepPlanAudioError("ASR stream completed without a transcript.", "empty_transcript");
}
