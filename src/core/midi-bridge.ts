import type { BridgeTranscript, SongBrief } from "./types.ts";
import type { AudioAnalysis, MidiArrangementPlan, ReconstructionJudgeResult } from "./midi.ts";

export interface AnalyzeAudioForMidiRequest {
  audioPath: string;
  brief: SongBrief;
  workDir: string;
}

export interface AnalyzeAudioForMidiResult {
  analysis: AudioAnalysis;
  transcript: BridgeTranscript;
}

export interface PlanMidiArrangementRequest {
  brief: SongBrief;
  analysis: AudioAnalysis;
  previousArrangement?: MidiArrangementPlan;
  fixes?: string[];
  round: number;
  workDir: string;
}

export interface PlanMidiArrangementResult {
  arrangement: MidiArrangementPlan;
  transcript: BridgeTranscript;
}

export interface JudgeReconstructionRequest {
  originalAudioPath: string;
  reconstructionAudioPath: string;
  brief: SongBrief;
  round: number;
  workDir: string;
}

export interface JudgeReconstructionResult {
  judgement: ReconstructionJudgeResult;
  transcript: BridgeTranscript;
}

export interface MidiRecreationBridge {
  readonly kind: "cli" | "replay";
  analyzeAudioForMidi(request: AnalyzeAudioForMidiRequest): Promise<AnalyzeAudioForMidiResult>;
  planMidiArrangement(request: PlanMidiArrangementRequest): Promise<PlanMidiArrangementResult>;
  judgeReconstruction(request: JudgeReconstructionRequest): Promise<JudgeReconstructionResult>;
}
