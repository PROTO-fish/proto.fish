// Run with node --test factory/chorale/accompaniment.test.mjs from the choir directory.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CHOIR_PIECES, soloOf } from "../choir-pieces.js";
import { renderAccompaniment } from "./accompaniment.js";
import { parseMidi, PARTS } from "./midi.js";
import { render, singer } from "./voice.js";

const sr = 24000;
for (const [piece, file] of Object.entries(CHOIR_PIECES)) {
  test(piece, (t) => {
    const score = parseMidi(readFileSync(new URL(`../../assets/${file}`, import.meta.url)));
    const entrance = soloOf(score)?.tutti ?? 0;
    const tutti = entrance * (60 / score.bpm);
    const choir = render(score, PARTS.map((part, i) => singer(100 + i, part, i)), { sr });
    const start = performance.now();
    const backing = renderAccompaniment(score, piece, sr, choir.length, tutti);
    const ms = performance.now() - start;
    assert.ok(backing instanceof Float32Array);
    assert.equal(backing.length, choir.length);
    const first = Math.ceil(tutti * sr);
    assert.ok(backing.subarray(0, first).every((v) => v === 0));
    const onset = backing.findIndex((v) => v !== 0);
    assert.ok(onset >= first && onset / sr - tutti < 0.4, "backs the tutti entrance, not the solo");
    assert.ok(backing.at(-1) === 0, "tail fades to silence");
    let peak = 0, mix = 0, choirEnergy = 0, backingEnergy = 0;
    for (let i = first; i < choir.length; i++) {
      peak = Math.max(peak, Math.abs(backing[i]));
      mix = Math.max(mix, Math.abs(choir[i] + backing[i]));
      choirEnergy += choir[i] ** 2;
      backingEnergy += backing[i] ** 2;
    }
    const db = 10 * Math.log10(backingEnergy / choirEnergy);
    assert.ok(db > -6 && db < -3, "backing within 1.5 dB of the -4.5 dB mix target");
    assert.ok(peak < 0.55 && mix < 0.98, "headroom before the player compressor");
    t.diagnostic(`solo silent; backing ${db.toFixed(1)} dB relative to choir; peaks ${peak.toFixed(3)} backing / ${mix.toFixed(3)} mix; ${ms.toFixed(1)} ms`);
  });
}
