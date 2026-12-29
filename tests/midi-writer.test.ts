import assert from "node:assert/strict";
import test from "node:test";
import type { MidiArrangementPlan, MidiTrackPlan } from "../src/core/midi.ts";
import { encodeMidiTrack } from "../src/pawmusic/midi-writer.ts";

const arrangement: MidiArrangementPlan = {
  bpm: 80,
  bars: 2,
  timeSignature: [4, 4],
  tracks: [],
  summary: "test",
};

const track: MidiTrackPlan = {
  id: "lead",
  name: "Lead",
  role: "lead",
  instrument: "pluck",
  channel: 2,
  gainDb: -5,
  pan: 0.1,
  notes: [
    { startBeat: 0, durationBeats: 0.5, pitch: 69, velocity: 90 },
    { startBeat: 1, durationBeats: 0.75, pitch: 72, velocity: 80 },
  ],
};

function readVlq(bytes: Uint8Array, start: number): { value: number; next: number } {
  let value = 0;
  let offset = start;
  let byte = 0;
  do {
    byte = bytes[offset++]!;
    value = (value << 7) | (byte & 0x7f);
  } while (byte & 0x80);
  return { value, next: offset };
}

function parseTrack(bytes: Uint8Array) {
  const buffer = Buffer.from(bytes);
  assert.equal(buffer.toString("ascii", 0, 4), "MThd");
  assert.equal(buffer.readUInt32BE(4), 6);
  assert.equal(buffer.readUInt16BE(8), 0);
  assert.equal(buffer.readUInt16BE(10), 1);
  assert.equal(buffer.readUInt16BE(12), 960);
  assert.equal(buffer.toString("ascii", 14, 18), "MTrk");
  const length = buffer.readUInt32BE(18);
  const end = 22 + length;
  const events: Array<{ tick: number; status: number; data: number[] }> = [];
  let offset = 22;
  let tick = 0;
  while (offset < end) {
    const delta = readVlq(bytes, offset);
    offset = delta.next;
    tick += delta.value;
    const status = bytes[offset++]!;
    if (status === 0xff) {
      const type = bytes[offset++]!;
      const size = readVlq(bytes, offset);
      offset = size.next;
      const data = [...bytes.slice(offset, offset + size.value)];
      offset += size.value;
      events.push({ tick, status, data: [type, ...data] });
      if (type === 0x2f) break;
      continue;
    }
    const dataLength = (status & 0xe0) === 0xc0 ? 1 : 2;
    const data = [...bytes.slice(offset, offset + dataLength)];
    offset += dataLength;
    events.push({ tick, status, data });
  }
  return events;
}

test("MIDI writer emits tempo, metre, and ordered note on/off events", () => {
  const events = parseTrack(encodeMidiTrack(arrangement, track));
  const tempo = events.find((event) => event.status === 0xff && event.data[0] === 0x51);
  assert.deepEqual(tempo?.data, [0x51, 0x0b, 0x71, 0xb0]);
  const meter = events.find((event) => event.status === 0xff && event.data[0] === 0x58);
  assert.deepEqual(meter?.data, [0x58, 4, 2, 24, 8]);
  const noteOns = events.filter((event) => (event.status & 0xf0) === 0x90);
  const noteOffs = events.filter((event) => (event.status & 0xf0) === 0x80);
  assert.deepEqual(noteOns.map((event) => ({ tick: event.tick, pitch: event.data[0], velocity: event.data[1] })), [
    { tick: 0, pitch: 69, velocity: 90 },
    { tick: 960, pitch: 72, velocity: 80 },
  ]);
  assert.deepEqual(noteOffs.map((event) => ({ tick: event.tick, pitch: event.data[0] })), [
    { tick: 480, pitch: 69 },
    { tick: 1680, pitch: 72 },
  ]);
  assert.ok(noteOns.every((event) => (event.status & 0x0f) === 2));
});
