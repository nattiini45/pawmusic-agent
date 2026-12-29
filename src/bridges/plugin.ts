import { UnsupportedCapabilityError } from "../core/errors.ts";
import type {
  BridgeCapabilities,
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

const REASON =
  "Step Code's declarative plugin API has no supported subscription model-call interface, and plugin entry scripts are not executed.";

export class PluginBridge implements StepCodeBridge {
  readonly kind = "plugin" as const;

  capabilities(): BridgeCapabilities {
    return {
      plan: false,
      revise: false,
      transcribe: false,
      judgeAudio: false,
      summarize: false,
      generateMusic: false,
      synthesizeSpeech: false,
      realtime: false,
    };
  }

  async plan(_request: PlanRequest): Promise<PlanResult> {
    throw new UnsupportedCapabilityError("plugin.plan", REASON);
  }

  async revise(_request: ReviseRequest): Promise<ReviseResult> {
    throw new UnsupportedCapabilityError("plugin.revise", REASON);
  }

  async transcribe(_request: TranscribeRequest): Promise<TranscriptionResult> {
    throw new UnsupportedCapabilityError("plugin.transcribe", REASON);
  }

  async judge(_request: JudgeRequest): Promise<JudgeBridgeResult> {
    throw new UnsupportedCapabilityError("plugin.judgeAudio", REASON);
  }

  async summarize(_request: SummarizeRequest): Promise<SummaryResult> {
    throw new UnsupportedCapabilityError("plugin.summarize", REASON);
  }

  async generateMusic(_request: GenerateMusicRequest): Promise<MusicDraft> {
    throw new UnsupportedCapabilityError("plugin.generateMusic", REASON);
  }

  async synthesizeSpeech(_request: SynthesizeSpeechRequest): Promise<SpeechResult> {
    throw new UnsupportedCapabilityError("plugin.synthesizeSpeech", REASON);
  }
}
