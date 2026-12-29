import assert from "node:assert/strict";
import test from "node:test";
import { createAudioExtension } from "../src/bridges/stepcode-audio-extension.ts";

test("audio extension appends input_audio to the last user message", () => {
  let handler: ((event: { payload: unknown }) => unknown) | undefined;
  createAudioExtension({ audioData: "AA==", mimeType: "audio/wav" })({
    on(_event, callback) {
      handler = callback;
    },
  });
  const payload = {
    messages: [
      { role: "user", content: "old" },
      { role: "assistant", content: "reply" },
      { role: "user", content: [{ type: "text", text: "judge this" }] },
    ],
  };
  handler!({ payload });
  assert.deepEqual(payload.messages[2]?.content, [
    { type: "text", text: "judge this" },
    { type: "input_audio", input_audio: { data: "data:audio/wav;base64,AA==" } },
  ]);
  assert.equal(payload.messages[0]?.content, "old");
});

test("audio extension leaves payloads unchanged without audio or user messages", () => {
  let handler: ((event: { payload: unknown }) => unknown) | undefined;
  createAudioExtension({})({
    on(_event, callback) {
      handler = callback;
    },
  });
  const payload = { messages: [{ role: "user", content: "hello" }] };
  assert.equal(handler!({ payload }), undefined);
  assert.equal(payload.messages[0]?.content, "hello");
  assert.equal(handler!({ payload: {} }), undefined);
});
