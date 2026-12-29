import assert from "node:assert/strict";
import test from "node:test";
import { redactSecrets } from "../src/core/redaction.ts";

test("secret redaction removes configured and key-shaped values", () => {
  const fakeSk = ["sk", "test", "1234567890abcdef"].join("-");
  const redacted = redactSecrets(
    `configured=step-secret-1234567890 Bearer abc.def ${fakeSk}`,
    "step-secret-1234567890",
  );
  assert.doesNotMatch(redacted, /step-secret-1234567890/u);
  assert.doesNotMatch(redacted, /abc\.def/u);
  assert.doesNotMatch(redacted, new RegExp(fakeSk, "u"));
  assert.match(redacted, /\[redacted\]/u);
});
