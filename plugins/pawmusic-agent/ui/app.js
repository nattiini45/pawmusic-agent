import { derivePipelineStages } from "./pipeline.js";

const byId = (id) => document.getElementById(id);
const elements = {
  connection: byId("connection"),
  runTitle: byId("run-title"),
  runMeta: byId("run-meta"),
  pipeline: [...document.querySelectorAll("[data-stage]")],
  errorBanner: byId("error-banner"),
  errorTitle: byId("error-title"),
  errorMessage: byId("error-message"),
  loadingState: byId("loading-state"),
  errorState: byId("error-state"),
  errorStateMessage: byId("error-state-message"),
  retryButton: byId("retry-button"),
  emptyState: byId("empty-state"),
  emptyRefreshButton: byId("empty-refresh-button"),
  liveContent: byId("live-content"),
  main: byId("main"),
  audioNote: byId("audio-note"),
  originalSource: byId("original-source"),
  reconstructionRound: byId("reconstruction-round"),
  roundCount: byId("round-count"),
  roundsList: byId("rounds-list"),
  midiSection: byId("midi-section"),
  midiNote: byId("midi-note"),
  midiStatus: byId("midi-status"),
  midiScores: byId("midi-scores"),
  trackCount: byId("track-count"),
  trackList: byId("track-list"),
  midiFixes: byId("midi-fixes"),
  pathList: byId("path-list"),
  workspacePath: byId("workspace-path"),
  openProject: byId("open-project"),
  openProjectLabel: byId("open-project-label"),
  refreshButton: byId("refresh-button"),
  toast: byId("toast"),
};

const trackColors = ["#2457d6", "#1f6b4f", "#b45309", "#7c3aed", "#0f7490", "#be365f"];
const audioPlayers = new Map();
let currentState = null;
let eventSource = null;
let toastTimer = null;
let eventState = "connecting";
let currentRevision = -1;

function makeElement(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = String(text);
  return node;
}

function clearElement(node) {
  node.replaceChildren();
}

function formatScore(value) {
  if (typeof value === "number" && Number.isFinite(value)) return Number.isInteger(value) ? String(value) : value.toFixed(1);
  return value === undefined || value === null || value === "" ? "—" : String(value);
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function humanize(value) {
  return String(value ?? "")
    .replace(/([a-z0-9])([A-Z])/gu, "$1 $2")
    .replace(/[_-]+/gu, " ")
    .trim()
    .replace(/\b\w/gu, (letter) => letter.toUpperCase());
}

function bridgeLabel(value) {
  if (value === "cli") return "Step Code CLI";
  if (value === "step-plan") return "Step Plan";
  if (value === "replay") return "Quota-free replay";
  return humanize(value || "unknown");
}

function setConnection(state, message) {
  elements.connection.dataset.state = state;
  elements.connection.textContent = message;
}

function showToast(message) {
  window.clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.hidden = false;
  toastTimer = window.setTimeout(() => { elements.toast.hidden = true; }, 3200);
}

function setError(message, title = "Live state needs attention") {
  elements.errorBanner.hidden = !message;
  elements.errorTitle.textContent = title;
  elements.errorMessage.textContent = message ?? "";
}

function setViewState(state) {
  elements.main.dataset.state = state;
  elements.main.setAttribute("aria-busy", state === "loading" ? "true" : "false");
}

function scoreChips(scores) {
  const row = makeElement("div", "score-row");
  for (const score of scores ?? []) {
    const chip = makeElement("span", "score-chip", humanize(score.name));
    chip.append(makeElement("strong", "", formatScore(score.value)));
    row.append(chip);
  }
  return row;
}

function renderPipeline(state) {
  const stages = derivePipelineStages(state);
  for (const item of elements.pipeline) {
    const stage = item.dataset.stage;
    const stageState = stages[stage] ?? "pending";
    item.dataset.state = stageState;
    const label = item.querySelector("span:not(.stage-marker):not(.sr-only)")?.textContent ?? stage;
    const stateLabel = stageState === "complete" ? "Complete" : stageState === "active" ? "In progress" : "Pending";
    item.querySelector("[data-stage-state]").textContent = stateLabel;
    item.setAttribute("aria-label", `${label}: ${stateLabel}`);
    if (stageState === "active") item.setAttribute("aria-current", "step");
    else item.removeAttribute("aria-current");
  }
}

function renderHeader(state) {
  const run = state?.run;
  elements.runTitle.textContent = run?.title || "Waiting for a Pawmusic run";
  if (!run) {
    elements.runMeta.textContent = "Start the Pawmusic Agent skill to open a live session.";
    return;
  }
  const meta = [
    run.genre,
    run.mood,
    run.bpm ? `${run.bpm} BPM` : "",
    run.key,
    run.durationSeconds ? `${run.durationSeconds}s` : "",
    bridgeLabel(run.bridge),
    run.status && run.status !== "complete" ? humanize(run.status) : "",
  ].filter(Boolean);
  elements.runMeta.textContent = meta.join(" / ") || "Pawmusic run in progress";
}

function initAudioPlayers() {
  for (const root of document.querySelectorAll("[data-audio-player]")) {
    const kind = root.dataset.audioPlayer;
    const audio = document.createElement("audio");
    audio.preload = "metadata";
    audio.hidden = true;
    audio.setAttribute("playsinline", "");
    root.append(audio);
    const player = {
      root,
      audio,
      kind,
      button: root.querySelector(".play-button"),
      seek: root.querySelector(".seek"),
      time: root.querySelector(".time"),
      error: root.querySelector(".audio-error"),
      url: null,
      path: null,
      version: null,
    };
    const updateTimes = () => {
      const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
      const current = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
      player.time.textContent = `${formatTime(current)} / ${formatTime(duration)}`;
      player.seek.value = duration > 0 ? String(Math.round((current / duration) * 1000)) : "0";
    };
    const updatePlayState = () => {
      const playing = !audio.paused && !audio.ended;
      player.button.setAttribute("aria-label", `${playing ? "Pause" : "Play"} ${kind === "original" ? "original draft" : "MIDI reconstruction"}`);
      player.button.querySelector("use").setAttribute("href", playing ? "#icon-pause" : "#icon-play");
    };
    player.button.addEventListener("click", async () => {
      if (audio.paused) await audio.play().catch(() => { player.error.textContent = "Audio could not play. Refresh after the render finishes."; player.error.hidden = false; });
      else audio.pause();
    });
    player.seek.addEventListener("input", () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) audio.currentTime = (Number(player.seek.value) / 1000) * audio.duration;
    });
    audio.addEventListener("loadedmetadata", updateTimes);
    audio.addEventListener("durationchange", updateTimes);
    audio.addEventListener("timeupdate", updateTimes);
    audio.addEventListener("play", updatePlayState);
    audio.addEventListener("pause", updatePlayState);
    audio.addEventListener("ended", updatePlayState);
    audio.addEventListener("error", () => {
      player.error.textContent = "Audio is unavailable. Refresh after the file is written.";
      player.error.hidden = false;
      player.button.disabled = true;
      player.seek.disabled = true;
    });
    audioPlayers.set(kind, player);
  }
}

