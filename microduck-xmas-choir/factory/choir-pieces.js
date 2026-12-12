// The carols the duck choir can sing (#143), by the name `settings.choirPiece` gives them: the
// file in web/assets/, written by scripts/choir-carols.mjs (Les anges: scripts/build-choir-midi.mjs);
// and what a solo is in a score.

export const CHOIR_PIECES = {
  we_wish_you: "choir-we-wish-you.mid",
  jingle_bells: "choir-jingle-bells.mid",
  deck_the_halls: "choir-deck-the-halls.mid",
  o_tannenbaum: "choir-o-tannenbaum.mid",
  les_anges: "choir-les-anges.mid",
};
export const DEFAULT_CHOIR_PIECE = "we_wish_you";

/** The piece to sing: the one named when it exists, else the default. */
export const choirPiece = (name) => (Object.hasOwn(CHOIR_PIECES, name ?? "") ? name : DEFAULT_CHOIR_PIECE);

/**
 * The solo of a score: the soprano's notes before the first note of any other part (in beats),
 * or null when everybody starts together. `tutti`: where the whole choir comes in.
 */
export function soloOf(score) {
  const others = score.notes.filter((n) => n.part !== "soprano");
  const tutti = others.length ? Math.min(...others.map((n) => n.start)) : 0;
  const notes = score.notes.filter((n) => n.part === "soprano" && n.start < tutti);
  return tutti > 0 && notes.length ? { tutti, notes } : null;
}
