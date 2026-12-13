// The duck chorale's voice: every duck sings its part in its own voice, and the beak follows.
//
// Ported to JavaScript from the duck chorale of Pollen Robotics' Micro Duck
// (https://github.com/pollen-robotics/microduck: sounds/src/chorale/mod.rs, sounds/src/stream.rs,
// sounds/src/personality.rs). Copyright Pollen Robotics. Licensed under the Apache License,
// Version 2.0 (see LICENSE-APACHE in this folder). This file is a modified version: rewritten in
// JavaScript; its own seeded random (so a seed is not the same duck as on the robots); the voice
// rendered offline into a buffer that Web Audio plays; no speaker rolloff (a screen's speakers are
// full range); vowels are always "ah" (a MIDI file has none); more ducks than parts sing in groups;
// a singer can sing a line of its own (a solo, then its part).
//
// What is kept, and why (from the original's notes):
// - The note is absolute (A4 = 440 Hz, equal temperament): four ducks in their own tunings would
//   beat against each other. What each duck keeps is its timbre: harmonic weights, formant,
//   nasality, breath, and the tamed remains of its vibrato and quack buzz.
// - A choir is *almost* together: a few cents of pitch spread and a few milliseconds of onset
//   spread per duck, from its seed, so a given group always sounds like that group.
// - The beak opening is the same number that brightens the timbre: what is seen and heard is one
//   gesture. Reaching up in its own part opens it a little more.
// - Each note releases a little early (92 % of its length), so a new syllable re-articulates.
// - Voices sum by 1/sqrt(n), not 1/n; a small Schroeder room; normalised to a peak.

import { PARTS, ensemble } from "./midi.js";

export const A4_HZ = 440;
export const midiHz = (m) => A4_HZ * 2 ** ((m - 69) / 12);

// ---- a small seeded random (mulberry32) ------------------------------------------------------------
export function rng(seed) {
  let s = seed >>> 0;
  const random = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    random,
    uniform: (a, b) => a + (b - a) * random(),
    integers: (a, b) => a + Math.floor(random() * (b - a)), // a ≤ n < b
    choice: (list) => list[Math.floor(random() * list.length)],
    // unit variance, uniform: filtered into a wobble or a breath, its shape does not matter
    noise: () => (random() - 0.5) * 3.4641016,
  };
}
/** A stable 32-bit hash of a string (FNV-1a). */
export function hash(text) {
  let h = 0x811c9dc5;
  for (const ch of String(text)) h = Math.imul(h ^ ch.codePointAt(0), 0x01000193) >>> 0;
  return h >>> 0;
}
const variantRng = (seed, tag, variant) => rng((Math.imul(seed, 1000003) ^ hash(tag) ^ Math.imul(variant, 2654435761)) >>> 0);

// ---- a duck's personality: its stable vocal traits, from a seed --------------------------------------
export function personality(seed) {
  const r = rng(seed);
  const register = r.choice([-1, 0, 0, 1]) + r.uniform(-0.4, 0.4);
  const base = r.uniform(160, 380);
  return {
    seed: seed >>> 0,
    pitchCenterHz: Math.min(620, Math.max(110, base * 2 ** (register * 0.45))),
    brightness: r.uniform(0.05, 0.55),
    tilt: r.uniform(1.4, 2.8),
    nasal: r.uniform(0.1, 1.0),
    harmonicSkew: r.uniform(-1, 1),
    formantN: r.integers(1, 6),
    formantGain: r.uniform(0, 1.4),
    vibratoRateHz: r.uniform(3.5, 9.5),
    vibratoDepth: r.uniform(0, 0.7),
    jitterDepth: r.uniform(0.03, 0.35),
    breath: r.uniform(0, 0.3),
    quackiness: r.uniform(0.2, 1.0),
    amRateHz: r.uniform(18, 55),
    amDepth: r.uniform(0.15, 0.7),
  };
}