function syncAudioPlayer(kind, payload) {
  const player = audioPlayers.get(kind);
  if (!player) return;
  player.root.hidden = !payload?.url;
  if (!payload?.url) {
    player.audio.pause();
    player.audio.removeAttribute("src");
    player.audio.load();
    player.url = null;
    player.path = null;
    player.version = null;
    player.button.disabled = true;
    player.seek.disabled = true;
    player.time.textContent = "0:00 / 0:00";
    player.error.hidden = true;
    return;
  }
  if (player.url !== payload.url || player.path !== payload.path || player.version !== payload.version) {
    player.audio.src = `${payload.url}?v=${encodeURIComponent(payload.version ?? payload.path ?? "")}`;
    player.audio.load();
    player.url = payload.url;
    player.path = payload.path;
    player.version = payload.version;
    player.seek.value = "0";
    player.time.textContent = "0:00 / 0:00";
  }
  player.button.disabled = false;
  player.seek.disabled = false;
  player.error.hidden = true;
}

function renderRounds(state) {
  const rounds = state?.run?.rounds ?? [];
  elements.roundCount.textContent = `${rounds.length} ${rounds.length === 1 ? "round" : "rounds"}`;
  clearElement(elements.roundsList);
  if (rounds.length === 0) {
    elements.roundsList.append(makeElement("li", "empty-row", "No judged round has been written yet."));
    return;
  }
  for (const round of rounds) {
    const item = makeElement("li", "round-item");
    const heading = makeElement("div", "round-heading");
    heading.append(makeElement("h3", "", `Round ${round.round}`));
    const complete = round.status === "complete";
    const badge = makeElement("span", "status-badge", complete ? (round.satisfied ? "Satisfied" : "Revision requested") : humanize(round.status));
    badge.dataset.tone = complete ? (round.satisfied ? "good" : "warn") : "warn";
    heading.append(badge);
    item.append(heading, scoreChips(round.scores));
    if (round.summary) item.append(makeElement("p", "round-summary", round.summary));
    if (round.fixes?.length) {
      const details = makeElement("details", "detail-disclosure");
      details.append(makeElement("summary", "", "Top fixes"));
      const fixes = makeElement("ul", "fix-list");
      for (const fix of round.fixes) fixes.append(makeElement("li", "", fix));
      details.append(fixes);
      item.append(details);
    }
    elements.roundsList.append(item);
  }
}

