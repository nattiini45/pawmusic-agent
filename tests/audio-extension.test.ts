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

test("audio extension appends multiple audio inputs in the supplied order", () => {
  let handler: ((event: { payload: unknown }) => unknown) | undefined;
  createAudioExtension({
    items: [
      { audioData: "T1JFU0lOQUw=", mimeType: "audio/wav" },
      { audioData: "UkVDT05TVFJVQ1RJT04=", mimeType: "audio/wav" },
    ],
  })({
    on(_event, callback) {
      handler = callback;
    },
  });
  const payload = { messages: [{ role: "user", content: [{ type: "text", text: "compare original then reconstruction" }] }] };
  handler!({ payload });
  assert.deepEqual(payload.messages[0]?.content, [
    { type: "text", text: "compare original then reconstruction" },
    { type: "input_audio", input_audio: { data: "data:audio/wav;base64,T1JFU0lOQUw=" } },
    { type: "input_audio", input_audio: { data: "data:audio/wav;base64,UkVDT05TVFJVQ1RJT04=" } },
  ]);
});