/** Personality-shaped weights of the seven harmonics; the fundamental always dominant. */
export function harmonics(p, tilt = p.tilt, formantN = p.formantN) {
  const N = 7, w = [];
  for (let n = 1; n <= N; n++) {
    const base = 1 / n ** tilt;
    const highLift = p.brightness * (n / N) ** 1.5;
    const nasal = p.nasal * (n === 2 || n === 3 ? 0.6 : 0);
    const skew = p.harmonicSkew >= 0 ? p.harmonicSkew * (n % 2 === 0 ? 0.4 : -0.2) : -p.harmonicSkew * (n % 2 === 0 ? -0.3 : 0.4);
    const formant = n === formantN ? p.formantGain : 0;
    w.push(Math.max(0, base + highLift + nasal + skew + formant * base * 1.5));
  }
  w[0] = Math.max(w[0], 0.7);
  return w;
}

// ---- seating: who sings what ----------------------------------------------------------------------------
/**
 * Every singer's part, from their registers (any number that rises with the voice), in the same
 * order. Up to four: Pollen's rule, the parts of `ensemble(n)` handed out lowest voice to lowest
 * part. More than four: the same rule over groups, the voices split low to high into four groups
 * as even as they come (a real choir with more singers than lines).
 */
export function seat(registers) {
  const n = registers.length;
  const order = registers.map((r, i) => i).sort((a, b) => registers[a] - registers[b] || a - b);
  const parts = ensemble(n);
  const out = new Array(n);
  order.forEach((idx, rank) => {
    out[idx] = n <= 4 ? parts[rank] ?? "soprano" : PARTS[Math.floor((rank * 4) / n)];
  });
  return out;
}

/**
 * One singer: its part, its personality, and the spread it brings (a few cents, a few ms). A
 * singer may be given its own `notes` (a solo, then its part): it sings those instead of its part's.
 */
export function singer(seed, part, rank = 0) {
  const r = variantRng(seed, "chorale-seat", rank);
  return { part, p: personality(seed), seed, detuneCents: r.uniform(-5, 5), onsetS: r.uniform(-0.015, 0.015) };
}

// ---- what a part asks for at a time: the same numbers drive the voice and the beak -------------------
const OPEN_AH = 0.9; // the stage "ah": the beak wide open
/**
 * A cursor on one part's line (notes sorted by start). `at(t)` (seconds since the first beat,
 * increasing; going back starts again) → { level, open, reach, note }: the level (0 silent),
 * the beak's opening (0..1), how high in its own part the note sits (0..1), the note sung or null.
 */
export function lineCursor(notes, bpm) {
  const beatS = 60 / bpm;
  let low = 127, high = 0;
  for (const n of notes) {
    low = Math.min(low, n.midi);
    high = Math.max(high, n.midi);
  }
  let i = 0, last = -Infinity;
  const out = { level: 0, open: OPEN_AH, reach: 0, note: null, midi: notes[0]?.midi ?? 60 };
  return {
    at(t) {
      if (t < last) i = 0;
      last = t;
      while (i < notes.length && t >= (notes[i].start + notes[i].beats) * beatS) i++;
      const n = notes[i];
      if (n && t >= n.start * beatS) {
        const singing = t - n.start * beatS < n.beats * beatS * 0.92;
        const reach = Math.min(1, Math.max(0, (n.midi - low) / Math.max(1, high - low)));
        out.level = singing ? n.level : 0;
        out.open = Math.min(1, OPEN_AH + 0.12 * reach);
        out.reach = reach;
        out.note = singing ? n : null;
        out.midi = n.midi;
      } else {
        out.level = 0;
        out.open = OPEN_AH;
        out.note = null;
      }
      return out;
    },
  };
}

// ---- the voice --------------------------------------------------------------------------------------------
const PITCH_TAU_S = 0.045, LEVEL_TAU_S = 0.03, OPEN_TAU_S = 0.06;
const JITTER_TAU_S = 64 / 22050;
const OPEN_TILT_LIFT = 0.8;
const PEAK = 0.62;
const SEMITONE = Math.LN2 / 12;
const pole = (tau, sr) => 1 - Math.exp(-1 / (tau * sr));
export const slew = (tau, dt) => 1 - Math.exp(-dt / tau); // the same glide, for the animation
export const TAU = { level: LEVEL_TAU_S, open: OPEN_TAU_S };

/**
 * One duck's part, as a generator: yields now and then (so a page can breathe), returns the
 * samples. The ensemble voice: the duck's timbre, its vibrato, jitter and quack buzz tamed hard.
 */
