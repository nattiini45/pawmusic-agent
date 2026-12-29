#!/usr/bin/env node

import path from "node:path";
import { pathToFileURL } from "node:url";
import { CliBridge } from "./bridges/cli.ts";
import { PluginBridge } from "./bridges/plugin.ts";
import { ReplayBridge } from "./bridges/replay.ts";
import type { StepCodeBridge } from "./bridges/types.ts";
import { createRunDir, writeJsonAtomic } from "./core/run-store.ts";

const VERSION = "0.1.0";

export interface CliOptions {
  command: "demo" | "capabilities" | "help" | "version";
  bridge: "replay" | "cli" | "plugin";
  outputRoot: string;
  idea: string;
}

export function parseCliArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    command: "help",
    bridge: "replay",
    outputRoot: ".",
    idea: "lo-fi intro, sadder chorus",
  };
  const args = [...argv];
  const command = args.shift();
  if (command === "demo" || command === "capabilities" || command === "help" || command === "version") {
    options.command = command;
  } else if (command && !command.startsWith("-")) {
    throw new Error(`Unknown command: ${command}`);
  } else if (command?.startsWith("-")) {
    args.unshift(command);
  }

  while (args.length > 0) {
    const flag = args.shift()!;
    if (flag === "--bridge" || flag === "--output" || flag === "--idea") {
      const value = args.shift();
      if (!value) throw new Error(`${flag} requires a value.`);
      if (flag === "--bridge") {
        if (value !== "replay" && value !== "cli" && value !== "plugin") {
          throw new Error(`Unsupported bridge: ${value}`);
        }
        options.bridge = value;
      } else if (flag === "--output") {
        options.outputRoot = value;
      } else {
        options.idea = value;
      }
    } else if (flag === "--help" || flag === "-h") {
      options.command = "help";
    } else if (flag === "--version" || flag === "-v") {
      options.command = "version";
    } else {
      throw new Error(`Unknown option: ${flag}`);
    }
  }
  return options;
}

function selectBridge(kind: CliOptions["bridge"]): StepCodeBridge {
  if (kind === "cli") return new CliBridge();
  if (kind === "plugin") return new PluginBridge();
  return new ReplayBridge();
}

export async function runCli(argv: string[]): Promise<unknown> {
  const options = parseCliArgs(argv);
  if (options.command === "help") {
    return {
      usage: "pawmusic-agent <demo|capabilities> [--bridge replay|cli|plugin] [--output DIR] [--idea TEXT]",
      commands: ["demo", "capabilities", "help", "version"],
    };
  }
  if (options.command === "version") return { version: VERSION };

  const bridge = selectBridge(options.bridge);
  if (options.command === "capabilities") {
    return { bridge: bridge.kind, capabilities: bridge.capabilities() };
  }

  if (bridge.kind !== "replay") {
    throw new Error("The demo command uses replay mode so it never consumes subscription quota.");
  }
  const runDir = await createRunDir(options.outputRoot, Date.now());
  const plan = await bridge.plan({ idea: options.idea, workDir: runDir });
  const draft = await bridge.generateMusic({
    brief: plan.brief,
    round: 1,
    outputPath: path.join(runDir, "demo-draft.wav"),
    workDir: runDir,
  });
  const judged = await bridge.judge({ audioPath: draft.audioPath, brief: plan.brief, workDir: runDir });
  const summary = await bridge.summarize({
    brief: plan.brief,
    judgement: judged.judgement,
    round: 1,
    workDir: runDir,
  });
  const result = {
    notice: "Replay demo: recorded Step 5 and StepAudio 3 Chat transcripts plus a local demo WAV, not StepAudio 3 Music output.",
    runDir,
    idea: options.idea,
    brief: plan.brief,
    draft,
    judgement: judged.judgement,
    summary: summary.text,
  };
  await writeJsonAtomic(path.join(runDir, "demo-result.json"), result);
  return result;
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
