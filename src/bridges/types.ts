import type {
  BridgeCapabilities,
  BridgeKind,
  JudgeBridgeResult,
  MusicDraft,
  PlanResult,
  ReviseResult,
  SongBrief,
  SpeechResult,
  SummaryResult,
  TranscriptionResult,
} from "../core/types.ts";

export interface PlanRequest {
  idea: string;
  workDir: string;
}

export interface ReviseRequest {
  brief: SongBrief;
  fixes: string[];
  round: number;
  workDir: string;
}

export interface TranscribeRequest {
  audioPath: string;
  workDir: string;
}

export interface JudgeRequest {
  audioPath: string;
  brief: SongBrief;
  workDir: string;
}

export interface SummarizeRequest {
  brief: SongBrief;
  judgement: JudgeBridgeResult["judgement"];
  round: number;
  workDir: string;
}

export interface GenerateMusicRequest {
  brief: SongBrief;
  round: number;
  outputPath: string;
  workDir: string;
}

export interface SynthesizeSpeechRequest {
  text: string;
  outputPath: string;
  workDir: string;
}

export interface StepCodeBridge {
  readonly kind: BridgeKind;
  capabilities(): BridgeCapabilities;
  plan(request: PlanRequest): Promise<PlanResult>;
  revise(request: ReviseRequest): Promise<ReviseResult>;
  transcribe(request: TranscribeRequest): Promise<TranscriptionResult>;
  judge(request: JudgeRequest): Promise<JudgeBridgeResult>;
  summarize(request: SummarizeRequest): Promise<SummaryResult>;
  generateMusic(request: GenerateMusicRequest): Promise<MusicDraft>;
  synthesizeSpeech(request: SynthesizeSpeechRequest): Promise<SpeechResult>;
}
