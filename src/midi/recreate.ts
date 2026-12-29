import { mkdir, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { CliBridge } from "../bridges/cli.ts";
import { ValidationError } from "../core/errors.ts";
import type { MidiRecreationBridge } from "../core/midi-bridge.ts";
import {
  isReconstructionSatisfied,
  type AudioAnalysis,
  type MidiArrangementPlan,
  type ReconstructionJudgeResult,
} from "../core/midi.ts";
import { readJson, writeJsonAtomic } from "../core/run-store.ts";
import type { MusicDraft, MusicRunResult } from "../core/types.ts";
import { exportPawmusicProject, pawmusicMidiEngine } from "../pawmusic/adapter.ts";
import { writeMidiTrack } from "../pawmusic/midi-writer.ts";
import { preflightPawmusicRenderer, renderPawmusicProject } from "../pawmusic/renderer.ts";

export interface MidiRecreationOptions {
  runDir: string;
  engineDir: string;
  bridge?: MidiRecreationBridge;
  renderProject?: typeof renderPawmusicProject;
  maxRounds?: number;
}

export interface MidiRecreationRound {
  round: number;
  arrangement: MidiArrangementPlan;
  judgement: ReconstructionJudgeResult;
  satisfied: boolean;
  projectDir: string;
  renderPath: string;
}

export interface MidiRecreationResult {
  runDir: string;
  bridge: MidiRecreationBridge["kind"];
  notice?: string;
  originalAudioPath: string;
  engineDir: string;
  analysis: AudioAnalysis;
  rounds: MidiRecreationRound[];
  finalArrangement: MidiArrangementPlan;
  finalJudgement: ReconstructionJudgeResult;
  satisfied: boolean;
  projectDir: string;
  renderPath: string;
}

async function requireFile(filePath: string, label: string): Promise<void> {
  try {
    if (!(await stat(filePath)).isFile()) throw new Error("not a file");
  } catch (error) {
    throw new ValidationError(`${label} does not exist or is not a file: ${filePath}`, { cause: error });
  }
}

async function readRun(runDir: string): Promise<{ root: string; result: MusicRunResult }> {
  const root = path.resolve(runDir);
  const resultPath = path.extname(root).toLowerCase() === ".json" ? root : path.join(root, "result.json");
  await requireFile(resultPath, "Run result");
  return { root: path.dirname(resultPath), result: await readJson<MusicRunResult>(resultPath) };
}

async function requireEmptyOutput(outputDir: string): Promise<void> {
  try {
    if ((await readdir(outputDir)).length > 0) {
      throw new ValidationError(`MIDI recreation output already exists: ${outputDir}. Choose a fresh run directory.`);
    }
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") return;
    throw error;
  }
}

export async function recreateMidiProject(options: MidiRecreationOptions): Promise<MidiRecreationResult> {
  const maxRounds = options.maxRounds ?? 3;
  if (!Number.isInteger(maxRounds) || maxRounds < 1 || maxRounds > 3) {
    throw new ValidationError("maxRounds must be an integer from 1 to 3.");
  }
  const { root: runDir, result: run } = await readRun(options.runDir);
  const finalRound = run.rounds.at(-1);
  if (!finalRound) throw new ValidationError("Run result contains no rounds.");
  const originalAudioPath = path.resolve(finalRound.draft.audioPath);
  await requireFile(originalAudioPath, "Original draft");
  const engineDir = path.resolve(options.engineDir);
  const bridge = options.bridge ?? new CliBridge();
  const renderProject = options.renderProject ?? renderPawmusicProject;
  const outputDir = path.join(runDir, "midi-recreation");
  await requireEmptyOutput(outputDir);
  if (!options.renderProject) await preflightPawmusicRenderer({ engineDir });
  await mkdir(outputDir, { recursive: true });

  const analysisResult = await bridge.analyzeAudioForMidi({
    audioPath: originalAudioPath,
    brief: run.finalBrief,
    workDir: outputDir,
  });
  await writeJsonAtomic(path.join(outputDir, "analysis.json"), analysisResult.analysis);
  await writeJsonAtomic(path.join(outputDir, "analysis.transcript.json"), analysisResult.transcript);

  const rounds: MidiRecreationRound[] = [];
  let fixes: string[] | undefined;
  let previousArrangement: MidiArrangementPlan | undefined;
  for (let round = 1; round <= maxRounds; round += 1) {
    const roundDir = path.join(outputDir, `round-${round}`);
    await mkdir(roundDir, { recursive: true });
    const planned = await bridge.planMidiArrangement({
      brief: run.finalBrief,
      analysis: analysisResult.analysis,
      ...(previousArrangement ? { previousArrangement } : {}),
      ...(fixes ? { fixes } : {}),
      round,
      workDir: roundDir,
    });
    await writeJsonAtomic(path.join(roundDir, "arrangement.json"), planned.arrangement);
    await writeJsonAtomic(path.join(roundDir, "plan.transcript.json"), planned.transcript);

    const midiAssets = [];
    const midiRoot = path.resolve(roundDir, "midi");
    for (const track of planned.arrangement.tracks) {
      const midiPath = path.resolve(midiRoot, `${track.id}.mid`);
      if (!midiPath.startsWith(`${midiRoot}${path.sep}`)) {
        throw new ValidationError(`MIDI track id escapes the output directory: ${track.id}`);
      }
      await writeMidiTrack(midiPath, planned.arrangement, track);
      midiAssets.push({
        name: track.id,
        path: midiPath,
        engine: pawmusicMidiEngine(track.instrument),
        gainDb: track.gainDb,
        pan: track.pan,
      });
    }
    const draft: MusicDraft = {
      audioPath: originalAudioPath,
      stems: [],
      midi: midiAssets,
      source: bridge.kind === "replay" ? "demo" : "live",
      model: bridge.kind === "replay" ? "replay-midi-plan" : "step-5-midi-plan",
      round,
    };
    const project = await exportPawmusicProject({
      projectDir: path.join(roundDir, "pawmusic"),
      brief: run.finalBrief,
      draft,
      rounds: run.rounds,
      includeAudioFallback: false,
      arrangement: planned.arrangement,
    });
    const rendered = await renderProject({
      projectDir: project.projectDir,
      engineDir,
      tag: "midi",
    });
    const judged = await bridge.judgeReconstruction({
      originalAudioPath,
      reconstructionAudioPath: rendered.audioPath,
      brief: run.finalBrief,
      round,
      workDir: roundDir,
    });
    await writeJsonAtomic(path.join(roundDir, "judgement.json"), judged.judgement);
    await writeJsonAtomic(path.join(roundDir, "judge.transcript.json"), judged.transcript);
    const satisfied = isReconstructionSatisfied(judged.judgement);
    rounds.push({
      round,
      arrangement: planned.arrangement,
      judgement: judged.judgement,
      satisfied,
      projectDir: project.projectDir,
      renderPath: rendered.audioPath,
    });
    await writeJsonAtomic(path.join(roundDir, "result.json"), rounds.at(-1));
    if (satisfied || round === maxRounds) break;
    fixes = judged.judgement.top3Fixes;
    previousArrangement = planned.arrangement;
  }

  const final = rounds.at(-1);
  if (!final) throw new Error("MIDI recreation did not produce a round.");
  const result: MidiRecreationResult = {
    runDir,
    bridge: bridge.kind,
    ...(bridge.kind === "replay"
      ? { notice: "Replay MIDI recreation uses recorded transcripts, not live model output." }
      : {}),
    originalAudioPath,
    engineDir,
    analysis: analysisResult.analysis,
    rounds,
    finalArrangement: final.arrangement,
    finalJudgement: final.judgement,
    satisfied: final.satisfied,
    projectDir: final.projectDir,
    renderPath: final.renderPath,
  };
  await writeJsonAtomic(path.join(outputDir, "result.json"), result);
  return result;
}
