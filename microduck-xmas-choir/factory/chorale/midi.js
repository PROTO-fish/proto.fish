// A four-part MIDI piece in, the duck chorale's score out: who sings which notes, when, how loud.
//
// Ported to JavaScript from the duck chorale of Pollen Robotics' Micro Duck
// (https://github.com/pollen-robotics/microduck, sounds/src/chorale/midi.rs and mod.rs).
// Copyright Pollen Robotics. Licensed under the Apache License, Version 2.0 (see LICENSE-APACHE in
// this folder); this file is a modified version: rewritten in JavaScript, the text score format
// left out, and a note is a syllable (two notes in a row on the same pitch are not tied).
//
// Same rules as the original: a Standard MIDI File, no dependency; note-on, note-off, the first
// tempo and the track names are read, everything else is skipped. Tracks become parts by their
// name when a person wrote one ("Soprano"), else by mean pitch, the lowest group singing bass; a
// single polyphonic track is split by pitch rank within each chord. Velocity is the dynamic.

export const PARTS = ["bass", "tenor", "alto", "soprano"];

/** Which parts an ensemble of `n` voices sings: the outer voices first (nested sets). */
export function ensemble(n) {
  if (n <= 0) return [];
  if (n === 1) return ["soprano"];
  if (n === 2) return ["bass", "soprano"];
  if (n === 3) return ["bass", "alto", "soprano"];
  return PARTS.slice();
}

/** A part name a person might have typed on a staff, or null. */
export function partNamed(name) {
  const n = String(name ?? "").toLowerCase();
  for (const [needle, part] of [["soprano", "soprano"], ["tenor", "tenor"], ["alto", "alto"], ["bass", "bass"], ["sop", "soprano"]]) {
    if (n.includes(needle)) return part;
  }
  return null;
}

/**
 * Parses a Standard MIDI File (an ArrayBuffer or a Uint8Array).
 * Returns { bpm, notes: [{ part, start, beats, midi, level }] (start and beats in beats, sorted),
 * beats (the end of the last note), dropped: [what was skipped] }. Throws on a file that is not one.
 */
