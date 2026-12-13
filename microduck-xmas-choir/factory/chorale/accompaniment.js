// A chamber-sized backing for the duck choir. The rhythm is arranged per carol, but every pitched
// event takes its pitch from a part already sounding in the MIDI; nothing doubles the solo melody.
import { midiHz, reverb } from "./voice.js";

// [instrument, score part, repeat in beats, offsets from tutti, gain, max gate in beats]
const ARRANGEMENTS = {
  // A lilting bass with little celesta answers; leave most of the second bar to the choir.
  we_wish_you: [
    ["bass", "bass", 3, [0], 0.057, 0.76],
    ["pizz", "tenor", 6, [1], 0.038, 0.35],
    ["celesta", "alto", 6, [2, 5], 0.039, 0.48],
  ],
  // Round bass and offbeat plucks, with just an occasional high jingle.
  jingle_bells: [
    ["bass", "bass", 4, [0, 2], 0.052, 0.68],
    ["pizz", "alto", 4, [1.5, 3], 0.047, 0.34],
    ["bell", "tenor", 8, [0, 3.5, 7.5], 0.030, 0.45],
  ],
  // A dry pizzicato dance with a glint of celesta on alternate phrases.
  deck_the_halls: [
    ["pizz", "tenor", 4, [0, 2.5], 0.060, 0.42],
    ["pizz", "alto", 8, [1.5, 5.5], 0.035, 0.30],
    ["bass", "bass", 4, [0], 0.048, 0.63],
    ["celesta", "alto", 8, [7], 0.036, 0.42],
  ],
  // A half-beat pickup into a slow waltz: a soft bowed inner line, then a celesta glimmer.
  o_tannenbaum: [
    ["bass", "bass", 3, [0.5], 0.043, 0.85],
    ["strings", "alto", 3, [0.5, 1.5], 0.038, 0.92],
    ["celesta", "tenor", 6, [5.5], 0.029, 0.46],
  ],
  // A hymn-like texture: longer bowed notes, and distant bells at the phrase ends.
  les_anges: [
    ["bass", "bass", 4, [0], 0.048, 1.28],
    ["strings", "tenor", 8, [0, 2, 4], 0.044, 1.8],
    ["bell", "alto", 8, [6], 0.024, 0.85],
  ],
};

// [lowest MIDI pitch, attack seconds, release seconds, [frequency ratio, level, decay seconds]*]
// Each timbre folds the part into its own register rather than adding new chord tones.
const TIMBRES = {
  // Keep the bass pulse audible on small speakers that lose the fundamental.
  bass: [36, 0.020, 0.12, [[1, 0.61, 0.52], [2, 0.29, 0.32], [3, 0.10, 0.16]]],
  pizz: [55, 0.007, 0.10, [[1, 0.64, 0.16], [2, 0.24, 0.075], [3, 0.12, 0.039]]],
  celesta: [72, 0.006, 0.24, [[1, 0.71, 0.25], [2, 0.20, 0.12], [4.06, 0.09, 0.049]]],
  bell: [79, 0.004, 0.32, [[1, 0.54, 0.25], [2.01, 0.24, 0.16], [2.76, 0.14, 0.088], [4.07, 0.08, 0.053]]],
  strings: [53, 0.14, 0.16, [[1, 0.48, Infinity], [1.003, 0.16, Infinity], [2, 0.26, Infinity], [3, 0.10, Infinity]]],
};

function addNote(out, sr, at, gate, type, pitch, gain) {
  const [low, attackS, releaseS, partials] = TIMBRES[type];
  const hz = midiHz(low + (((pitch - low) % 12) + 12) % 12);
  const attack = Math.max(1, Math.min(attackS, gate * 0.45) * sr);
  const release = Math.max(1, releaseS * sr);
  const held = gate * sr;
  const count = Math.min(out.length - at, Math.ceil(held + release));
  // Two-pole sine oscillators, with each partial decaying at its own rate. Avoid trig/exp in
  // the sample loop; skip harmonics beyond Nyquist even at unusually low render rates.
  for (const [ratio, weight, decay] of partials) {
    if (hz * ratio >= sr * 0.5) continue;
    const step = 2 * Math.PI * hz * ratio / sr;
    const damp = Math.exp(-1 / (decay * sr));
    const c = 2 * Math.cos(step) * damp, d = damp * damp;
    let last = -Math.sin(step) * gain * weight / damp, next = 0;
    for (let i = 0; i < count; i++) {
      const env = i < attack ? i / attack : i < held ? 1 : Math.max(0, 1 - (i - held) / release);
      out[at + i] += next * env;
      const prev = last;
      last = next;
      next = c * next - d * prev;
    }
  }
}

/** A deterministic mono stem at `sr`, exactly `length` samples. `tutti` is in seconds (0 if no solo). */
export function renderAccompaniment(score, piece, sr, length, tutti = 0) {
  const out = new Float32Array(length);
  if (!Object.hasOwn(ARRANGEMENTS, piece) || !length || !score.notes.length) return out;
  const beatS = 60 / score.bpm;
  const from = Math.max(0, tutti) / beatS;
  const first = Math.ceil(Math.max(0, tutti) * sr);
  if (first >= length || from >= score.beats) return out;
  let rendered = false;
  for (const [type, part, every, offsets, gain, gate] of ARRANGEMENTS[piece]) {
    const line = score.notes.filter((n) => n.part === part);
    let idx = 0;
    for (let bar = from; bar < score.beats; bar += every) {
      for (const offset of offsets) {
        const beat = bar + offset;
        const at = Math.max(first, Math.round(beat * beatS * sr));
        if (at >= length) break;
        while (idx < line.length && line[idx].start + line[idx].beats <= beat + 1e-8) idx++;
        const n = line[idx];
        if (!n || n.start > beat + 1e-8) continue; // don't fill a part's rest
        const hold = Math.min(gate, n.start + n.beats - beat) * beatS;
        if (hold <= 0) continue;
        addNote(out, sr, at, hold, type, n.midi, gain * (0.65 + 0.35 * n.level));
        rendered = true;
      }
    }
  }
  if (rendered) {
    // Keep the ensemble about 4–5 dB below the voices after the solo.
    for (let i = first; i < length; i++) out[i] *= 8;
    reverb(out, 0.20, sr); // same small room as the voices, a touch drier
    const tail = Math.min(length, Math.max(1, Math.round(0.08 * sr)));
    for (let i = 0; i < tail; i++) out[length - tail + i] *= (tail - 1 - i) / tail;
  }
  return out;
}
