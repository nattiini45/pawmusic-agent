import { readdir, readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";

const SKIP_DIRS = new Set([".git", "node_modules", "dist", ".paw_cache", "renders"]);
const RUN_ROOTS = ["runs", ".pawstack/audio-pilot"];
const MAX_RUN_ROOTS = 200;

function isInside(parent, candidate) {
  const relative = path.relative(path.resolve(parent), path.resolve(candidate));
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

async function ensureInsideWorkspace(workspaceDir, candidate) {
  const resolved = path.resolve(workspaceDir, candidate);
  let canonicalRoot;
  let canonicalCandidate;
  try {
    [canonicalRoot, canonicalCandidate] = await Promise.all([realpath(workspaceDir), realpath(resolved)]);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  if (canonicalRoot && canonicalCandidate) {
    if (!isInside(canonicalRoot, canonicalCandidate)) throw new Error("Run artifact is outside the workspace.");
  } else if (!isInside(workspaceDir, resolved)) {
    throw new Error("Run artifact is outside the workspace.");
  }
  return resolved;
}

function artifactPath(workspaceDir, value) {
  if (!value) return null;
  return path.isAbsolute(value) ? path.resolve(value) : path.resolve(workspaceDir, value);
}

async function exists(filePath) {
  try { return (await stat(filePath)).isFile(); } catch { return false; }
}

async function isNonEmptyFile(filePath) {
  try {
    const info = await stat(filePath);
    return info.isFile() && info.size > 0;
  } catch {
    return false;
  }
}

async function hasCompletePawmusicProject(projectDir) {
  return isNonEmptyFile(path.join(projectDir, "song.json"))
    && isNonEmptyFile(path.join(projectDir, "memory.md"))
    && isNonEmptyFile(path.join(projectDir, "pawmusic-agent.json"));
}

async function hasCompleteRender(renderPath) {
  if (!renderPath) return false;
  const receiptPath = path.join(path.dirname(renderPath), "render_receipt.json");
  return isNonEmptyFile(renderPath) && isNonEmptyFile(receiptPath);
}

async function isDirectory(dirPath) {
  try { return (await stat(dirPath)).isDirectory(); } catch { return false; }
}

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}

async function readText(filePath) {
  return readFile(filePath, "utf8");
}

async function mtime(filePath) {
  try { return (await stat(filePath)).mtimeMs; } catch { return 0; }
}

async function maxMtime(filePaths) {
  const values = await Promise.all(filePaths.map((filePath) => mtime(filePath)));
  return Math.max(0, ...values);
}

function roundNumber(name) {
  const match = /^round-(\d+)$/u.exec(name);
  return match ? Number(match[1]) : null;
}

function scoreEntries(scores) {
  return Object.entries(scores ?? {}).map(([name, value]) => ({ name, value }));
}

function isSatisfied(scores) {
  const values = Object.values(scores ?? {}).map(Number).filter(Number.isFinite);
  if (values.length === 0) return false;
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  return average >= 8 && Math.min(...values) >= 7;
}

function emptyState(workspaceDir) {
  return {
    schema_version: 1,
    updated_at: null,
    workspace_dir: path.resolve(workspaceDir),
    error: null,
    run: null,
    midi: null,
    audio: { original: null, reconstruction: null },
  };
}

async function collectRunRoots(workspaceDir) {
  const roots = new Map();
  let visited = 0;
  const note = async (root, filePath) => {
    visited += 1;
    if (visited > 2000 || roots.size >= MAX_RUN_ROOTS) return;
    const stamp = await mtime(filePath);
    roots.set(root, Math.max(roots.get(root) ?? 0, stamp));
  };
  const walk = async (dir, depth = 0) => {
    if (depth > 7 || visited > 2000 || roots.size >= MAX_RUN_ROOTS) return;
    let entries;
    try { entries = await readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (visited > 2000 || roots.size >= MAX_RUN_ROOTS) return;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) await walk(full, depth + 1);
        continue;
      }
      if (!entry.isFile()) continue;
      const parent = dir;
      const parentName = path.basename(parent);
      const grand = path.dirname(parent);
      const grandName = path.basename(grand);
      if (entry.name === "input.json" || /^brief-round-\d+\.json$/u.test(entry.name)) {
        await note(parent, full);
      } else if (entry.name === "result.json") {
        if (parentName === "midi-recreation") {
          await note(path.dirname(parent), full);
        } else if (roundNumber(parentName) !== null) {
          if (grandName === "midi-recreation") {
            await note(path.dirname(grand), full);
          } else {
            await note(path.dirname(parent), full);
          }
        } else {
          await note(parent, full);
        }
      } else if (entry.name === "analysis.json" && parentName === "midi-recreation") {
        await note(path.dirname(parent), full);
      } else if (["draft.json", "judgement.json", "summary.txt", "speech.json", "arrangement.json"].includes(entry.name) && roundNumber(parentName) !== null) {
        if (grandName === "midi-recreation") await note(path.dirname(grand), full);
        else await note(path.dirname(parent), full);
      }
    }
  };
  for (const relative of RUN_ROOTS) await walk(path.join(workspaceDir, relative));
  return [...roots.entries()]
    .map(([root, updatedAt]) => ({ root, updatedAt }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function discoverLatestRunRoot(workspaceDir) {
  return (await collectRunRoots(workspaceDir))[0]?.root;
}

export async function discoverLatestRun(workspaceDir) {
  const root = await discoverLatestRunRoot(workspaceDir);
  return root ? path.join(root, "result.json") : undefined;
}

async function resolveRunRoot(workspaceDir, runDir) {
  if (!runDir) return discoverLatestRunRoot(workspaceDir);
  const resolved = await ensureInsideWorkspace(workspaceDir, runDir);
  const info = await stat(resolved).catch(() => null);
  if (info?.isFile() || resolved.toLowerCase().endsWith(".json")) {
    const parent = path.dirname(resolved);
    const parentName = path.basename(parent);
    if (roundNumber(parentName) !== null) {
      const grand = path.dirname(parent);
      return path.basename(grand) === "midi-recreation" ? path.dirname(grand) : grand;
    }
    if (parentName === "midi-recreation") return path.dirname(parent);
    return parent;
  }
  return resolved;
}

export async function resolveRunResult(workspaceDir, runDir) {
  const root = await resolveRunRoot(workspaceDir, runDir);
  return root ? path.join(root, "result.json") : undefined;
}

function partialRoundStatus(round) {
  if (round.summary || round.speech) return "summarizing";
  if (round.judgement) return "summarizing";
  if (round.draft) return "judging";
  if (round.brief) return "drafting";
  return "planning";
}

function publicRound(round, hasResult) {
  return {
    round: round.round,
    scores: scoreEntries(round.judgement?.scores),
    satisfied: Boolean(round.satisfied),
    summary: round.summary ?? "",
    fixes: round.judgement?.top3Fixes ?? [],
    hasDraft: Boolean(round.draft),
    status: hasResult ? "complete" : partialRoundStatus(round),
  };
}

function mergeRound(existing, artifact) {
  if (!existing) return artifact;
  const round = {
    ...existing.round,
    ...artifact.round,
    brief: artifact.round.brief ?? existing.round.brief,
    draft: artifact.round.draft ?? existing.round.draft,
    judgement: artifact.round.judgement ?? existing.round.judgement,
    summary: artifact.round.summary || existing.round.summary,
    speech: artifact.round.speech ?? existing.round.speech,
    arrangement: artifact.round.arrangement ?? existing.round.arrangement,
    projectDir: artifact.round.projectDir ?? existing.round.projectDir,
    renderPath: artifact.round.renderPath ?? existing.round.renderPath,
    satisfied: artifact.round.satisfied ?? existing.round.satisfied,
  };
  return {
    round,
    resultPath: existing.resultPath ?? artifact.resultPath,
    updatedAt: Math.max(existing.updatedAt, artifact.updatedAt),
    partial: existing.partial && artifact.partial,
  };
}

async function readMusicRound(root, number) {
  const roundDir = path.join(root, `round-${number}`);
  const resultPath = path.join(roundDir, "result.json");
  const briefPath = path.join(root, `brief-round-${number}.json`);
  const draftPath = path.join(roundDir, "draft.json");
  const judgementPath = path.join(roundDir, "judgement.json");
  const summaryPath = path.join(roundDir, "summary.txt");
  const speechPath = path.join(roundDir, "speech.json");
  const files = [resultPath, briefPath, draftPath, judgementPath, summaryPath, speechPath];
  const updatedAt = await maxMtime(files);
  if (await exists(resultPath)) {
    const round = await readJson(resultPath);
    return { round: { ...round, round: round.round ?? number }, resultPath, updatedAt, partial: false };
  }
  const [brief, draft, judgement, summary, speech] = await Promise.all([
    (await exists(briefPath)) ? readJson(briefPath) : null,
    (await exists(draftPath)) ? readJson(draftPath) : null,
    (await exists(judgementPath)) ? readJson(judgementPath) : null,
    (await exists(summaryPath)) ? readText(summaryPath) : "",
    (await exists(speechPath)) ? readJson(speechPath) : null,
  ]);
  if (!brief && !draft && !judgement && !summary && !speech) return null;
  return {
    round: {
      round: number,
      brief,
      draft,
      judgement,
      summary: summary.trim(),
      speech,
      satisfied: judgement ? isSatisfied(judgement.scores) : false,
    },
    resultPath: null,
    updatedAt,
    partial: true,
  };
}

async function roundDirectories(root) {
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  return entries
    .filter((entry) => entry.isDirectory() && roundNumber(entry.name) !== null)
    .map((entry) => roundNumber(entry.name))
    .sort((a, b) => a - b);
}

async function briefRoundNumbers(root) {
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => /^brief-round-(\d+)\.json$/u.exec(entry.name)?.[1])
    .filter(Boolean)
    .map(Number)
    .sort((a, b) => a - b);
}

async function buildRunState(workspaceDir, root) {
  const safeRoot = await ensureInsideWorkspace(workspaceDir, root);
  const resultPath = path.join(safeRoot, "result.json");
  const hasRunResult = await exists(resultPath);
  const run = hasRunResult ? await readJson(resultPath) : null;
  if (run && !Array.isArray(run.rounds)) throw new Error("Run result does not contain a rounds array.");
  const rounds = new Map();
  for (const round of run?.rounds ?? []) {
    if (Number.isInteger(round?.round)) rounds.set(round.round, { round, resultPath, updatedAt: await mtime(resultPath), partial: false });
  }
  const numbers = new Set([...rounds.keys(), ...await roundDirectories(safeRoot), ...await briefRoundNumbers(safeRoot)]);
  for (const number of [...numbers].sort((a, b) => a - b)) {
    const artifact = await readMusicRound(safeRoot, number);
    if (artifact) rounds.set(number, mergeRound(rounds.get(number), artifact));
  }
  const ordered = [...rounds.values()].sort((a, b) => a.round.round - b.round.round);
  const latest = ordered.at(-1)?.round;
  const finalBrief = run?.finalBrief ?? latest?.brief ?? null;
  const finalJudgement = run?.finalJudgement ?? latest?.judgement ?? null;
  const nextBriefPath = latest ? path.join(safeRoot, `brief-round-${latest.round + 1}.json`) : null;
  const fallbackProject = path.join(safeRoot, "pawmusic");
  const projectValue = run?.project?.projectDir ?? run?.projectDir ?? fallbackProject;
  const candidateProjectDir = await ensureInsideWorkspace(workspaceDir, artifactPath(workspaceDir, projectValue));
  const projectDir = await hasCompletePawmusicProject(candidateProjectDir) ? candidateProjectDir : null;
  let status = "complete";
  if (run) {
    status = projectDir ? "complete" : "exporting";
  } else {
    if (!latest) status = await exists(path.join(safeRoot, "brief-round-1.json")) ? "drafting" : "planning";
    else if (!ordered.at(-1).partial) status = nextBriefPath && await exists(nextBriefPath) ? "revising" : "between-rounds";
    else status = partialRoundStatus(latest);
  }
  const draft = latest?.draft ?? null;
  const relevantFiles = [
    resultPath,
    path.join(safeRoot, "input.json"),
    ...(finalBrief ? [path.join(safeRoot, `brief-round-${latest?.round ?? 1}.json`)] : []),
    ...ordered.map((entry) => entry.resultPath).filter(Boolean),
  ];
  return {
    dir: safeRoot,
    resultPath: hasRunResult ? resultPath : ordered.findLast((entry) => entry.resultPath)?.resultPath ?? null,
    title: finalBrief?.title ?? "Pawmusic run",
    genre: finalBrief?.genre ?? "",
    mood: finalBrief?.mood ?? "",
    bpm: finalBrief?.bpm ?? null,
    key: finalBrief?.key ?? "",
    durationSeconds: finalBrief?.durationSeconds ?? null,
    bridge: run?.bridge ?? (draft?.source === "demo" ? "replay" : draft?.source === "live" ? "step-plan" : "unknown"),
    notice: run?.notice ?? "",
    status,
    activeRound: latest?.round ?? (status === "drafting" ? 1 : null),
    rounds: ordered.map((entry) => publicRound(entry.round, !entry.partial)),
    finalScores: scoreEntries(finalJudgement?.scores),
    satisfied: Boolean(run?.satisfied ?? latest?.satisfied),
    projectDir,
    draft: draft ? {
      audioPath: draft.audioPath ? await ensureInsideWorkspace(workspaceDir, artifactPath(workspaceDir, draft.audioPath)) : null,
      source: draft.source ?? "unknown",
      model: draft.model ?? "unknown",
      round: draft.round ?? latest?.round ?? null,
    } : null,
    updatedAt: new Date(await maxMtime(relevantFiles)).toISOString(),
  };
}

function publicMidiRound(round, hasResult) {
  return {
    round: round.round,
    scores: scoreEntries(round.judgement?.scores),
    satisfied: Boolean(round.satisfied),
    fixes: round.judgement?.top3Fixes ?? [],
    projectDir: round.projectDir,
    renderPath: round.renderPath,
    status: hasResult ? "complete" : round.judgement ? "judging" : round.renderPath ? "judging" : round.projectDir ? "rendering" : "planning",
    tracks: (round.arrangement?.tracks ?? []).map((track) => ({
      id: track.id,
      name: track.name,
      role: track.role,
      instrument: track.instrument,
      channel: track.channel,
      gainDb: track.gainDb,
      pan: track.pan,
      noteCount: track.notes?.length ?? 0,
    })),
  };
}

async function readMidiRound(workspaceDir, root, number) {
  const roundDir = path.join(root, `round-${number}`);
  const resultPath = path.join(roundDir, "result.json");
  const arrangementPath = path.join(roundDir, "arrangement.json");
  const judgementPath = path.join(roundDir, "judgement.json");
  const projectValue = path.join(roundDir, "pawmusic");
  const renderValue = path.join(projectValue, "renders", "midi", "master.wav");
  const receiptValue = path.join(projectValue, "renders", "midi", "render_receipt.json");
  const files = [resultPath, arrangementPath, judgementPath, renderValue, receiptValue];
  const updatedAt = await maxMtime(files);
  if (await exists(resultPath)) {
    const raw = await readJson(resultPath);
    const projectDir = raw.projectDir ? await ensureInsideWorkspace(workspaceDir, artifactPath(workspaceDir, raw.projectDir)) : undefined;
    const renderPath = raw.renderPath ? await ensureInsideWorkspace(workspaceDir, artifactPath(workspaceDir, raw.renderPath)) : undefined;
    if (renderPath && !await hasCompleteRender(renderPath)) throw new Error("MIDI result render is incomplete.");
    const round = {
      ...raw,
      round: raw.round ?? number,
      projectDir,
      renderPath,
    };
    return { round, resultPath, updatedAt, partial: false };
  }
  const [arrangement, judgement] = await Promise.all([
    (await exists(arrangementPath)) ? readJson(arrangementPath) : null,
    (await exists(judgementPath)) ? readJson(judgementPath) : null,
  ]);
  const hasProject = await isDirectory(projectValue);
  const hasRender = await isNonEmptyFile(renderValue) && await isNonEmptyFile(receiptValue);
  if (!arrangement && !judgement && !hasProject && !hasRender) return null;
  return {
    round: {
      round: number,
      arrangement,
      judgement,
      satisfied: judgement ? isSatisfied(judgement.scores) : false,
      projectDir: hasProject ? await ensureInsideWorkspace(workspaceDir, projectValue) : undefined,
      renderPath: hasRender ? await ensureInsideWorkspace(workspaceDir, renderValue) : undefined,
    },
    resultPath: null,
    updatedAt,
    partial: true,
  };
}

async function buildMidiState(workspaceDir, runRoot, runBridge) {
  const root = path.join(runRoot, "midi-recreation");
  if (!(await isDirectory(root))) return null;
  const safeRoot = await ensureInsideWorkspace(workspaceDir, root);
  const resultPath = path.join(safeRoot, "result.json");
  const hasResult = await exists(resultPath);
  const result = hasResult ? await readJson(resultPath) : null;
  if (result && !Array.isArray(result.rounds)) throw new Error("MIDI recreation result does not contain a rounds array.");
  const rounds = new Map();
  for (const round of result?.rounds ?? []) {
    if (!Number.isInteger(round?.round)) continue;
    const projectDir = round.projectDir ? await ensureInsideWorkspace(workspaceDir, artifactPath(workspaceDir, round.projectDir)) : undefined;
    const renderPath = round.renderPath ? await ensureInsideWorkspace(workspaceDir, artifactPath(workspaceDir, round.renderPath)) : undefined;
    if (renderPath && !await hasCompleteRender(renderPath)) throw new Error("MIDI result render is incomplete.");
    rounds.set(round.round, { round: { ...round, projectDir, renderPath }, resultPath, updatedAt: await mtime(resultPath), partial: false });
  }
  const numbers = new Set([...rounds.keys(), ...await roundDirectories(safeRoot)]);
  for (const number of [...numbers].sort((a, b) => a - b)) {
    const artifact = await readMidiRound(workspaceDir, safeRoot, number);
    if (artifact) rounds.set(number, mergeRound(rounds.get(number), artifact));
  }
  const ordered = [...rounds.values()].sort((a, b) => a.round.round - b.round.round);
  const latest = ordered.at(-1)?.round;
  const finalJudgement = result?.finalJudgement ?? latest?.judgement ?? null;
  const projectValue = result?.projectDir ?? latest?.projectDir;
  const renderValue = result?.renderPath ?? latest?.renderPath;
  const projectDir = projectValue ? await ensureInsideWorkspace(workspaceDir, artifactPath(workspaceDir, projectValue)) : null;
  const renderPath = renderValue ? await ensureInsideWorkspace(workspaceDir, artifactPath(workspaceDir, renderValue)) : null;
  if (renderPath && !await hasCompleteRender(renderPath)) throw new Error("MIDI result render is incomplete.");
  let status = "complete";
  if (!result) {
    if (!latest) status = await exists(path.join(safeRoot, "analysis.json")) ? "planning" : "analyzing";
    else if (!ordered.at(-1).partial) status = "between-rounds";
    else status = latest.judgement || latest.renderPath ? "judging" : latest.projectDir ? "rendering" : "planning";
  }
  const relevantFiles = [
    resultPath,
    path.join(safeRoot, "analysis.json"),
    ...ordered.map((entry) => entry.resultPath).filter(Boolean),
    ...(renderPath ? [renderPath] : []),
  ];
  return {
    bridge: result?.bridge ?? (runBridge && runBridge !== "unknown" ? runBridge : "unknown"),
    notice: result?.notice ?? "",
    satisfied: Boolean(result?.satisfied ?? latest?.satisfied),
    status,
    activeRound: latest?.round ?? 1,
    rounds: ordered.map((entry) => publicMidiRound(entry.round, !entry.partial)),
    finalScores: scoreEntries(finalJudgement?.scores),
    fixes: finalJudgement?.top3Fixes ?? [],
    projectDir,
    renderPath,
    analysis: result?.analysis ?? (await exists(path.join(safeRoot, "analysis.json")) ? await readJson(path.join(safeRoot, "analysis.json")) : null),
    updatedAt: new Date(await maxMtime(relevantFiles)).toISOString(),
  };
}

async function audioAsset(workspaceDir, filePath, url, extra = {}) {
  const safePath = await ensureInsideWorkspace(workspaceDir, filePath);
  return { path: safePath, url, version: await mtime(safePath), ...extra };
}

export async function buildPawmusicState(workspaceDir, runDir) {
  const root = await resolveRunRoot(workspaceDir, runDir);
  if (!root) return emptyState(workspaceDir);
  if (runDir && !(await isDirectory(root))) throw new Error(`Selected run directory does not exist: ${root}`);
  if (!(await isDirectory(root))) return emptyState(workspaceDir);
  const run = await buildRunState(workspaceDir, root);
  const midi = await buildMidiState(workspaceDir, root, run.bridge);
  const original = run.draft?.audioPath
    ? await audioAsset(workspaceDir, run.draft.audioPath, "/api/audio/original", {
        source: run.draft.source,
        model: run.draft.model,
        round: run.draft.round,
      })
    : null;
  const reconstruction = midi?.renderPath
    ? await audioAsset(workspaceDir, midi.renderPath, "/api/audio/reconstruction", { round: midi.activeRound })
    : null;
  return {
    schema_version: 1,
    updated_at: new Date(Math.max(Date.parse(run.updatedAt), Date.parse(midi?.updatedAt ?? "1970-01-01"))).toISOString(),
    workspace_dir: path.resolve(workspaceDir),
    error: null,
    run,
    midi,
    audio: { original, reconstruction },
  };
}
