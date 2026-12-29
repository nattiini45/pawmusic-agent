import { ValidationError } from "./errors.ts";

export type MidiTrackRole = "drums" | "bass" | "chords" | "lead" | "pad";
export type MidiInstrument = "kit" | "sub_bass" | "pad" | "pluck" | "saw" | "square" | "triangle" | "sine";

export interface MidiNote {
  startBeat: number;
  durationBeats: number;
  pitch: number;
  velocity: number;
}

export interface MidiTrackPlan {
  id: string;
  name: string;
  role: MidiTrackRole;
  instrument: MidiInstrument;
  channel: number;
  gainDb: number;
  pan: number;
  notes: MidiNote[];
}

export interface MidiArrangementPlan {
  bpm: number;
  bars: number;
  timeSignature: [number, number];
  tracks: MidiTrackPlan[];
  summary: string;
}

export interface AudioAnalysis {
  bpm: number;
  key: string;
  durationSeconds: number;
  sections: Array<{ name: string; direction: string }>;
  chordProgression: string[];
  melody: string;
  bass: string;
  drums: string;
  instrumentation: string[];
  confidence: number;
}

export interface ReconstructionScores {
  fidelity: number;
  melody: number;
  rhythm: number;
  harmony: number;
  arrangement: number;
  timbre: number;
}

export interface ReconstructionJudgeResult {
  scores: ReconstructionScores;
  top3Fixes: string[];
}

const roles = new Set<MidiTrackRole>(["drums", "bass", "chords", "lead", "pad"]);
const instruments = new Set<MidiInstrument>(["kit", "sub_bass", "pad", "pluck", "saw", "square", "triangle", "sine"]);

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ValidationError("Expected a JSON object.");
  }
  return value as Record<string, unknown>;
}

function text(value: unknown, label: string): string {
  if (typeof value !== "string" || !value.trim()) throw new ValidationError(`${label} must be a non-empty string.`);
  return value.trim();
}

function numberInRange(value: unknown, label: string, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    throw new ValidationError(`${label} must be a number from ${min} to ${max}.`);
  }
  return value;
}

function integerInRange(value: unknown, label: string, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    throw new ValidationError(`${label} must be an integer from ${min} to ${max}.`);
  }
  return value;
}

function stringArray(value: unknown, label: string, maxItems: number): string[] {
  if (!Array.isArray(value) || value.length > maxItems) {
    throw new ValidationError(`${label} must be an array with at most ${maxItems} items.`);
  }
  return value.map((item, index) => text(item, `${label}[${index}]`));
}

export function validateAudioAnalysis(value: unknown): AudioAnalysis {
  const raw = record(value);
  const sectionsRaw = raw.sections;
  if (!Array.isArray(sectionsRaw) || sectionsRaw.length > 32) {
    throw new ValidationError("sections must be an array with at most 32 items.");
  }
  const sections = sectionsRaw.map((item, index) => {
    const section = record(item);
    return { name: text(section.name, `sections[${index}].name`), direction: text(section.direction, `sections[${index}].direction`) };
  });
  return {
    bpm: numberInRange(raw.bpm, "bpm", 30, 300),
    key: text(raw.key, "key"),
    durationSeconds: numberInRange(raw.durationSeconds ?? raw.duration_seconds, "durationSeconds", 1, 600),
    sections,
    chordProgression: stringArray(raw.chordProgression ?? raw.chord_progression, "chordProgression", 64),
    melody: text(raw.melody, "melody"),
    bass: text(raw.bass, "bass"),
    drums: text(raw.drums, "drums"),
    instrumentation: stringArray(raw.instrumentation, "instrumentation", 16),
    confidence: numberInRange(raw.confidence, "confidence", 0, 1),
  };
}