function* sing(score, s, sr, total) {
  const p = s.p;
  const out = new Float32Array(total);
  const notes = s.notes ?? score.notes.filter((n) => n.part === s.part);
  if (!notes.length) return out;
  const cursor = lineCursor(notes, score.bpm);
  const detune = 2 ** (s.detuneCents / 1200);
  const r = variantRng(p.seed, "chorale", PARTS.indexOf(s.part));
  r.random(); // the wobble rate of the original, unused here (no wobble in a choir)
  const vibratoDepth = p.vibratoDepth * 0.3, quack = p.quackiness * 0.35, jitterDepth = p.jitterDepth * 0.3, breath = p.breath * 0.15;
  const aPitch = pole(PITCH_TAU_S, sr), aLevel = pole(LEVEL_TAU_S, sr), aOpen = pole(OPEN_TAU_S, sr), aJitter = pole(JITTER_TAU_S, sr);
  const aPink = 0.985 ** (22050 / sr), pinkGain = Math.sqrt(1 - aPink * aPink) * 0.25;
  const amDepth = p.amDepth * 0.5 * quack;
  const BLOCK = Math.max(16, Math.round((128 * sr) / 48000)); // the original's 128 samples at 48 kHz
  const REFRESH = Math.max(32, Math.round((256 * sr) / 48000));
  const TWO_PI = Math.PI * 2, dt = 1 / sr;

  let freq = midiHz(notes[0].midi) * detune, freqT = freq, level = 0, levelT = 0, open = 0, openT = 0;
  let phase = 0, t = 0, jitter = 0, pink = 0, refreshIn = 0, weights = null, wOpen = NaN, gain = 1;
  const refresh = () => {
    weights = harmonics(p, Math.max(0.8, p.tilt - OPEN_TILT_LIFT * Math.min(1, Math.max(0, open))));
    wOpen = open;
    gain = PEAK / Math.max(1e-6, weights.reduce((a, b) => a + b, 0));
  };
  for (let start = 0; start < total; start += BLOCK) {
    const a = cursor.at(start / sr - s.onsetS);
    if (a.note || a.level > 0) freqT = midiHz(a.midi) * detune;
    else if (a.midi) freqT = midiHz(a.midi) * detune; // held across rests: no glide from nowhere
    levelT = a.level;
    openT = a.open;
    const end = Math.min(total, start + BLOCK);
    if (levelT === 0 && level < 1e-5) {
      // silent: keep the clocks running, skip the arithmetic
      const n = end - start;
      phase = (phase + TWO_PI * freq * dt * n) % TWO_PI;
      t += n * dt;
      level = 0;
      open += (openT - open) * (1 - (1 - aOpen) ** n);
      freq += (freqT - freq) * (1 - (1 - aPitch) ** n);
      continue;
    }
    for (let i = start; i < end; i++) {
      if (refreshIn === 0) {
        if (!weights || Math.abs(open - wOpen) > 0.005) refresh();
        refreshIn = REFRESH;
      }
      refreshIn--;
      freq += (freqT - freq) * aPitch;
      level += (levelT - level) * aLevel;
      open += (openT - open) * aOpen;
      // vibrato and jitter, in semitones, as one frequency factor
      jitter += (r.noise() - jitter) * aJitter;
      const semis = vibratoDepth * Math.sin(TWO_PI * p.vibratoRateHz * t) + jitterDepth * jitter;
      phase += TWO_PI * freq * Math.exp(semis * SEMITONE) * dt;
      if (phase >= TWO_PI) phase -= TWO_PI;
      // sin(n·φ) by recurrence: two trig calls for the seven harmonics
      const s1 = Math.sin(phase), c2 = 2 * Math.cos(phase);
      let prev = 0, cur = s1, v = 0;
      for (let k = 0; k < 7; k++) {
        v += weights[k] * cur;
        const next = c2 * cur - prev;
        prev = cur;
        cur = next;
      }
      v *= gain;
      if (amDepth > 0.01) v *= 1 - amDepth * (0.5 + 0.5 * Math.sin(TWO_PI * p.amRateHz * t));
      if (breath > 0) {
        pink = aPink * pink + r.noise();
        v += breath * pink * pinkGain;
      }
      out[i] = Math.tanh(v * level);
      t += dt;
    }
    if ((start / BLOCK) % 256 === 0) yield;
  }
  return out;
}

