// Concert blocking, on the audio clock. The score lends the acting its breaths and accents;
// it does not drive the beak a second time. duck.js turns these cues into joint poses.
const TAU = 2 * Math.PI;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
function ease(lo, hi, x) {
  const t = clamp((x - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
}
const shape = (a, b, c, d, x) => ease(a, b, x) * (1 - ease(c, d, x));
const cycle = (x, period) => x - period * Math.floor((x + 0.5) / period);
const nod = (beat) => shape(-0.15, 0.06, 0.09, 0.43, cycle(beat, 1));

// [sway, accent, phase]: common section timing with room for individual interpretation.
const SECTION = {
  soprano: [0.81, 0.40, -0.07],
  alto: [0.48, 0.24, 0.10],
  tenor: [0.64, 0.52, 0.24],
  bass: [0.40, 0.66, 0.38],
};
// [commitment, pulse delay in beats, habitual head tilt]. The twins keep time together,
// but mirror each other; Shy underplays, Dancer leans in, and Big takes his time.
const CHARACTER = {
  micro: [1.12, -0.03, -0.14],
  tiny: [1.00, -0.05, 0.28],
  shy: [0.58, 0.12, -0.22],
  twinA: [0.86, 0.02, -0.32],
  twinB: [0.86, 0.02, 0.32],
  dancer: [1.28, -0.02, 0.18],
  fast: [1.02, -0.07, -0.10],
  big: [0.86, 0.11, 0.04],
};

function variation(id, index) {
  let n = 0;
  for (let i = 0; i < id.length; i++) n = (Math.imul(n, 31) + id.charCodeAt(i)) | 0;
  return ((n + 173 * index) & 127) / 127 - 0.5;
}

// Find a genuine phrase gap, not the tiny articulation between adjacent syllables. Binary
// search keeps a seek/restart identical to playing through and doesn't touch the audio cursor.
function inhale(notes, beat, beatS) {
  if (!notes?.length) return 0;
  let lo = 0, hi = notes.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (notes[mid].start <= beat) lo = mid + 1;
    else hi = mid;
  }
  const next = notes[lo], prev = notes[lo - 1];
  if (!next) return 0;
  const gap = prev ? (next.start - prev.start - 0.92 * prev.beats) * beatS : Infinity;
  if (gap < 0.19) return 0;
  const lead = Math.min(0.39, gap * 0.88);
  return shape(-lead, -lead * 0.28, -lead * 0.14, 0, (beat - next.start) * beatS);
}

/** Update one reusable voice state. `notes` are that duck's sorted line in beats; `tutti`
 * and `end` are in seconds. `open` and `reach` are supplied by the voice cursor and left intact. */
export function conduct(state, { id = "", index = 0, part, soloist, x = 0, seconds, beat, beatS, tutti, end, piece, notes, reduced, featured, focusX = 0, dt }) {
  if (featured) soloist = featured.includes(id);
  const individual = variation(id, index);
  const [commit, delay, tilt] = CHARACTER[id] ?? [0.92 + 0.22 * individual, 0.06 * individual, 0.46 * individual];
  const [swing, accent, phase] = SECTION[part] ?? SECTION.alto;
  const motion = reduced ? 0.22 : 1;
  const solo = tutti > 0;
  const entry = solo && !soloist ? tutti : 0;
  const playing = ease(entry - 0.15, entry + 0.45, seconds);
  const closing = 1 - ease(end - 0.16, end + 0.2, seconds);
  const listening = solo && !soloist
    ? ease(-0.45 + delay, 0.33 + delay, seconds) * (1 - ease(tutti - 0.64, tutti - 0.08, seconds))
    : 0;
  const lead = solo && soloist ? 1 - ease(tutti - 0.14, tutti + 0.36, seconds) : 0;
  const waltz = piece === "o_tannenbaum";
  const meter = waltz ? 3 : 4;
  const time = beat - delay, flowing = piece === "les_anges" || waltz ? 0.78 : 1;
  const downbeat = shape(-0.17, 0.07, 0.14, 0.52, cycle(time, meter));
  const rhythm = part === "bass" ? 0.26 * nod(time) + 0.74 * downbeat : 0.8 * nod(time) + 0.2 * downbeat;
  const phrase = (1 - 0.25 * lead) * swing * Math.sin(TAU * ((beat - phase - delay) / meter));
  const alive = ease(-0.4, 0, seconds) * closing;
  const after = seconds - end;
  const late = id === "clumsy" && !soloist;
  const bowT = after - (late ? 0.27 : 0) - 0.03 * individual;
  const bow = shape(0.20, 0.49, 0.69, 1.17, bowT);

  state.beat = seconds < 0 ? 0 : clamp(motion * commit * playing * closing * accent * flowing * rhythm, 0, 1);
  state.sway = clamp(motion * commit * (playing * closing * phrase + 0.09 * alive * Math.sin(seconds * 1.6 + individual * 4)), -1, 1);
  const look = motion * (0.68 * Math.tanh((focusX - x) / 2.2) * listening
    + (late ? -0.28 * Math.tanh(x / 2.2) * shape(0.16, 0.28, 0.39, 0.52, after) : 0));
  state.look = featured ? look + ((state.look ?? 0) - look) * Math.exp(-12 * dt) : look;
  state.tilt = motion * tilt * alive;
  state.breath = motion * commit * closing * inhale(notes, beat, beatS);
  state.poise = motion * (0.34 * lead * playing * closing + 0.8 * shape(0.02, 0.14, 0.2, 0.36, bowT)
    + 0.44 * (late ? shape(1.23, 1.41, 1.44, 1.58, after) : shape(0.98, 1.22, 1.27, 1.55, bowT)));
  state.bow = bow * (reduced ? 0.26 : soloist ? 1 : 0.86 + 0.10 * individual);
  state.reduced = !!reduced;
  return state;
}
