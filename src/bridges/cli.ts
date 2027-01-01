import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { StepCodeBridgeError, UnsupportedCapabilityError, ValidationError } from "../core/errors.ts";
import { redactSecrets } from "../core/redaction.ts";
import {
  buildJudgePrompt,
  buildPlanPrompt,
  buildRevisePrompt,
  buildSummaryPrompt,
  JUDGE_SYSTEM_PROMPT,
  PLAN_SYSTEM_PROMPT,
  SUMMARY_SYSTEM_PROMPT,
} from "../core/prompts.ts";
import { writeJsonAtomic } from "../core/run-store.ts";
import {
  buildMidiAnalysisPrompt,
  buildMidiPlanPrompt,
  buildReconstructionJudgePrompt,
  MIDI_ANALYSIS_SYSTEM_PROMPT,
  MIDI_PLAN_SYSTEM_PROMPT,
  RECONSTRUCTION_JUDGE_SYSTEM_PROMPT,
} from "../core/midi-prompts.ts";
import type {
  AnalyzeAudioForMidiRequest,
  AnalyzeAudioForMidiResult,
  JudgeReconstructionRequest,
  JudgeReconstructionResult,
  MidiRecreationBridge,
  PlanMidiArrangementRequest,
  PlanMidiArrangementResult,
} from "../core/midi-bridge.ts";
import { validateAudioAnalysis, validateMidiArrangement, validateReconstructionJudge } from "../core/midi.ts";
import type {
  BridgeCapabilities,
  BridgeTranscript,
  JudgeBridgeResult,
  MusicDraft,
  PlanResult,
  ReviseResult,
  SongBrief,
  SpeechResult,
  SummaryResult,
  TranscriptionResult,
} from "../core/types.ts";
import { parseJsonObject, validateJudgeResult, validateSongBrief } from "../core/validation.ts";
import type {
  GenerateMusicRequest,
  JudgeRequest,
  PlanRequest,
  ReviseRequest,
  StepCodeBridge,
  SummarizeRequest,
  SynthesizeSpeechRequest,
  TranscribeRequest,
} from "./types.ts";
import { audioExtensionEnv, buildStepArgs } from "./stepcode-cli-utils.ts";

export interface CliBridgeOptions {
  stepBin?: string;
  cwd?: string;
  timeoutMs?: number;
}

interface RunRequest {
  model: string;
  systemPrompt: string;
  prompt: string;
  workDir: string;
  label: string;
  audioPath?: string;
  audioPaths?: string[];
}

export function parseJsonl(stdout: string): unknown[] {
  const events: unknown[] = [];
  for (const line of stdout.split(/\r?\n/u)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      events.push(JSON.parse(trimmed) as unknown);
    } catch {
      // Step Code can print non-protocol diagnostics to stdout in older builds.
      continue;
    }
  }
  return events;
}

export function extractAssistantText(events: unknown[]): string {
  let answer = "";
  for (const event of events) {
    if (typeof event !== "object" || event === null) continue;
    const record = event as Record<string, unknown>;
    if (record.type !== "message_end" || typeof record.message !== "object" || record.message === null) continue;
    const message = record.message as Record<string, unknown>;
    if (message.role !== "assistant" || !Array.isArray(message.content)) continue;
    const text = message.content
      .filter((part): part is { type?: string; text?: string } => typeof part === "object" && part !== null)
      .map((part) => (part.type === "text" && typeof part.text === "string" ? part.text : ""))
      .filter(Boolean)
      .join("\n");
    if (text.trim()) answer = text.trim();
  }
  return answer;
}

function compactEvents(events: unknown[]): unknown[] {
  return events.filter((event) => {
    if (typeof event !== "object" || event === null) return false;
    const record = event as Record<string, unknown>;
    if (record.type === "agent_settled") return true;
    if (record.type !== "message_end" || typeof record.message !== "object" || record.message === null) return false;
    return (record.message as Record<string, unknown>).role === "assistant";
  });
}

export class CliBridge implements StepCodeBridge, MidiRecreationBridge {
  readonly kind = "cli" as const;
  private readonly stepBin: string;
  private readonly cwd: string;
  private readonly timeoutMs: number;

  constructor(options: CliBridgeOptions = {}) {
    this.stepBin = options.stepBin ?? process.env.STEPCODE_BIN ?? "step";
    this.cwd = options.cwd ?? process.cwd();
    this.timeoutMs = options.timeoutMs ?? 180_000;
  }

  capabilities(): BridgeCapabilities {
    return {
      plan: true,
      revise: true,
      transcribe: true,
      judgeAudio: true,
      summarize: true,
      generateMusic: false,
      synthesizeSpeech: false,
      realtime: false,
    };
  }

