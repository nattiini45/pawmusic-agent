import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { MidiArrangementPlan, MidiTrackPlan } from "../core/midi.ts";

const TICKS_PER_BEAT = 960;

interface MidiEvent {
  tick: number;
  priority: number;
  bytes: number[];
}

function variableLength(value: number): number[] {
  if (!Number.isInteger(value) || value < 0) throw new Error(`Invalid MIDI delta: ${value}`);
  const bytes = [value & 0x7f];
  let remaining = Math.floor(value / 128);
  while (remaining > 0) {
    bytes.unshift((remaining & 0x7f) | 0x80);
    remaining = Math.floor(remaining / 128);
  }
  return bytes;
}

function uint16(value: number): number[] {
  return [(value >>> 8) & 0xff, value & 0xff];
}

function uint32(value: number): number[] {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function textBytes(text: string): number[] {
  return [...Buffer.from(text, "utf8")];
}

function metaEvent(tick: number, type: number, data: number[], priority = 0): MidiEvent {
  return { tick, priority, bytes: [0xff, type, ...variableLength(data.length), ...data] };
}

function trackChunk(events: MidiEvent[]): number[] {
  const sorted = [...events].sort((left, right) => left.tick - right.tick || left.priority - right.priority);
  const bytes: number[] = [];
  let previousTick = 0;
  for (const event of sorted) {
    bytes.push(...variableLength(event.tick - previousTick), ...event.bytes);
    previousTick = event.tick;
  }
  bytes.push(...variableLength(0), 0xff, 0x2f, 0x00);
  return [...Buffer.from("MTrk"), ...uint32(bytes.length), ...bytes];
}

export function encodeMidiTrack(arrangement: MidiArrangementPlan, track: MidiTrackPlan): Uint8Array {
  const microsecondsPerBeat = Math.round(60_000_000 / arrangement.bpm);
  if (microsecondsPerBeat < 1 || microsecondsPerBeat > 0xffffff) throw new Error("BPM cannot be represented in MIDI.");
  const denominatorExponent = Math.log2(arrangement.timeSignature[1]);
  if (!Number.isInteger(denominatorExponent)) throw new Error("MIDI time signature denominator must be a power of two.");
  const events: MidiEvent[] = [
    metaEvent(0, 0x03, textBytes(track.name)),
    metaEvent(0, 0x51, [
      (microsecondsPerBeat >>> 16) & 0xff,
      (microsecondsPerBeat >>> 8) & 0xff,
      microsecondsPerBeat & 0xff,
    ]),
    metaEvent(0, 0x58, [
      arrangement.timeSignature[0],
      denominatorExponent,
      24,
      8,
    ]),
  ];
  for (const note of track.notes) {
    const startTick = Math.max(0, Math.round(note.startBeat * TICKS_PER_BEAT));
    const endTick = Math.max(startTick + 1, Math.round((note.startBeat + note.durationBeats) * TICKS_PER_BEAT));
    const channel = track.channel & 0x0f;
    events.push({
      tick: startTick,
      priority: 2,
      bytes: [0x90 | channel, note.pitch & 0x7f, note.velocity & 0x7f],
    });
    events.push({
      tick: endTick,
      priority: 1,
      bytes: [0x80 | channel, note.pitch & 0x7f, 0],
    });
  }
  const header = [
    ...Buffer.from("MThd"),
    ...uint32(6),
    ...uint16(0),
    ...uint16(1),
    ...uint16(TICKS_PER_BEAT),
  ];
  return Uint8Array.from([...header, ...trackChunk(events)]);
}

export async function writeMidiTrack(
  outputPath: string,
  arrangement: MidiArrangementPlan,
  track: MidiTrackPlan,
): Promise<void> {
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, encodeMidiTrack(arrangement, track));
}