function renderMidi(state) {
  const midi = state?.midi;
  elements.midiSection.hidden = !midi;
  if (!midi) return;
  const rendered = Boolean(midi.renderPath || state?.audio?.reconstruction);
  elements.midiNote.textContent = [
    midi.activeRound ? `Round ${midi.activeRound}` : "",
    bridgeLabel(midi.bridge),
    midi.notice,
  ].filter(Boolean).join(" / ") || "Editable Pawmusic MIDI and render evidence.";
  elements.midiStatus.textContent = midi.satisfied ? "Satisfied" : humanize(midi.status || (rendered ? "rendered" : "in progress"));
  elements.midiStatus.dataset.tone = midi.satisfied || midi.status === "complete" ? "good" : "warn";
  clearElement(elements.midiScores);
  if (midi.finalScores?.length) elements.midiScores.append(scoreChips(midi.finalScores));
  else elements.midiScores.append(makeElement("p", "section-note", "No final fidelity scores have been written yet."));

  const tracks = midi.rounds?.at(-1)?.tracks ?? [];
  elements.trackCount.textContent = `${tracks.length} ${tracks.length === 1 ? "track" : "tracks"}`;
  clearElement(elements.trackList);
  for (const [index, track] of tracks.entries()) {
    const row = makeElement("li", "track-row");
    const dot = makeElement("span", "track-dot");
    dot.style.backgroundColor = trackColors[index % trackColors.length];
    const name = makeElement("div", "track-name");
    name.append(makeElement("strong", "", track.name || track.id || `Track ${index + 1}`));
    name.append(makeElement("span", "", [humanize(track.role), track.instrument, track.channel !== undefined ? `ch ${track.channel + 1}` : ""].filter(Boolean).join(" · ")));
    const stats = makeElement("div", "track-stats");
    stats.append(makeElement("strong", "", `${track.noteCount ?? 0} notes`));
    const mix = [track.gainDb !== undefined ? `${track.gainDb} dB` : "", track.pan !== undefined ? `pan ${track.pan}` : ""].filter(Boolean).join(" · ");
    if (mix) stats.append(makeElement("span", "", mix));
    row.append(dot, name, stats);
    elements.trackList.append(row);
  }
  if (tracks.length === 0) elements.trackList.append(makeElement("li", "empty-row", "No MIDI tracks have been written yet."));

  clearElement(elements.midiFixes);
  for (const fix of midi.fixes ?? []) elements.midiFixes.append(makeElement("li", "", fix));
  const disclosure = elements.midiFixes.closest("details");
  disclosure.hidden = !midi.fixes?.length;
}

function renderPaths(state) {
  clearElement(elements.pathList);
  const rows = [
    ["Run result", state?.run?.resultPath],
    ["Pawmusic project", state?.run?.projectDir],
    ["MIDI project", state?.midi?.projectDir],
    ["Render", state?.midi?.renderPath],
  ].filter(([, value]) => Boolean(value));
  for (const [label, value] of rows) {
    const row = makeElement("div", "path-row");
    row.append(makeElement("dt", "", label));
    const description = makeElement("dd", "", value);
    description.title = value;
    row.append(description);
    elements.pathList.append(row);
  }
  if (rows.length === 0) elements.pathList.append(makeElement("p", "section-note", "No artifact paths are available yet."));
}

