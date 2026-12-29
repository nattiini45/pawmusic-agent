import type {
  GenerateMusicRequest,
  JudgeRequest,
  PlanRequest,
  ReviseRequest,
  StepCodeBridge,
  SummarizeRequest,
  SynthesizeSpeechRequest,
  TranscribeRequest,
} from "../core/bridge.ts";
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
import { CliBridge } from "./cli.ts";
import { StepPlanAudioClient } from "./step-plan-audio.ts";

export interface StepPlanBridgeOptions {
  cli?: CliBridge;
  audio?: StepPlanAudioClient;
}

export class StepPlanBridge implements StepCodeBridge {
  readonly kind = "step-plan" as const;
  private readonly cli: CliBridge;
  private readonly audio: StepPlanAudioClient;

  constructor(options: StepPlanBridgeOptions = {}) {
    this.cli = options.cli ?? new CliBridge();
    this.audio = options.audio ?? new StepPlanAudioClient();
  }

  capabilities(): BridgeCapabilities {
    return {
      ...this.cli.capabilities(),
      transcribe: true,
      generateMusic: true,
      synthesizeSpeech: true,
      realtime: false,
    };
  }

  async plan(request: PlanRequest): Promise<PlanResult> {
    this.audio.assertConfigured();
    return await this.cli.plan(request);
  }

  revise(request: ReviseRequest): Promise<ReviseResult> {
    return this.cli.revise(request);
  }

  transcribe(request: TranscribeRequest): Promise<TranscriptionResult> {
    return this.audio.transcribe(request);
  }

  judge(request: JudgeRequest): Promise<JudgeBridgeResult> {
    return this.cli.judge(request);
  }

  summarize(request: SummarizeRequest): Promise<SummaryResult> {
    return this.cli.summarize(request);
  }

  generateMusic(request: GenerateMusicRequest): Promise<MusicDraft> {
    return this.audio.generateMusic(request);
  }

  synthesizeSpeech(request: SynthesizeSpeechRequest): Promise<SpeechResult> {
    return this.audio.synthesizeSpeech(request);
  }
}