/** A small room: four parallel combs into two series allpasses (Schroeder). */
export function reverb(buf, wet, sr) {
  const COMB_MS = [29.7, 37.1, 41.1, 43.7], FEEDBACK = [0.78, 0.76, 0.74, 0.72], ALLPASS_MS = [5, 1.7], G = 0.7;
  const n = buf.length, sum = new Float32Array(n);
  COMB_MS.forEach((ms, k) => {
    const d = Math.max(1, Math.round((ms / 1000) * sr)), line = new Float32Array(d);
    for (let i = 0; i < n; i++) {
      const slot = i % d, delayed = line[slot];
      line[slot] = buf[i] + delayed * FEEDBACK[k];
      sum[i] += delayed * 0.25;
    }
  });
  for (const ms of ALLPASS_MS) {
    const d = Math.max(1, Math.round((ms / 1000) * sr)), line = new Float32Array(d);
    for (let i = 0; i < n; i++) {
      const slot = i % d, delayed = line[slot], x = sum[i];
      line[slot] = x + delayed * G;
      sum[i] = delayed - x * G;
    }
  }
  const w = Math.min(1, Math.max(0, wet));
  for (let i = 0; i < n; i++) buf[i] = buf[i] * (1 - 0.5 * w) + sum[i] * w;
}

/** The score's length in seconds, without the tail. */
export const duration = (score) => (score.beats * 60) / score.bpm;

/**
 * The ensemble into a mono buffer or, with a staged intro, [left, right].
 * `singers`: from singer(), with optional pan (-1..1) and soloGain applied during `introS` seconds.
 * Options: { sr = 24000, room = 0.25, peakDb = -3, tailS = 2.5, introS = 0 }.
 */
export function* renderSteps(score, singers, { sr = 24000, room = 0.25, peakDb = -3, tailS = 2.5, introS = 0 } = {}) {
  const total = Math.ceil((duration(score) + tailS) * sr);
  const mix = new Float32Array(total);
  const intro = Math.min(total, Math.round(introS * sr));
  // Mid/side: keep the full choir centred and the mono fold-down intact.
  const side = new Float32Array(intro);
  for (const s of singers) {
    const voice = yield* sing(score, s, sr, total);
    for (let i = 0; i < intro; i++) {
      const fade = Math.min(1, (intro - i) / (0.08 * sr));
      const v = voice[i] * (1 + ((s.soloGain ?? 1) - 1) * fade);
      mix[i] += v;
      side[i] += v * (s.pan ?? 0) * fade;
    }
    for (let i = intro; i < total; i++) mix[i] += voice[i];
    yield;
  }
  const g = 1 / Math.sqrt(Math.max(1, singers.length));
  for (let i = 0; i < total; i++) mix[i] *= g;
  if (room > 0) reverb(mix, room, sr);
  yield;
  const channels = [mix];
  if (intro) {
    const right = mix.slice();
    for (let i = 0; i < intro; i++) {
      mix[i] -= side[i] * g;
      right[i] += side[i] * g;
    }
    channels.push(right);
  }
  let peak = 0;
  for (const ch of channels) for (let i = 0; i < total; i++) peak = Math.max(peak, Math.abs(ch[i]));
  if (peak > 0) {
    const k = 10 ** (peakDb / 20) / peak;
    for (const ch of channels) for (let i = 0; i < total; i++) ch[i] *= k;
  }
  return intro ? channels : mix;
}
/** The same, at once. */
export function render(score, singers, opts) {
  const it = renderSteps(score, singers, opts);
  for (;;) {
    const { value, done } = it.next();
    if (done) return value;
  }
}
/** The same, giving the page a frame between pieces of work. */
export async function renderAsync(score, singers, opts, { signal, sliceMs = 12 } = {}) {
  const it = renderSteps(score, singers, opts);
  let t0 = performance.now();
  for (;;) {
    const { value, done } = it.next();
    if (done) return value;
    if (signal?.aborted) return null;
    if (performance.now() - t0 > sliceMs) {
      await new Promise((r) => setTimeout(r, 0));
      t0 = performance.now();
    }
  }
}
