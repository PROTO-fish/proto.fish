import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CHOIR_PIECES, soloOf } from "../choir-pieces.js";
import { parseMidi } from "./midi.js";
import { arrangeIntro } from "./introductions.js";
import { render, singer } from "./voice.js";

const cast = ["micro", "tiny", "twinB", "twinA", "big", "shy", "dancer", "woolly"];
const parts = ["tenor", "soprano", "alto", "tenor", "bass", "alto", "alto", "bass"];
for (const [piece, file] of Object.entries(CHOIR_PIECES)) {
  test(`${piece}: continuous lead, layered harmony and return to the original score`, () => {
    const score = parseMidi(readFileSync(new URL(`../../assets/${file}`, import.meta.url)));
    const { notes, tutti } = soloOf(score);
    const lines = cast.map((id, i) => [
      ...(id === "micro" ? notes : []),
      ...score.notes.filter(n => n.start >= tutti && n.part === parts[i]),
    ]);
    const original = structuredClone(lines);
    const featuredAt = arrangeIntro(piece, lines, cast, tutti);
    assert.deepEqual(featuredAt(0), ["micro"]);
    assert.deepEqual(lines[0], original[0]);
    assert.ok(lines.filter(line => line[0].start < tutti).length >= 3);
    for (const [i, line] of lines.entries()) {
      assert.deepEqual(line.filter(n => n.start >= tutti), original[i].filter(n => n.start >= tutti));
      for (const [j, n] of line.entries()) {
        assert.ok(Number.isFinite(n.midi) && n.beats > 0 && n.level > 0);
        if (j) assert.ok(line[j - 1].start + line[j - 1].beats <= n.start);
      }
    }
    for (let b = 0; b < tutti; b += 0.25) {
      const active = cast.filter((id, i) => lines[i].some(n => n.start <= b && b < n.start + n.beats));
      assert.deepEqual(new Set(active), new Set(featuredAt(b)));
    }
    assert.equal(featuredAt(tutti), undefined);
    if (piece !== "jingle_bells") return;
    const sr = 24000;
    const [left, right] = render(score, lines.map((notes, i) => ({
      ...singer(i, parts[i], i), notes, pan: [0, -0.16, -0.07, 0.07, 0.16][i] ?? 0,
    })), { sr, introS: tutti * 60 / score.bpm });
    const energy = (ch, a, b) => ch.subarray(a * sr, b * sr).reduce((sum, v) => sum + v * v, 0);
    assert.ok(energy(left, 2.2, 2.7) > energy(right, 2.2, 2.7));
    assert.ok(energy(right, 6, 8) > energy(left, 6, 8));
    assert.deepEqual(left.subarray(sr * 12), right.subarray(sr * 12));
  });
}