export function validateMidiArrangement(value: unknown): MidiArrangementPlan {
  const raw = record(value);
  const bpm = numberInRange(raw.bpm, "bpm", 30, 300);
  const bars = integerInRange(raw.bars, "bars", 1, 512);
  const signatureRaw = raw.timeSignature ?? raw.time_signature;
  if (!Array.isArray(signatureRaw) || signatureRaw.length !== 2) {
    throw new ValidationError("timeSignature must be [numerator, denominator].");
  }
  const numerator = integerInRange(signatureRaw[0], "timeSignature numerator", 1, 16);
  const denominator = integerInRange(signatureRaw[1], "timeSignature denominator", 1, 64);
  if ((denominator & (denominator - 1)) !== 0) throw new ValidationError("timeSignature denominator must be a power of two.");
  const beatsPerBar = numerator * (4 / denominator);
  const endBeat = bars * beatsPerBar;
  if (!Array.isArray(raw.tracks) || raw.tracks.length < 1 || raw.tracks.length > 8) {
    throw new ValidationError("tracks must contain between 1 and 8 items.");
  }
  const ids = new Set<string>();
  const tracks = raw.tracks.map((item, trackIndex) => {
    const track = record(item);
    const id = typeof track.id === "string" ? track.id.trim() : "";
    if (!id) {
      throw new ValidationError(`tracks[${trackIndex}].track id must be a non-empty string.`);
    }
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(id)) {
      throw new ValidationError(`tracks[${trackIndex}].track id must use only letters, numbers, underscores, and hyphens.`);
    }
    if (ids.has(id.toLowerCase())) throw new ValidationError(`Duplicate track id: ${id}`);
    ids.add(id.toLowerCase());
    const role = track.role as MidiTrackRole;
    if (!roles.has(role)) throw new ValidationError(`tracks[${trackIndex}].role is invalid.`);
    const instrument = track.instrument as MidiInstrument;
    if (!instruments.has(instrument)) throw new ValidationError(`tracks[${trackIndex}].instrument is invalid.`);
    const channel = integerInRange(track.channel, `tracks[${trackIndex}].channel`, 0, 15);
    if (role === "drums" && (instrument !== "kit" || channel !== 9)) {
      throw new ValidationError(`tracks[${trackIndex}] is a drum track and must use kit on channel 9.`);
    }
    if (role !== "drums" && (instrument === "kit" || channel === 9)) {
      throw new ValidationError(`tracks[${trackIndex}] is a non-drum track and cannot use kit or channel 9.`);
    }
    if (!Array.isArray(track.notes) || track.notes.length > 4096) {
      throw new ValidationError(`tracks[${trackIndex}].notes must contain at most 4096 items.`);
    }
    const notes = track.notes.map((noteValue, noteIndex) => {
      const note = record(noteValue);
      const startBeat = numberInRange(note.startBeat ?? note.start_beat, `tracks[${trackIndex}].notes[${noteIndex}].startBeat`, 0, endBeat);
      const durationBeats = numberInRange(
        note.durationBeats ?? note.duration_beats,
        `tracks[${trackIndex}].notes[${noteIndex}].durationBeats`,
        1 / 960,
        endBeat,
      );
      if (startBeat + durationBeats > endBeat + 1e-9) {
        throw new ValidationError(`tracks[${trackIndex}].notes[${noteIndex}] ends after the planned song.`);
      }
      return {
        startBeat,
        durationBeats,
        pitch: integerInRange(note.pitch, `tracks[${trackIndex}].notes[${noteIndex}].pitch`, 0, 127),
        velocity: integerInRange(note.velocity, `tracks[${trackIndex}].notes[${noteIndex}].velocity`, 1, 127),
      };
    });
    const notesByPitch = new Map<number, MidiNote[]>();
    for (const note of notes) {
      const pitchNotes = notesByPitch.get(note.pitch) ?? [];
      pitchNotes.push(note);
      notesByPitch.set(note.pitch, pitchNotes);
    }
    for (const pitchNotes of notesByPitch.values()) {
      pitchNotes.sort((a, b) => a.startBeat - b.startBeat || a.durationBeats - b.durationBeats);
      for (let noteIndex = 1; noteIndex < pitchNotes.length; noteIndex += 1) {
        const previous = pitchNotes[noteIndex - 1]!;
        const current = pitchNotes[noteIndex]!;
        if (current.startBeat < previous.startBeat + previous.durationBeats - 1e-9) {
          throw new ValidationError(`tracks[${trackIndex}] has overlapping notes on pitch ${current.pitch}.`);
        }
      }
    }
    return {
      id,
      name: text(track.name, `tracks[${trackIndex}].name`),
      role,
      instrument,
      channel,
      gainDb: numberInRange(track.gainDb ?? track.gain_db, `tracks[${trackIndex}].gainDb`, -60, 12),
      pan: numberInRange(track.pan, `tracks[${trackIndex}].pan`, -1, 1),
      notes,
    };
  });
  return {
    bpm,
    bars,
    timeSignature: [numerator, denominator],
    tracks,
    summary: typeof raw.summary === "string" && raw.summary.trim()
      ? raw.summary.trim()
      : `${bars} bars at ${bpm} BPM with ${tracks.length} ${tracks.length === 1 ? "track" : "tracks"}`,
  };
}

export function validateReconstructionJudge(value: unknown): ReconstructionJudgeResult {
  const raw = record(value);
  const scoresRaw = record(raw.scores);
  const score = (key: keyof ReconstructionScores): number => integerInRange(scoresRaw[key], `scores.${key}`, 1, 10);
  const fixes = stringArray(raw.top3Fixes ?? raw.top_3_fixes, "top3Fixes", 3);
  if (fixes.length !== 3) throw new ValidationError("top3Fixes must contain exactly three items.");
  return {
    scores: {
      fidelity: score("fidelity"),
      melody: score("melody"),
      rhythm: score("rhythm"),
      harmony: score("harmony"),
      arrangement: score("arrangement"),
      timbre: score("timbre"),
    },
    top3Fixes: fixes,
  };
}

export function isReconstructionSatisfied(result: ReconstructionJudgeResult): boolean {
  const values = Object.values(result.scores);
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  return average >= 8 && Math.min(...values) >= 7;
}
