import { spawn } from "node:child_process";

const SENSITIVE_NAME = /(?:API_?KEY|ACCESS_?KEY|PRIVATE_?KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|AUTH)/iu;

export function childEnvironment(extra = {}) {
  const merged = { ...process.env, ...extra };
  return Object.fromEntries(Object.entries(merged).filter(([name, value]) => (
    value !== undefined && !SENSITIVE_NAME.test(name)
  )));
}

export function spawnSanitized(command, args, options = {}) {
  const { env, ...rest } = options;
  return spawn(command, args, { ...rest, env: childEnvironment(env) });
}

export function waitForSuccessfulLaunch(child, timeoutMs = 5000, graceMs = 750) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      clearTimeout(grace);
      child.off("spawn", onSpawn);
      child.off("error", onError);
      child.off("close", onClose);
      resolve(value);
    };
    const onSpawn = () => {
      grace = setTimeout(() => finish(true), graceMs);
    };
    const onError = () => finish(false);
    const onClose = (code) => finish(code === 0);
    const timeout = setTimeout(() => finish(false), timeoutMs);
    let grace = null;
    child.once("spawn", onSpawn);
    child.once("error", onError);
    child.once("close", onClose);
  });
}
