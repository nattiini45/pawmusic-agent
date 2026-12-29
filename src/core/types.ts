export interface SongSection {
  name: string;
  direction: string;
}

export interface SongBrief {
  title: string;
  genre: string;
  mood: string;
  bpm: number;
  key: string;
  instrumentation: string[];
  structure: SongSection[];
  durationSeconds: number;
}

export interface JudgeScores {
  melody: number;
  arrangement: number;
  mix: number;
  fitToBrief: number;
}

export interface JudgeResult {
  scores: JudgeScores;
  top3Fixes: string[];
}

export interface AudioAsset {
  name: string;
  path: string;
}

export interface MidiAsset extends AudioAsset {
  engine?: Record<string, unknown>;
  gainDb?: number;
  pan?: number;
}

export interface MusicDraft {
  audioPath: string;
  stems: AudioAsset[];
  midi: MidiAsset[];
  source: "live" | "demo";
  model: string;
  round: number;
}

export interface BridgeTranscript {
  model: string;
  latencyMs: number;
  prompt: string;
  response: string;
  rawEvents: unknown[];
}

export interface PlanResult {
  brief: SongBrief;
  transcript: BridgeTranscript;
}

export interface ReviseResult {
  brief: SongBrief;
  transcript: BridgeTranscript;
}

export interface TranscriptionResult {
  text: string;
  transcript: BridgeTranscript;
}

export interface JudgeBridgeResult {
  judgement: JudgeResult;
  transcript: BridgeTranscript;
}

export interface SummaryResult {
  text: string;
  transcript: BridgeTranscript;
}

export interface SpeechResult {
  audioPath: string;
}

export interface SpeechStatus {
  status: "generated" | "unsupported";
  audioPath?: string;
  reason?: string;
}

export interface MusicRoundResult {
  round: number;
  brief: SongBrief;
  draft: MusicDraft;
  judgement: JudgeResult;
  summary: string;
  speech: SpeechStatus;
  satisfied: boolean;
}

export interface MusicRunResult {
  runDir: string;
  bridge: BridgeKind;
  input: {
    kind: "text" | "audio";
    text: string;
    audioPath?: string;
  };
  rounds: MusicRoundResult[];
  finalBrief: SongBrief;
  finalJudgement: JudgeResult;
  satisfied: boolean;
}

export interface BridgeCapabilities {
  plan: boolean;
  revise: boolean;
  transcribe: boolean;
  judgeAudio: boolean;
  summarize: boolean;
  generateMusic: boolean;
  synthesizeSpeech: boolean;
  realtime: boolean;
}

export type BridgeKind = "cli" | "plugin" | "replay" | "step-plan";
