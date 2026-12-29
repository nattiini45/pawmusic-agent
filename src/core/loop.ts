import { mkdir, stat } from "node:fs/promises";
import path from "node:path";
import type { StepCodeBridge } from "./bridge.ts";
import { UnsupportedCapabilityError, ValidationError } from "./errors.ts";
import { createRunDir, writeJsonAtomic, writeTextAtomic } from "./run-store.ts";
import type {
  BridgeCapabilities,
  MusicRoundResult,
  MusicRunResult,
  SpeechStatus,
  TranscriptionResult,
} from "./types.ts";
import { isJudgeSatisfied } from "./validation.ts";

export interface MusicLoopOptions {
  idea?: string;
  audioPath?: string;
  bridge: StepCodeBridge;
  outputRoot: string;
  now?: number;
  maxRounds?: number;
}

function requireCapabilities(
  capabilities: BridgeCapabilities,
  needsTranscription: boolean,
  bridgeKind: StepCodeBridge["kind"],
  maxRounds: number,
): void {
  const required: Array<[keyof BridgeCapabilities, string]> = [
    ["plan", "Step 5 planning"],
    ["generateMusic", "music drafting"],
    ["judgeAudio", "audio judging"],
    ["summarize", "round summaries"],
  ];
  if (needsTranscription) required.push(["transcribe", "speech input"]);
  if (maxRounds > 1) required.push(["revise", "brief revision"]);
  for (const [capability, label] of required) {
    if (!capabilities[capability]) {
      throw new UnsupportedCapabilityError(
        capability,
        `The selected ${bridgeKind} bridge does not support ${label}.`,
      );
    }
  }
}

async function synthesizeSummary(
  bridge: StepCodeBridge,
  capabilities: BridgeCapabilities,
  text: string,
  roundDir: string,
): Promise<SpeechStatus> {
  if (!capabilities.synthesizeSpeech) {
    return {
      status: "unsupported",
      reason: "The selected bridge cannot synthesize speech; the summary was saved as text.",
    };
  }
  try {
    const speech = await bridge.synthesizeSpeech({
      text,
      outputPath: path.join(roundDir, "summary.wav"),
      workDir: roundDir,
    });
    return { status: "generated", audioPath: speech.audioPath };
  } catch (error) {
    if (error instanceof UnsupportedCapabilityError) {
      return { status: "unsupported", reason: error.reason };
    }
    throw error;
  }
}

async function requireFile(filePath: string, label: string): Promise<void> {
  try {
    const info = await stat(filePath);
    if (!info.isFile()) throw new Error("not a file");
  } catch (error) {
    throw new ValidationError(`${label} does not exist or is not a file: ${filePath}`, { cause: error });
  }
}

export async function runMusicLoop(options: MusicLoopOptions): Promise<MusicRunResult> {
  const maxRounds = options.maxRounds ?? 3;
  if (!Number.isInteger(maxRounds) || maxRounds < 1 || maxRounds > 3) {
    throw new ValidationError("maxRounds must be an integer from 1 to 3.");
  }
  const idea = options.idea?.trim() ?? "";
  const hasIdea = idea.length > 0;
  const hasAudio = Boolean(options.audioPath);
  if (hasIdea === hasAudio) {
    throw new ValidationError("Provide exactly one input: a non-empty idea or an audioPath.");
  }

  const capabilities = options.bridge.capabilities();
  requireCapabilities(capabilities, hasAudio, options.bridge.kind, maxRounds);
  const runDir = await createRunDir(options.outputRoot, options.now ?? Date.now());
  let inputText = idea;
  let transcription: TranscriptionResult | undefined;
  if (options.audioPath) {
    await requireFile(options.audioPath, "Audio input");
    transcription = await options.bridge.transcribe({
      audioPath: options.audioPath,
      workDir: runDir,
    });
    inputText = transcription.text.trim();
    if (!inputText) throw new ValidationError("Speech transcription was empty.");
    await writeTextAtomic(path.join(runDir, "transcription.txt"), inputText);
    await writeJsonAtomic(path.join(runDir, "transcription.transcript.json"), transcription.transcript);
  }
  await writeJsonAtomic(path.join(runDir, "input.json"), {
    kind: hasAudio ? "audio" : "text",
    text: inputText,
    ...(options.audioPath ? { audioPath: path.resolve(options.audioPath) } : {}),
  });

  const plan = await options.bridge.plan({ idea: inputText, workDir: runDir });
  await writeJsonAtomic(path.join(runDir, "brief-round-1.json"), plan.brief);
  await writeJsonAtomic(path.join(runDir, "plan.transcript.json"), plan.transcript);
  let brief = plan.brief;
  const rounds: MusicRoundResult[] = [];

  for (let round = 1; round <= maxRounds; round += 1) {
    const roundDir = path.join(runDir, `round-${round}`);
    await mkdir(roundDir, { recursive: true });
    const draft = await options.bridge.generateMusic({
      brief,
      round,
      outputPath: path.join(roundDir, "draft.wav"),
      workDir: roundDir,
    });
    await requireFile(draft.audioPath, `Round ${round} draft`);
    await writeJsonAtomic(path.join(roundDir, "draft.json"), draft);

    const judged = await options.bridge.judge({
      audioPath: draft.audioPath,
      brief,
      workDir: roundDir,
    });
    await writeJsonAtomic(path.join(roundDir, "judgement.json"), judged.judgement);
    await writeJsonAtomic(path.join(roundDir, "judge.transcript.json"), judged.transcript);

    const summary = await options.bridge.summarize({
      brief,
      judgement: judged.judgement,
      round,
      workDir: roundDir,
    });
    await writeTextAtomic(path.join(roundDir, "summary.txt"), summary.text);
    await writeJsonAtomic(path.join(roundDir, "summary.transcript.json"), summary.transcript);
    const speech = await synthesizeSummary(options.bridge, capabilities, summary.text, roundDir);
    await writeJsonAtomic(path.join(roundDir, "speech.json"), speech);

    const satisfied = isJudgeSatisfied(judged.judgement);
    const roundResult: MusicRoundResult = {
      round,
      brief,
      draft,
      judgement: judged.judgement,
      summary: summary.text,
      speech,
      satisfied,
    };
    rounds.push(roundResult);
    await writeJsonAtomic(path.join(roundDir, "result.json"), roundResult);

    if (satisfied || round === maxRounds) break;
    const revised = await options.bridge.revise({
      brief,
      fixes: judged.judgement.top3Fixes,
      round: round + 1,
      workDir: roundDir,
    });
    brief = revised.brief;
    await writeJsonAtomic(path.join(runDir, `brief-round-${round + 1}.json`), brief);
    await writeJsonAtomic(path.join(roundDir, `revise-${round + 1}.transcript.json`), revised.transcript);
  }

  const finalRound = rounds.at(-1);
  if (!finalRound) throw new Error("Music loop did not produce a round.");
  const result: MusicRunResult = {
    runDir,
    bridge: options.bridge.kind,
    input: {
      kind: hasAudio ? "audio" : "text",
      text: inputText,
      ...(options.audioPath ? { audioPath: path.resolve(options.audioPath) } : {}),
    },
    rounds,
    finalBrief: finalRound.brief,
    finalJudgement: finalRound.judgement,
    satisfied: finalRound.satisfied,
  };
  await writeJsonAtomic(path.join(runDir, "result.json"), result);
  return result;
}
