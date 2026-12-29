import assert from "node:assert/strict";
import test from "node:test";
import { PluginBridge } from "../src/bridges/plugin.ts";
import { UnsupportedCapabilityError } from "../src/core/errors.ts";

test("PluginBridge has no hidden subscription model path", async () => {
  const bridge = new PluginBridge();
  assert.ok(Object.values(bridge.capabilities()).every((value) => value === false));
  await assert.rejects(
    bridge.plan({ idea: "lo-fi", workDir: "." }),
    UnsupportedCapabilityError,
  );
  await assert.rejects(
    bridge.generateMusic({ brief: {} as never, round: 1, outputPath: "out.wav", workDir: "." }),
    /no supported subscription model-call interface/u,
  );
});
