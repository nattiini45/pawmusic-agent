import { copyFile, mkdir, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { ValidationError } from "../core/errors.ts";
import { safeStem, sha256File, writeJsonAtomic, writeTextAtomic } from "../core/run-store.ts";
import type { MidiArrangementPlan, MidiInstrument } from "../core/midi.ts";
import type { AudioAsset, MusicDraft, MusicRoundResult, SongBrief } from "../core/types.ts";

const SONG_GITIGNORE = ".paw_cache/\nrenders/\n.pawmusic/\nrecordings/\n*.tmp\n";

export interface PawmusicExportOptions {
  projectDir: string;
  brief: SongBrief;
  draft: MusicDraft;
  rounds?: MusicRoundResult[];
  createdAt?: string;
  includeAudioFallback?: boolean;
  arrangement?: Pick<MidiArrangementPlan, "bpm" | "bars" | "timeSignature">;
}

export interface PawmusicExportResult {
  projectDir: string;
  songPath: string;
  memoryPath: string;
  tracks: string[];
  recordings: string[];
  midi: string[];
}

interface TrackRecord {
  id: string;
  kind: "midi" | "stem";
  source: string;
  engine: Record<string, unknown>;
  clips: null;
  gain_db: number;
  pan: number;
  mute: boolean;
  solo: boolean;
  fx: unknown[];
  sends: Record<string, number>;
  automation: Record<string, unknown>;
  locked: boolean;
  lock_sha256: null;
  provenance: Record<string, unknown>;
}

interface PawmusicTiming {
  bpm: number;
  bars: number;
  timeSignature: [number, number];
}

function barsForBrief(brief: SongBrief): number {
  return Math.max(1, Math.ceil((brief.durationSeconds * brief.bpm) / 60 / 4));
}

function timingForExport(options: PawmusicExportOptions): PawmusicTiming {
  return {
    bpm: options.arrangement?.bpm ?? options.brief.bpm,
    bars: options.arrangement?.bars ?? barsForBrief(options.brief),
    timeSignature: options.arrangement?.timeSignature ?? [4, 4],
  };
}

function uniqueId(base: string, used: Set<string>): string {
  const root = safeStem(base);
  let candidate = root;
  let suffix = 2;
  while (used.has(candidate.toLowerCase())) {
    candidate = `${root}-${suffix}`;
    suffix += 1;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

async function requireFile(filePath: string): Promise<void> {
  try {
    if (!(await stat(filePath)).isFile()) throw new Error("not a file");
  } catch (error) {
    throw new ValidationError(`Pawmusic source asset is missing or not a file: ${filePath}`, { cause: error });
  }
}

async function copyRecording(projectDir: string, asset: AudioAsset): Promise<string> {
  await requireFile(asset.path);
  const hash = await sha256File(asset.path);
  const extension = path.extname(asset.path).toLowerCase() || ".wav";
  const name = `${safeStem(asset.name)}-${hash.slice(0, 8)}${extension}`;
  const relative = `recordings/${name}`;
  await copyFile(asset.path, path.join(projectDir, relative));
  return relative;
}

async function copyMidi(projectDir: string, asset: AudioAsset): Promise<string> {
  await requireFile(asset.path);
  const hash = await sha256File(asset.path);
  const relative = `midi/${safeStem(asset.name)}-${hash.slice(0, 8)}.mid`;
  await copyFile(asset.path, path.join(projectDir, relative));
  return relative;
}

function makeTrack(
  id: string,
  kind: TrackRecord["kind"],
  source: string,
  engine: Record<string, unknown>,
  draft: MusicDraft,
  createdAt: string,
  gainDb = 0,
  pan = 0,
): TrackRecord {
  return {
    id,
    kind,
    source,
    engine,
    clips: null,
    gain_db: gainDb,
    pan,
    mute: false,
    solo: false,
    fx: [],
    sends: {},
    automation: {},
    locked: false,
    lock_sha256: null,
    provenance: {
      origin: "pawmusic-agent",
      model: draft.model,
      round: draft.round,
      created_at: createdAt,
    },
  };
}

export function pawmusicMidiEngine(instrument: MidiInstrument): Record<string, unknown> {
  if (instrument === "pluck") {
    return { type: "synth", name: "pluck", preset: null, params: { tuning: "tuned" } };
  }
  if (instrument === "pad") {
    return { type: "synth", name: "pad", preset: null, params: { attack_s: 0.18, release_s: 0.35 } };
  }
  return { type: "synth", name: instrument, preset: null, params: {} };
}

function memoryMarkdown(
  brief: SongBrief,
  draft: MusicDraft,
  rounds: MusicRoundResult[],
  timing: PawmusicTiming,
  createdAt: string,
): string {
  const lines = [
    `# ${brief.title}`,
    "",
    `- Created: ${createdAt}`,
    `- Tempo / Key / Bars: ${timing.bpm} BPM, ${brief.key}, ${timing.bars} bars`,
    `- Genre: ${brief.genre}`,
    `- Mood: ${brief.mood}`,
    `- Instrumentation: ${brief.instrumentation.join(", ")}`,
    `- Draft source: ${draft.model}`,
    "",
    "## Structure",
    "",
    ...brief.structure.map((section) => `- ${section.name}: ${section.direction}`),
    "",
    "## Producer Log",
    "",
  ];
  for (const round of rounds) {
    const scores = Object.entries(round.judgement.scores)
      .map(([name, value]) => `${name}=${value}`)
      .join(", ");
    lines.push(`- Round ${round.round}: ${scores}. ${round.summary}`);
  }
  return `${lines.join("\n")}\n`;
}

export async function exportPawmusicProject(options: PawmusicExportOptions): Promise<PawmusicExportResult> {
  const projectDir = path.resolve(options.projectDir);
  await mkdir(projectDir, { recursive: true });
  if ((await readdir(projectDir)).length > 0) {
    throw new ValidationError(`Pawmusic project directory must be empty: ${projectDir}`);
  }
  for (const folder of ["midi", "stems", "takes", "renders", "recordings"]) {
    await mkdir(path.join(projectDir, folder), { recursive: true });
  }

  const createdAt = options.createdAt ?? new Date().toISOString();
  const timing = timingForExport(options);
  const usedIds = new Set<string>();
  const tracks = Object.create(null) as Record<string, TrackRecord>;
  const recordings: string[] = [];
  const midi: string[] = [];
  if (options.includeAudioFallback !== false) {
    const audioAssets = options.draft.stems.length > 0
      ? options.draft.stems
      : [{ name: "mix", path: options.draft.audioPath }];
    for (const asset of audioAssets) {
      const source = await copyRecording(projectDir, asset);
      const id = uniqueId(asset.name, usedIds);
      tracks[id] = makeTrack(id, "stem", source, { type: "audio" }, options.draft, createdAt);
      recordings.push(source);
    }
  }
  for (const asset of options.draft.midi) {
    const source = await copyMidi(projectDir, asset);
    const id = uniqueId(asset.name, usedIds);
    const engine = asset.engine ?? pawmusicMidiEngine("pluck");
    tracks[id] = makeTrack(
      id,
      "midi",
      source,
      engine,
      options.draft,
      createdAt,
      asset.gainDb,
      asset.pan,
    );
    midi.push(source);
  }

  const song = {
    schema_version: 1,
    sound: 3,
    name: options.brief.title,
    bpm: timing.bpm,
    time_signature: timing.timeSignature,
    key: options.brief.key,
    bars: timing.bars,
    loop: {
      enabled: false,
      start_bar: 0,
      end_bar: null,
      tail_wrap_s: 2,
      past_end: "cut",
    },
    sections: [],
    returns: {
      room: { chain: "builtin:room", gain_db: 0 },
      hall: { chain: "builtin:hall", gain_db: 0 },
    },
    master: {
      gain_db: 0,
      ceiling_db: -1,
      limiter: "true_peak",
      tail_pad_s: 2,
      sidechain: null,
      fx: [],
      loudness_target_lufs: null,
      true_peak_ceiling_dbtp: -1,
      normalize: false,
      reference: null,
    },
    tracks,
  };
  const songPath = path.join(projectDir, "song.json");
  const memoryPath = path.join(projectDir, "memory.md");
  await writeTextAtomic(path.join(projectDir, ".gitignore"), SONG_GITIGNORE);
  await writeJsonAtomic(songPath, song);
  await writeTextAtomic(memoryPath, memoryMarkdown(options.brief, options.draft, options.rounds ?? [], timing, createdAt));
  await writeJsonAtomic(path.join(projectDir, "pawmusic-agent.json"), {
    schema_version: 1,
    brief: options.brief,
    draft: options.draft,
    rounds: options.rounds ?? [],
    created_at: createdAt,
  });
  return { projectDir, songPath, memoryPath, tracks: Object.keys(tracks), recordings, midi };
}
