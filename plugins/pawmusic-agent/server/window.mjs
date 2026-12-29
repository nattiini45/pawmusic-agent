import { access } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSanitized, waitForSuccessfulLaunch } from "./process.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));

async function isFile(filePath) {
  try { await access(filePath); return true; } catch { return false; }
}

function runPositioner(script, title) {
  return new Promise((resolve) => {
    const child = spawnSanitized("powershell.exe", [
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      script,
      "-Title",
      title,
      "-Width",
      "560",
      "-Height",
      "920",
    ], { stdio: ["ignore", "ignore", "ignore"], windowsHide: true });
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => { child.kill(); finish(false); }, 20_000);
    child.once("error", () => finish(false));
    child.once("close", (code) => finish(code === 0));
  });
}

export async function findPawmusicBrowser() {
  if (process.env.PAWMUSIC_BROWSER?.trim()) return process.env.PAWMUSIC_BROWSER.trim();
  if (process.platform === "win32") {
    const roots = [
      process.env.PROGRAMFILES,
      process.env["PROGRAMFILES(X86)"],
      process.env.LOCALAPPDATA,
    ].filter(Boolean);
    const candidates = roots.flatMap((root) => [
      path.join(root, "Microsoft", "Edge", "Application", "msedge.exe"),
      path.join(root, "Google", "Chrome", "Application", "chrome.exe"),
    ]);
    for (const candidate of candidates) if (await isFile(candidate)) return candidate;
    return null;
  }
  if (process.platform === "darwin") {
    for (const candidate of [
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
    ]) if (await isFile(candidate)) return candidate;
    return null;
  }
  for (const candidate of ["google-chrome", "chromium", "chromium-browser", "microsoft-edge"]) {
    if (await isFile(candidate)) return candidate;
  }
  return null;
}

export async function openPawmusicCompanion(url, options = {}) {
  const title = options.title ?? "Pawmusic Live";
  const browser = await findPawmusicBrowser();
  if (!browser) {
    const command = process.platform === "win32" ? "cmd.exe" : process.platform === "darwin" ? "open" : "xdg-open";
    const args = process.platform === "win32" ? ["/c", "start", "", url] : [url];
    const child = spawnSanitized(command, args, { detached: true, stdio: "ignore", windowsHide: true });
    const launched = await waitForSuccessfulLaunch(child);
    child.unref();
    return { launched, verified: false, browser: "default", positioned: false };
  }
  const profileDir = path.join(os.tmpdir(), "pawmusic-live-profile");
  const args = [
    `--app=${url}`,
    "--window-size=560,920",
    "--no-first-run",
    "--no-default-browser-check",
    `--user-data-dir=${profileDir}`,
  ];
  const child = spawnSanitized(browser, args, { detached: true, stdio: "ignore", windowsHide: true });
  const launched = await waitForSuccessfulLaunch(child);
  child.unref();
  if (!launched) return { launched: false, verified: false, browser, positioned: false };
  const positioned = process.platform === "win32"
    ? await runPositioner(path.join(here, "position-window.ps1"), title)
    : false;
  return { launched, verified: positioned, browser, positioned };
}