function renderState(state) {
  if (Number.isInteger(state?.revision) && state.revision < currentRevision) return false;
  if (Number.isInteger(state?.revision)) currentRevision = state.revision;
  currentState = state;
  elements.workspacePath.textContent = state?.workspace_dir || "—";
  elements.workspacePath.title = state?.workspace_dir || "Workspace path";
  if (state?.error && !state?.run) {
    elements.runTitle.textContent = "Waiting for a Pawmusic run";
    elements.runMeta.textContent = "The local session could not read this workspace.";
    renderPipeline(null);
    syncAudioPlayer("original", null);
    syncAudioPlayer("reconstruction", null);
    renderFatalError(state.error);
    return;
  }
  renderHeader(state);
  renderPipeline(state);
  syncAudioPlayer("original", state?.audio?.original);
  syncAudioPlayer("reconstruction", state?.audio?.reconstruction);
  elements.reconstructionRound.textContent = state?.audio?.reconstruction?.round ? `Round ${state.audio.reconstruction.round}` : "Pawmusic render";
  const draft = state?.run?.draft;
  elements.originalSource.textContent = draft?.source === "demo"
    ? "Replay fixture"
    : draft?.model && draft.model !== "unknown"
      ? draft.model
      : "Original audio";
  const hasOriginal = Boolean(state?.audio?.original);
  const hasReconstruction = Boolean(state?.audio?.reconstruction);
  const replay = draft?.source === "demo" || state?.run?.bridge === "replay";
  elements.audioNote.textContent = replay
    ? "Quota-free replay audio. This fixture is not StepAudio 3 Music output."
    : hasOriginal && hasReconstruction
      ? "Compare the generated draft with the Pawmusic render."
      : hasReconstruction
        ? "The MIDI render is ready. The original draft is not available in this run."
        : hasOriginal
          ? "The original draft is ready. MIDI reconstruction has not rendered yet."
          : "Audio appears here after a draft or render is written.";
  renderRounds(state);
  renderMidi(state);
  renderPaths(state);
  const hasRun = Boolean(state?.run);
  setViewState(hasRun ? "filled" : "empty");
  elements.loadingState.hidden = true;
  elements.errorState.hidden = true;
  elements.emptyState.hidden = hasRun;
  elements.liveContent.hidden = !hasRun;
  byId("main").setAttribute("aria-busy", "false");
  const target = projectTarget(state);
  elements.openProject.disabled = !target;
  elements.openProjectLabel.textContent = state?.midi?.projectDir ? "Open MIDI project" : state?.run?.projectDir ? "Open project" : "Open run folder";
  setError(state?.error || null, state?.error ? "Run state could not be refreshed" : "Live state needs attention");
  document.title = hasRun ? `${state.run.title} · Pawmusic Live` : "Pawmusic Live";
  return true;
}

function projectTarget(state) {
  return state?.midi?.projectDir ?? state?.run?.projectDir ?? state?.run?.dir ?? null;
}

function renderFatalError(message) {
  setViewState("error");
  elements.loadingState.hidden = true;
  elements.emptyState.hidden = true;
  elements.liveContent.hidden = true;
  elements.errorState.hidden = false;
  elements.errorStateMessage.textContent = `${message} Check the run artifact, then choose Try again.`;
  elements.openProject.disabled = true;
  byId("main").setAttribute("aria-busy", "false");
  setError(null);
}

async function requestState() {
  const response = await fetch("/api/state", { cache: "no-store" });
  if (!response.ok) throw new Error(`State request failed (${response.status}).`);
  return response.json();
}

async function postAction(pathname) {
  const response = await fetch(pathname, { method: "POST", headers: { "Content-Type": "application/json" } });
  if (!response.ok) throw new Error((await response.text()) || `Request failed (${response.status}).`);
  return response.json();
}

async function refreshState(manual = false) {
  if (manual) elements.refreshButton.disabled = true;
  try {
    const state = await postAction("/api/refresh");
    renderState(state);
    if (state?.error) {
      showToast("Refresh failed. See the alert for details.");
      return;
    }
    if (manual) showToast("Pawmusic state refreshed.");
  } catch (error) {
    setError(error instanceof Error ? error.message : String(error), "Refresh failed");
    if (manual) showToast("Refresh failed. See the alert for details.");
  } finally {
    elements.refreshButton.disabled = false;
  }
}

async function openProject() {
  elements.openProject.disabled = true;
  try {
    await postAction("/api/open-project");
    showToast("Open request sent to the file manager.");
  } catch (error) {
    showToast(error instanceof Error ? error.message : String(error));
  } finally {
    elements.openProject.disabled = !projectTarget(currentState);
  }
}

function connectEvents() {
  eventSource = new EventSource("/api/events");
  eventSource.addEventListener("open", () => { eventState = "live"; setConnection("live", "Live · local workspace"); });
  eventSource.addEventListener("state", (event) => {
    try {
      renderState(JSON.parse(event.data));
      eventState = "live";
      setConnection("live", "Live · local workspace");
    } catch (error) {
      setConnection("error", "Live update was invalid");
      setError(error instanceof Error ? error.message : String(error), "Live update failed");
    }
  });
  eventSource.addEventListener("error", () => { eventState = "disconnected"; setConnection("disconnected", "Disconnected · reconnecting…"); });
}

initAudioPlayers();
connectEvents();
requestState()
  .then((state) => {
    renderState(state);
    if (eventState === "live") setConnection("live", "Live · local workspace");
    else if (eventState === "disconnected") setConnection("disconnected", "Disconnected · reconnecting…");
  })
  .catch((error) => {
    setConnection("error", "Local session unavailable");
    renderFatalError(error instanceof Error ? error.message : String(error));
  });
elements.refreshButton.addEventListener("click", () => { void refreshState(true); });
elements.retryButton.addEventListener("click", () => { void refreshState(true); });
elements.emptyRefreshButton.addEventListener("click", () => { void refreshState(true); });
elements.openProject.addEventListener("click", () => { void openProject(); });
window.addEventListener("beforeunload", () => eventSource?.close());
