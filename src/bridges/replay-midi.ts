import { fileURLToPath } from "node:url";
import type {
  AnalyzeAudioForMidiRequest,
  AnalyzeAudioForMidiResult,
  JudgeReconstructionRequest,
  JudgeReconstructionResult,
  MidiRecreationBridge,
  PlanMidiArrangementRequest,
  PlanMidiArrangementResult,
} from "../core/midi-bridge.ts";
import { readJson } from "../core/run-store.ts";

function fixturePath(name: string): string {
  return fileURLToPath(new URL(`../../fixtures/transcripts/${name}`, import.meta.url));
}

export class ReplayMidiBridge implements MidiRecreationBridge {
  readonly kind = "replay" as const;

  analyzeAudioForMidi(_request: AnalyzeAudioForMidiRequest): Promise<AnalyzeAudioForMidiResult> {
    return readJson(fixturePath("midi-analysis.json"));
  }

  planMidiArrangement(request: PlanMidiArrangementRequest): Promise<PlanMidiArrangementResult> {
    return readJson(fixturePath(request.round > 1 ? "midi-plan-revise.json" : "midi-plan.json"));
  }

  judgeReconstruction(request: JudgeReconstructionRequest): Promise<JudgeReconstructionResult> {
    return readJson(fixturePath(request.round > 1 ? "midi-judge-revise.json" : "midi-judge.json"));
  }
}
