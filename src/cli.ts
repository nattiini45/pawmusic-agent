#!/usr/bin/env node

import path from "node:path";
import { pathToFileURL } from "node:url";
import { CliBridge } from "./bridges/cli.ts";
import { PluginBridge } from "./bridges/plugin.ts";
import { ReplayBridge } from "./bridges/replay.ts";
import { StepPlanBridge } from "./bridges/step-plan.ts";
import type { StepCodeBridge } from "./core/bridge.ts";
import { runMusicLoop } from "./core/loop.ts";
import { writeJsonAtomic } from "./core/run-store.ts";
import type { MusicRunResult } from "./core/types.ts";
import { exportPawmusicProject } from "./pawmusic/adapter.ts";

const VERSION = "0.1.0";
const DEFAULT_IDEA = "lo-fi intro, sadder chorus";

export interface CliOptions {
  command: "demo" | "run" | "capabilities" | "help" | "version";
  bridge: "replay" | "cli" | "plugin" | "step-plan";
  outputRoot: string;
  idea?: string;
  audioPath?: string;
  maxRounds: number;
}

export function parseCliArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    command: "help",
    bridge: "replay",
    outputRoot: ".",
    maxRounds: 3,
  };
  let bridgeSpecified = false;
  const args = [...argv];
  const command = args.shift();
  if (
    command === "demo" ||
    command === "run" ||
    command === "capabilities" ||
    command === "help" ||
    command === "version"
  ) {
    options.command = command;
  } else if (command && !command.startsWith("-")) {
    throw new Error(`Unknown command: ${command}`);
  } else if (command?.startsWith("-")) {
    args.unshift(command);
  }

  while (args.length > 0) {
    const flag = args.shift()!;
    if (
      flag === "--bridge" ||
      flag === "--output" ||
      flag === "--idea" ||
      flag === "--audio" ||
      flag === "--max-rounds"
    ) {
      const value = args.shift();
      if (!value) throw new Error(`${flag} requires a value.`);
      if (flag === "--bridge") {
        if (value !== "replay" && value !== "cli" && value !== "plugin" && value !== "step-plan") {
          throw new Error(`Unsupported bridge: ${value}`);
        }
        options.bridge = value;
        bridgeSpecified = true;
      } else if (flag === "--output") {
        options.outputRoot = value;
      } else if (flag === "--idea") {
        options.idea = value;
      } else if (flag === "--audio") {
        options.audioPath = value;
      } else {
        const maxRounds = Number(value);
        if (!Number.isInteger(maxRounds)) throw new Error("--max-rounds must be an integer.");
        options.maxRounds = maxRounds;
      }
    } else if (flag === "--help" || flag === "-h") {
      options.command = "help";
    } else if (flag === "--version" || flag === "-v") {
      options.command = "version";
    } else {
      throw new Error(`Unknown option: ${flag}`);
    }
  }

  if (options.command === "run" && !bridgeSpecified) options.bridge = "step-plan";
  if (options.command === "demo") {
    if (options.bridge !== "replay") {
      throw new Error("The demo command uses replay mode so it never consumes subscription quota.");
    }
    if (!options.idea && !options.audioPath) options.idea = DEFAULT_IDEA;
  }
  return options;
}

function selectBridge(kind: CliOptions["bridge"]): StepCodeBridge {
  if (kind === "cli") return new CliBridge();
  if (kind === "plugin") return new PluginBridge();
  if (kind === "step-plan") return new StepPlanBridge();
  return new ReplayBridge();
}

export async function runCli(argv: string[]): Promise<unknown> {
  const options = parseCliArgs(argv);
  if (options.command === "help") {
    return {
      usage:
        "pawmusic-agent <demo|run|capabilities> [--bridge replay|cli|plugin|step-plan] [--output DIR] [--idea TEXT | --audio FILE] [--max-rounds 1..3]",
      commands: ["demo", "run", "capabilities", "help", "version"],
    };
  }
  if (options.command === "version") return { version: VERSION };

  const bridge = selectBridge(options.bridge);
  if (options.command === "capabilities") {
    return { bridge: bridge.kind, capabilities: bridge.capabilities() };
  }

  const result = await runMusicLoop({
    bridge,
    outputRoot: options.outputRoot,
    maxRounds: options.maxRounds,
    ...(options.idea ? { idea: options.idea } : {}),
    ...(options.audioPath ? { audioPath: options.audioPath } : {}),
  });
  const finalRound = result.rounds.at(-1);
  if (!finalRound) throw new Error("Music loop did not produce a final draft.");
  const project = await exportPawmusicProject({
    projectDir: path.join(result.runDir, "pawmusic"),
    brief: result.finalBrief,
    draft: finalRound.draft,
    rounds: result.rounds,
  });
  const resultWithProject = { ...result, project };
  await writeJsonAtomic(path.join(result.runDir, "result.json"), resultWithProject);
  if (options.command === "demo") {
    return {
      notice:
        "Replay demo: recorded Step 5 and StepAudio 3 Chat transcripts plus a local demo WAV, not StepAudio 3 Music output.",
      ...resultWithProject,
    } satisfies MusicRunResult & { notice: string; project: typeof project };
  }
  return resultWithProject;
}

async function main(): Promise<void> {
  try {
    const result = await runCli(process.argv.slice(2));
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await main();
}
