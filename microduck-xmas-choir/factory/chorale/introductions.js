// Micro keeps the MIDI melody. These small counter-lines only fill the opening
// before the four parts enter. Each note is [start beat, beats, MIDI pitch, level?].
const introductions = {
  // In F: Tiny's turn, the twins in fifths, then Big under the cadence.
  jingle_bells: {
    tiny: [[6, 1, 69], [7, 0.5, 72], [7.5, 0.5, 69]],
    twinB: [[8, 2, 65], [10, 2, 62], [12, 4, 65], [24, 2, 65], [26, 2, 65], [28, 4, 64]],
    twinA: [[8, 2, 60], [10, 2, 58], [12, 4, 60], [24, 2, 60], [26, 2, 62], [28, 4, 60]],
    big: [[16, 4, 46], [20, 4, 41], [24, 2, 50], [26, 2, 43], [28, 4, 48]],
  },
  // Three rising wishes in G. Each answer picks up the rhythm of the previous
  // one, then the three little voices gather on the last 'Happy New Year'.
  we_wish_you: {
    shy: [[4, 1, 59, 0.28], [5, 1, 59], [6, 1, 57, 0.3], [18, 1, 57], [19, 1, 60], [20, 2, 62], [22, 2, 59]],
    dancer: [[10, 1, 62], [11, 0.5, 57], [11.5, 0.5, 59], [12, 1, 57], [19, 1, 55], [20, 2, 57], [22, 2, 55]],
    tiny: [[16, 1, 64, 0.4], [17, 0.5, 60, 0.35], [17.5, 0.5, 62, 0.35], [18, 1, 59, 0.3], [22, 2, 62, 0.33]],
  },
  // In D: the twins answer the quick 'fa-la-la' in short, overlapping pairs.
  // Tiny joins on the last D, an octave above Micro, rather than a new solo.
  deck_the_halls: {
    twinB: [[6, 1, 57, 0.28], [7, 1, 59], [8, 0.5, 59], [8.5, 0.5, 62], [9, 1, 59], [12, 1, 59], [13, 1, 57], [14, 2, 57]],
    twinA: [[8, 1, 55, 0.27], [9, 0.5, 59], [9.5, 0.5, 55], [10, 1.5, 57], [11.5, 0.5, 55], [12, 1, 55], [13, 1, 52], [14, 2, 54]],
    tiny: [[13, 0.5, 64, 0.31], [13.5, 0.5, 67, 0.33], [14, 2, 74, 0.28]],
  },
  // F sharp, with a half-beat pickup. Big holds the roots while Tiny sings a
  // restrained inner line. Leave air between the two statements of the title.
  o_tannenbaum: {
    big: [[1.5, 1.5, 51, 0.27], [3.5, 3, 54, 0.32], [6.5, 1, 47, 0.32], [7.5, 1, 51], [8.5, 2, 49], [10.5, 1.5, 54, 0.3]],
    tiny: [[3.5, 2.5, 61, 0.29], [6, 0.5, 61, 0.27], [6.5, 2, 63, 0.32], [8.5, 1, 59, 0.3], [9.5, 1, 61, 0.33], [10.5, 1.5, 61, 0.3]],
  },
  // In F: a small choir builds from the bottom up, the final chord opening
  // out to an octave above Micro. Stagger the entries, not the melody.
  les_anges: {
    big: [[4, 2, 48, 0.27], [6, 2, 53, 0.29], [8, 1, 53], [9, 1, 48], [10, 2, 53], [12, 2, 48], [14, 2, 41]],
    woolly: [[6, 2, 60, 0.26], [8, 1, 57, 0.3], [9, 3, 60, 0.3], [12, 1, 60], [13, 1, 58], [14, 2, 57]],
    shy: [[8, 1, 65, 0.23], [9, 1, 64, 0.26], [10, 2, 65, 0.29], [12, 1, 65, 0.31], [13, 1, 64], [14, 2, 60]],
    tiny: [[14, 2, 77, 0.2]],
  },
};

// Derive the lighting and listening cues from these same notes. The renderer
// and the beaks consume the same per-duck lines, including all the MIDI rests.
export function arrangeIntro(piece, lines, cast, tuttiBeat) {
  const parts = introductions[piece];
  if (!parts || !cast.includes("micro") || !tuttiBeat) return null;
  const entries = Object.entries(parts);
  if (entries.some(([id, notes]) => !cast.includes(id) || notes.some(([start, beats]) => start + beats > tuttiBeat))) return null;
  const boundaries = new Set([0]);
  for (const [id, notes] of entries) {
    const i = cast.indexOf(id);
    const harmony = notes.map(([start, beats, midi, level = id === "tiny" ? 0.48 : 0.35]) => {
      boundaries.add(start);
      boundaries.add(start + beats);
      return { start, beats, midi, level };
    });
    lines[i] = harmony.concat(lines[i]);
  }
  const cues = [...boundaries].sort((a, b) => a - b).map(beat => ({
    beat,
    ids: ["micro", ...entries.filter(([, notes]) => notes.some(([start, beats]) => start <= beat && beat < start + beats)).map(([id]) => id)],
  }));
  return beat => beat < tuttiBeat ? cues.findLast(c => c.beat <= Math.max(0, beat)).ids : undefined;
}