export function parseMidi(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const tag = (at) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 14 || tag(0) !== "MThd") throw new Error("not a MIDI file (no MThd header)");
  let at = 0;
  const need = (n) => {
    if (at + n > bytes.length) throw new Error(`the file ends mid-event, at byte ${at}`);
  };
  const u8 = () => (need(1), bytes[at++]);
  const u16 = () => (need(2), (at += 2), (bytes[at - 2] << 8) | bytes[at - 1]);
  const u32 = () => (need(4), (at += 4), ((bytes[at - 4] << 24) >>> 0) + (bytes[at - 3] << 16) + (bytes[at - 2] << 8) + bytes[at - 1]);
  const varint = () => {
    let v = 0;
    for (let i = 0; i < 4; i++) {
      const b = u8();
      v = v * 128 + (b & 0x7f);
      if (!(b & 0x80)) return v;
    }
    throw new Error(`a variable-length number runs too long, at byte ${at}`);
  };

  at = 4;
  const headerLen = u32();
  const headerEnd = at + headerLen;
  u16(); // format
  u16(); // tracks
  const division = u16();
  if (division & 0x8000) throw new Error("SMPTE timecode division is not supported");
  const tpb = Math.max(1, division);
  at = Math.min(headerEnd, bytes.length);

  const raws = [];
  const names = [];
  const dropped = [];
  let microsPerBeat = 500000, tempoSeen = false;
  const groups = new Map(); // "track:channel" → group index
  const push = (track, channel, start, end, midi, velocity) => {
    if (end <= start) return;
    const key = `${track}:${channel}`;
    if (!groups.has(key)) groups.set(key, groups.size);
    raws.push({ group: groups.get(key), start, end, midi, velocity, track });
  };

  let track = 0;
  while (bytes.length - at >= 8) {
    const t = tag(at);
    at += 4;
    const length = u32();
    const end = at + length;
    if (end > bytes.length) throw new Error(`the file ends mid-event, at byte ${at}`);
    if (t !== "MTrk") {
      at = end;
      continue;
    }
    let name = "", tick = 0, status = 0;
    const open = new Map(); // "channel:pitch" → [start, velocity]
    while (at < end) {
      tick += varint();
      let byte = u8();
      if (byte < 0x80) {
        at--; // running status
        byte = status;
      } else status = byte;
      const kind = byte & 0xf0;
      if (kind === 0x80 || kind === 0x90) {
        const channel = byte & 0x0f, pitch = u8() & 0x7f, velocity = u8() & 0x7f;
        const key = `${channel}:${pitch}`;
        if (kind === 0x90 && velocity > 0) {
          const was = open.get(key);
          if (was) push(track, channel, was[0], tick, pitch, was[1]);
          open.set(key, [tick, velocity]);
        } else if (open.has(key)) {
          const [start, vel] = open.get(key);
          open.delete(key);
          push(track, channel, start, tick, pitch, vel);
        }
      } else if (kind === 0xa0 || kind === 0xb0 || kind === 0xe0) {
        need(2);
        at += 2;
      } else if (kind === 0xc0 || kind === 0xd0) {
        need(1);
        at += 1;
      } else if (byte === 0xff) {
        const type = u8(), len = varint();
        need(len);
        const data = bytes.subarray(at, at + len);
        at += len;
        if (type === 0x03 && !name) name = new TextDecoder().decode(data).trim();
        else if (type === 0x51 && len === 3) {
          const value = (data[0] << 16) | (data[1] << 8) | data[2];
          if (!tempoSeen) {
            microsPerBeat = value;
            tempoSeen = true;
          } else if (Math.abs(value - microsPerBeat) > 1 && !dropped.some((d) => d.startsWith("a tempo change"))) {
            dropped.push("a tempo change (the whole piece is sung at the first tempo)");
          }
        }
      } else if (byte === 0xf0 || byte === 0xf7) {
        const len = varint();
        need(len);
        at += len;
      }
    }
    for (const [key, [start, vel]] of open) {
      const [channel, pitch] = key.split(":").map(Number);
      push(track, channel, start, tick, pitch, vel);
    }
    names[track] = name || `track ${track + 1}`;
    at = end;
    track++;
  }
  if (!raws.length) throw new Error("there are no notes in this file");

  // A group's name is its track's name.
  const groupName = new Map();
  for (const r of raws) if (!groupName.has(r.group)) groupName.set(r.group, names[r.track]);

  // One group with chords in it is a piano staff: split it by pitch rank per chord.
  if (groups.size === 1) {
    const onsets = [...new Set(raws.map((r) => r.start))];
    for (const onset of onsets) {
      const together = raws.filter((r) => r.start === onset).sort((a, b) => a.midi - b.midi);
      together.forEach((r, rank) => (r.group = Math.min(3, rank)));
    }
    groupName.clear();
  }

  // Mean pitch per group, lowest first; at most four.
  const order = [...new Set(raws.map((r) => r.group))]
    .map((g) => {
      const ps = raws.filter((r) => r.group === g).map((r) => r.midi);
      return [g, ps.reduce((a, b) => a + b, 0) / ps.length];
    })
    .sort((a, b) => a[1] - b[1]);
  if (order.length > 4) {
    dropped.push(`${order.length - 4} voices past the first four (a duck chorale has four parts)`);
    order.length = 4;
  }
  // A named part beats a measured one: a person wrote the name down.
  const taken = new Set();
  const seats = order.map(([g]) => {
    const named = partNamed(groupName.get(g));
    if (named && !taken.has(named)) {
      taken.add(named);
      return { group: g, part: named };
    }
    return { group: g, part: null };
  });
  const spare = ensemble(order.length).filter((p) => !taken.has(p));
  for (const s of seats) if (!s.part) s.part = spare.shift() ?? "soprano";

  const partOf = new Map(seats.map((s) => [s.group, s.part]));
  const notes = raws
    .filter((r) => partOf.has(r.group))
    .map((r) => ({
      part: partOf.get(r.group),
      start: r.start / tpb,
      beats: (r.end - r.start) / tpb,
      midi: r.midi,
      level: Math.min(1, Math.max(0.15, r.velocity / 100)),
    }))
    .sort((a, b) => PARTS.indexOf(a.part) - PARTS.indexOf(b.part) || a.start - b.start);
  const beats = notes.reduce((m, n) => Math.max(m, n.start + n.beats), 0);
  return { bpm: 60000000 / Math.max(1, microsPerBeat), notes, beats, dropped };
}
