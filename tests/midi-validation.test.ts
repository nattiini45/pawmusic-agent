import assert from "node:assert/strict";
import test from "node:test";
import {
  isReconstructionSatisfied,
  validateAudioAnalysis,
  validateMidiArrangement,
  validateReconstructionJudge,
} from "../src/core/midi.ts";
import { ValidationError } from "../src/core/errors.ts";

const arrangement = {
  bpm: 80,
  bars: 2,
  timeSignature: [4, 4],
  tracks: [
    {
      id: "drums",
      name: "Drums",
      role: "drums",
      instrument: "kit",
      channel: 9,
      gainDb: -6,
      pan: 0,
      notes: [{ startBeat: 0, durationBeats: 0.5, pitch: 36, velocity: 100 }],
    },
    {
      id: "bass",
      name: "Bass",
      role: "bass",
      instrument: "sub_bass",
      channel: 0,
      gainDb: -4,
      pan: 0,
      notes: [{ startBeat: 0, durationBeats: 1, pitch: 45, velocity: 90 }],
    },
  ],
  summary: "Test arrangement",
};

test("MIDI arrangement validation accepts bounded plans and normalises keys", () => {
  const validated = validateMidiArrangement({
    ...arrangement,
    time_signature: [4, 4],
    tracks: arrangement.tracks.map((track) => ({
      ...track,
      gain_db: track.gainDb,
      notes: track.notes.map((note) => ({
        start_beat: note.startBeat,
        duration_beats: note.durationBeats,
        pitch: note.pitch,
        velocity: note.velocity,
      })),
    })),
  });
  assert.equal(validated.bpm, 80);
  assert.deepEqual(validated.timeSignature, [4, 4]);
  assert.equal(validated.tracks[0]?.gainDb, -6);
  assert.equal(validated.tracks[0]?.notes[0]?.startBeat, 0);
});

test("MIDI arrangement validation derives a summary when the model omits it", () => {
  const validated = validateMidiArrangement({ ...arrangement, summary: undefined });
  assert.equal(validated.summary, "2 bars at 80 BPM with 2 tracks");
});

test("MIDI arrangement validation rejects unsafe track ids", () => {
  for (const id of ["../escape", "..\\escape", "nested/track", "nested\\track", "", "a".repeat(65)]) {
    assert.throws(
      () => validateMidiArrangement({
        ...arrangement,
        tracks: [{ ...arrangement.tracks[0], id }],
      }),
      /track id/u,
    );
  }
});

test("MIDI arrangement validation rejects same-pitch overlaps", () => {
  assert.throws(
    () => validateMidiArrangement({
      ...arrangement,
      tracks: [{
        ...arrangement.tracks[1],
        notes: [
          { startBeat: 0, durationBeats: 1, pitch: 69, velocity: 80 },
          { startBeat: 0.5, durationBeats: 1, pitch: 69, velocity: 80 },
        ],
      }],
    }),
    /overlap/u,
  );
});

test("MIDI arrangement validation keeps percussion off non-drum tracks", () => {
  assert.throws(
    () => validateMidiArrangement({
      ...arrangement,
      tracks: [{ ...arrangement.tracks[1], channel: 9 }],
    }),
    /non-drum/u,
  );
  assert.throws(
    () => validateMidiArrangement({
      ...arrangement,
      tracks: [{ ...arrangement.tracks[1], instrument: "kit" }],
    }),
    /non-drum/u,
  );
});

test("MIDI arrangement validation rejects invalid drums, ranges, duplicates, and overruns", () => {
  assert.throws(() => validateMidiArrangement({ ...arrangement, tracks: [] }), ValidationError);
  assert.throws(
    () => validateMidiArrangement({
      ...arrangement,
      tracks: [{ ...arrangement.tracks[0], channel: 0 }],
    }),
    /drum track/u,
  );
  assert.throws(
    () => validateMidiArrangement({
      ...arrangement,
      tracks: [arrangement.tracks[0], { ...arrangement.tracks[1], id: "DRUMS" }],
    }),
    /Duplicate track id/u,
  );
  assert.throws(
    () => validateMidiArrangement({
      ...arrangement,
      tracks: [{
        ...arrangement.tracks[1],
        notes: [{ startBeat: 7.5, durationBeats: 1, pitch: 45, velocity: 90 }],
      }],
    }),
    /ends after the planned song/u,
  );
  assert.throws(
    () => validateMidiArrangement({
      ...arrangement,
      tracks: [{ ...arrangement.tracks[1], notes: [{ startBeat: 0, durationBeats: 1, pitch: 128, velocity: 90 }] }],
    }),
    /pitch/u,
  );
});

test("audio analysis and reconstruction judge validation enforce their contracts", () => {
  const analysis = validateAudioAnalysis({
    bpm: 80,
    key: "A minor",
    duration_seconds: 30,
    sections: [{ name: "intro", direction: "sparse" }],
    chord_progression: ["Am7"],
    melody: "low motif",
    bass: "roots",
    drums: "soft groove",
    instrumentation: ["keys"],
    confidence: 0.7,
  });
  assert.equal(analysis.durationSeconds, 30);
  assert.deepEqual(analysis.chordProgression, ["Am7"]);
  const judge = validateReconstructionJudge({
    scores: { fidelity: 8, melody: 8, rhythm: 8, harmony: 8, arrangement: 8, timbre: 8 },
    top_3_fixes: ["a", "b", "c"],
  });
  assert.equal(isReconstructionSatisfied(judge), true);
  assert.equal(isReconstructionSatisfied({ ...judge, scores: { ...judge.scores, fidelity: 6 } }), false);
  assert.throws(() => validateReconstructionJudge({ scores: judge.scores, top3Fixes: ["a"] }), /exactly three/u);
});
