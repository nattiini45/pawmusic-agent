import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { CliBridge } from "../src/bridges/cli.ts";
import { StepPlanAudioClient } from "../src/bridges/step-plan-audio.ts";
import { StepPlanBridge } from "../src/bridges/step-plan.ts";
import type { PlanRequest } from "../src/core/bridge.ts";
import type { PlanResult, SongBrief } from "../src/core/types.ts";

const brief: SongBrief = {
  title: "Rain",
  genre: "lo-fi",
  mood: "sad",
  bpm: 80,
  key: "A minor",
  instrumentation: ["keys"],
  structure: [{ name: "intro", direction: "sparse" }],
  durationSeconds: 30,
};

class StubCliBridge extends CliBridge {
  planCalls = 0;

  override async plan(request: PlanRequest): Promise<PlanResult> {
    this.planCalls += 1;
    return {
      brief,
      transcript: {
        model: "step-5",
        latencyMs: 1,
        prompt: request.idea,
        response: JSON.stringify(brief),
        rawEvents: [],
      },
    };
  }
}

test("StepPlanBridge combines Step Code chat with live Step Plan audio", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "pawmusic-bridge-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const outputPath = path.join(root, "summary.wav");
  const audio = new StepPlanAudioClient({
    env: { STEP_API_KEY: ["sk", "test-step-plan-key-1234567890"].join("-") },
    fetch: async () => new Response(Buffer.from("speech"), { status: 200 }),
  });
  const bridge = new StepPlanBridge({ cli: new StubCliBridge(), audio });

  assert.deepEqual(bridge.capabilities(), {
    plan: true,
    revise: true,
    transcribe: true,
    judgeAudio: true,
    summarize: true,
    generateMusic: true,
    synthesizeSpeech: true,
    realtime: false,
  });
  const plan = await bridge.plan({ idea: "rain", workDir: root });
  assert.equal(plan.brief.title, "Rain");
  assert.equal(plan.transcript.prompt, "rain");
  const speech = await bridge.synthesizeSpeech({ text: "summary", outputPath, workDir: root });
  assert.equal(await readFile(speech.audioPath, "utf8"), "speech");
});

test("StepPlanBridge rejects a missing key before calling Step 5", async () => {
  const cli = new StubCliBridge();
  const audio = new StepPlanAudioClient({ env: {} });
  const bridge = new StepPlanBridge({ cli, audio });
  await assert.rejects(bridge.plan({ idea: "rain", workDir: "." }), /STEP_API_KEY/u);
  assert.equal(cli.planCalls, 0);
});