  private async run(request: RunRequest): Promise<BridgeTranscript> {
    await mkdir(request.workDir, { recursive: true });
    const promptFile = path.join(request.workDir, `${request.label}.prompt.txt`);
    await writeFile(promptFile, request.prompt, "utf8");
    const audioPaths = request.audioPaths ?? (request.audioPath ? [request.audioPath] : []);
    const args = buildStepArgs({
      model: request.model,
      systemPrompt: request.systemPrompt,
      promptFile,
      ...(audioPaths.length > 0 ? { audioPaths } : {}),
    });
    const started = performance.now();
    const result = await new Promise<{ code: number | null; stdout: string; stderr: string; timedOut: boolean }>(
      (resolve, reject) => {
        const child = spawn(this.stepBin, args, {
          cwd: this.cwd,
          env: {
            ...process.env,
            ...(audioPaths.length > 0 ? audioExtensionEnv(audioPaths) : {}),
          },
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
        }, this.timeoutMs);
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
          reject(error);
        });
        child.on("close", (code) => {
          clearTimeout(timer);
          resolve({ code, stdout, stderr, timedOut });
        });
      },
    );
    const latencyMs = Math.round(performance.now() - started);
    const safeStderr = redactSecrets(result.stderr, process.env.STEP_API_KEY);
    if (result.timedOut) {
      throw new StepCodeBridgeError(request.model, result.code, `Timed out after ${this.timeoutMs} ms. ${safeStderr}`);
    }
    const events = parseJsonl(result.stdout);
    const response = extractAssistantText(events);
    if (result.code !== 0 || !response) {
      throw new StepCodeBridgeError(request.model, result.code, safeStderr || "No assistant text returned.");
    }
    const transcript: BridgeTranscript = {
      model: request.model,
      latencyMs,
      prompt: request.prompt,
      response,
      rawEvents: compactEvents(events),
    };
    await writeJsonAtomic(path.join(request.workDir, `${request.label}.transcript.json`), transcript);
    return transcript;
  }

  async plan(request: PlanRequest): Promise<PlanResult> {
    const transcript = await this.run({
      model: "step-5",
      systemPrompt: PLAN_SYSTEM_PROMPT,
      prompt: buildPlanPrompt(request.idea),
      workDir: request.workDir,
      label: "plan",
    });
    return { brief: validateSongBrief(parseJsonObject(transcript.response)), transcript };
  }

  async revise(request: ReviseRequest): Promise<ReviseResult> {
    const transcript = await this.run({
      model: "step-5",
      systemPrompt: PLAN_SYSTEM_PROMPT,
      prompt: buildRevisePrompt(request.brief, request.fixes),
      workDir: request.workDir,
      label: `revise-${request.round}`,
    });
    return { brief: validateSongBrief(parseJsonObject(transcript.response)), transcript };
  }

  async transcribe(request: TranscribeRequest): Promise<TranscriptionResult> {
    const transcript = await this.run({
      model: "stepaudio-3-chat",
      systemPrompt: "Transcribe the attached speech exactly. Return only the transcription.",
      prompt: "Transcribe the attached speech.",
      workDir: request.workDir,
      label: "transcribe",
      audioPath: request.audioPath,
    });
    return { text: transcript.response.trim(), transcript };
  }

  async judge(request: JudgeRequest): Promise<JudgeBridgeResult> {
    const transcript = await this.run({
      model: "stepaudio-3-chat",
      systemPrompt: JUDGE_SYSTEM_PROMPT,
      prompt: buildJudgePrompt(request.brief),
      workDir: request.workDir,
      label: "judge",
      audioPath: request.audioPath,
    });
    return { judgement: validateJudgeResult(parseJsonObject(transcript.response)), transcript };
  }

  async summarize(request: SummarizeRequest): Promise<SummaryResult> {
    const transcript = await this.run({
      model: "step-5",
      systemPrompt: SUMMARY_SYSTEM_PROMPT,
      prompt: buildSummaryPrompt(request.brief, request.judgement, request.round),
      workDir: request.workDir,
      label: `summary-${request.round}`,
    });
    return { text: transcript.response.trim(), transcript };
  }

  async analyzeAudioForMidi(request: AnalyzeAudioForMidiRequest): Promise<AnalyzeAudioForMidiResult> {
    const transcript = await this.run({
      model: "stepaudio-3-chat",
      systemPrompt: MIDI_ANALYSIS_SYSTEM_PROMPT,
      prompt: buildMidiAnalysisPrompt(request.brief),
      workDir: request.workDir,
      label: "midi-analysis",
      audioPaths: [request.audioPath],
    });
    return { analysis: validateAudioAnalysis(parseJsonObject(transcript.response)), transcript };
  }

  async planMidiArrangement(request: PlanMidiArrangementRequest): Promise<PlanMidiArrangementResult> {
    const transcript = await this.run({
      model: "step-5",
      systemPrompt: MIDI_PLAN_SYSTEM_PROMPT,
      prompt: buildMidiPlanPrompt(request),
      workDir: request.workDir,
      label: `midi-plan-${request.round}`,
    });
    return { arrangement: validateMidiArrangement(parseJsonObject(transcript.response)), transcript };
  }

  async judgeReconstruction(request: JudgeReconstructionRequest): Promise<JudgeReconstructionResult> {
    const transcript = await this.run({
      model: "stepaudio-3-chat",
      systemPrompt: RECONSTRUCTION_JUDGE_SYSTEM_PROMPT,
      prompt: buildReconstructionJudgePrompt(request.brief),
      workDir: request.workDir,
      label: `midi-judge-${request.round}`,
      audioPaths: [request.originalAudioPath, request.reconstructionAudioPath],
    });
    return { judgement: validateReconstructionJudge(parseJsonObject(transcript.response)), transcript };
  }

  async generateMusic(_request: GenerateMusicRequest): Promise<MusicDraft> {
    throw new UnsupportedCapabilityError(
      "generateMusic",
      "Step Plan includes stepaudio-3-music, but this chat-only Step Code bridge does not call the audio API. Select --bridge step-plan for live music generation.",
    );
  }

  async synthesizeSpeech(_request: SynthesizeSpeechRequest): Promise<SpeechResult> {
    throw new UnsupportedCapabilityError(
      "synthesizeSpeech",
      "Step Plan includes stepaudio-3-tts, but this chat-only Step Code bridge does not call the audio API. Select --bridge step-plan for live speech synthesis.",
    );
  }
}

export function validateBriefFromText(text: string): SongBrief {
  return validateSongBrief(parseJsonObject(text));
}

export function parseJudgeFromText(text: string): JudgeBridgeResult["judgement"] {
  return validateJudgeResult(parseJsonObject(text));
}

export { ValidationError };
