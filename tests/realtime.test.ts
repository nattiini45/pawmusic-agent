import assert from "node:assert/strict";
import test from "node:test";
import { CliBridge } from "../src/bridges/cli.ts";
import { PluginBridge } from "../src/bridges/plugin.ts";
import { ReplayBridge } from "../src/bridges/replay.ts";
import { StepPlanBridge } from "../src/bridges/step-plan.ts";
import type { StepCodeBridge } from "../src/core/bridge.ts";

const bridges: StepCodeBridge[] = [new CliBridge(), new PluginBridge(), new ReplayBridge(), new StepPlanBridge()];

test("realtime remains explicitly unsupported on every bridge", () => {
  for (const bridge of bridges) {
    assert.equal(bridge.capabilities().realtime, false, `${bridge.kind} must not claim realtime support`);
  }
});
