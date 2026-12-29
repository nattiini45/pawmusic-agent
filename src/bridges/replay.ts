import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { UnsupportedCapabilityError } from "../core/errors.ts";
import { readJson } from "../core/run-store.ts";
import type {
  BridgeCapabilities,
  BridgeTranscript,
  JudgeBridgeResult,
  MusicDraft,
  PlanResult,
  ReviseResult,
  SpeechResult,
  SummaryResult,
  TranscriptionResult,
} from "../core/types.ts";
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

interface ReplayPlanFixture {
  brief: PlanResult["brief"];
  transcript: BridgeTranscript;
}

interface ReplayJudgeFixture {
  judgement: JudgeBridgeResult["judgement"];
  transcript: BridgeTranscript;
}

function fixturePath(name: string): string {
  return fileURLToPath(new URL(`../../fixtures/${name}`, import.meta.url));
}

export class ReplayBridge implements StepCodeBridge {
  readonly kind = "replay" as const;

  capabilities(): BridgeCapabilities {
    return {
      plan: true,
      revise: true,
      transcribe: true,
      judgeAudio: true,
      summarize: true,
      generateMusic: true,
      synthesizeSpeech: false,
      realtime: false,
    };
  }

  async plan(_request: PlanRequest): Promise<PlanResult> {
    return readJson<ReplayPlanFixture>(fixturePath("transcripts/step5-plan.json"));
  }

  async revise(_request: ReviseRequest): Promise<ReviseResult> {
    return readJson<ReplayPlanFixture>(fixturePath("transcripts/step5-revise.json"));
  }

  async transcribe(_request: TranscribeRequest): Promise<TranscriptionResult> {
    const transcript = await readJson<BridgeTranscript>(fixturePath("transcripts/chat-transcribe.json"));
    return { text: transcript.response, transcript };
  }

  async judge(_request: JudgeRequest): Promise<JudgeBridgeResult> {
    return readJson<ReplayJudgeFixture>(fixturePath("transcripts/chat-judge.json"));
  }

  async summarize(_request: SummarizeRequest): Promise<SummaryResult> {
    const transcript = await readJson<BridgeTranscript>(fixturePath("transcripts/step5-summary.json"));
    return { text: transcript.response, transcript };
  }

  async generateMusic(request: GenerateMusicRequest): Promise<MusicDraft> {
    await mkdir(path.dirname(request.outputPath), { recursive: true });
    await copyFile(fixturePath("demo-draft.wav"), request.outputPath);
    return {
      audioPath: request.outputPath,
      stems: [],
      midi: [],
      source: "demo",
      model: "local demo fixture (not StepAudio 3 Music)",
      round: request.round,
    };
  }

  async synthesizeSpeech(_request: SynthesizeSpeechRequest): Promise<SpeechResult> {
    throw new UnsupportedCapabilityError(
      "replay.synthesizeSpeech",
      "Step Plan includes stepaudio-3-tts, but its documented audio route requires a personal API key and direct HTTP; replay mode writes text summaries only.",
    );
  }
}
