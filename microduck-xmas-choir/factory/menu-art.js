// Drawings of the start menu: one icon per workshop, one picture per carol of the concert. Plain SVG
// strings, no text in them.

// One icon per workshop, white on the bauble.
export const workshopIcons = {
  mail: `<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="14" y="26" width="72" height="50" rx="7" fill="#fff"/><path d="M16 30l34 26 34-26" fill="none" stroke="var(--b)" stroke-width="6" stroke-linejoin="round"/><circle cx="50" cy="60" r="8" fill="var(--b)"/><circle cx="50" cy="60" r="4" fill="#fff"/></svg>`,
  machine: `<svg viewBox="0 0 100 100" aria-hidden="true"><path fill="#fff" d="M44 12h12l2 10a29 29 0 0 1 8 3.4l8.6-5.6 8.5 8.5-5.6 8.6A29 29 0 0 1 81 46l10 2v12l-10 2a29 29 0 0 1-3.4 8l5.6 8.6-8.5 8.5-8.6-5.6A29 29 0 0 1 58 85l-2 10H44l-2-10a29 29 0 0 1-8-3.4l-8.6 5.6-8.5-8.5 5.6-8.6A29 29 0 0 1 19 62l-10-2V48l10-2a29 29 0 0 1 3.4-8l-5.6-8.6 8.5-8.5 8.6 5.6A29 29 0 0 1 42 22z" transform="translate(0 -4) scale(1 0.98)"/><circle cx="50" cy="50" r="13" fill="var(--b)"/></svg>`,
  wrap: `<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="18" y="42" width="64" height="44" rx="5" fill="#fff"/><rect x="13" y="32" width="74" height="14" rx="4" fill="#fff"/><rect x="45" y="32" width="10" height="54" fill="var(--b)"/><path d="M50 32c-6-14-24-18-24-6 0 6 12 6 24 6zM50 32c6-14 24-18 24-6 0 6-12 6-24 6z" fill="#fff" stroke="var(--b)" stroke-width="4" stroke-linejoin="round"/></svg>`,
  sleigh: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M12 78h64c10 0 14-6 14-12" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="M24 78v-10M62 78v-10" stroke="#fff" stroke-width="6"/><path d="M14 36c0-8 12-8 12 0v8h30l10-18c4-6 16-4 14 6l-8 32c-1 4-4 6-8 6H24c-6 0-10-4-10-10z" fill="#fff"/><circle cx="42" cy="34" r="12" fill="#fff" stroke="var(--b)" stroke-width="4"/></svg>`,
  flight: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M8 62c14-4 26-4 38 0M14 76c12-4 22-4 32 0M22 48c8-2 16-2 24 0" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity="0.8"/><path d="M68 18l7 15 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2z" fill="#fff" stroke="#fff" stroke-width="4" stroke-linejoin="round"/></svg>`,
  // the choir: two beamed notes
  choir: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M40 70V24l38-8v46" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round"/><path d="M40 28l38-8" stroke="var(--b)" stroke-width="3"/><ellipse cx="30" cy="72" rx="12" ry="9" fill="#fff" transform="rotate(-18 30 72)"/><ellipse cx="68" cy="64" rx="12" ry="9" fill="#fff" transform="rotate(-18 68 64)"/></svg>`,
};

// The concert's carols (choir), one picture each on its card: the colour of its ball, and its icon
// in white, as the workshops' baubles.
export const carolArt = {
  // a bell, its clapper and a bow
  jingle_bells: { color: "#e0a12a", svg: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 22c-15 0-24 12-24 28v12l-8 10h64l-8-10V50c0-16-9-28-24-28z" fill="#fff"/><circle cx="50" cy="80" r="7" fill="#fff"/><path d="M50 72h0" stroke="var(--b)" stroke-width="4"/><path d="M26 66h48" stroke="var(--b)" stroke-width="4" stroke-linecap="round"/><path d="M50 22c-8-10-20-12-20-4 0 5 10 5 20 4zM50 22c8-10 20-12 20-4 0 5-10 5-20 4z" fill="#fff" stroke="var(--b)" stroke-width="3" stroke-linejoin="round"/></svg>` },
  // a present, its ribbon and its bow
  we_wish_you: { color: "#d8343a", svg: `<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="20" y="44" width="60" height="40" rx="5" fill="#fff"/><rect x="15" y="34" width="70" height="13" rx="4" fill="#fff"/><path d="M50 34v50M15 40.5h70" stroke="var(--b)" stroke-width="8"/><path d="M50 34c-4-12-20-18-22-8-1 6 10 8 22 8zM50 34c4-12 20-18 22-8 1 6-10 8-22 8z" fill="#fff" stroke="var(--b)" stroke-width="3.5" stroke-linejoin="round"/></svg>` },
  // two holly leaves and three berries
  deck_the_halls: { color: "#2e9a55", svg: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M48 54C40 40 26 34 12 36c4 4 2 8 6 10-4 2-2 7-6 9 6 2 6 7 12 8 8 2 18 0 24-9z" fill="#fff"/><path d="M52 54c8-14 22-20 36-18-4 4-2 8-6 10 4 2 2 7 6 9-6 2-6 7-12 8-8 2-18 0-24-9z" fill="#fff"/><path d="M46 52C36 46 26 44 18 46M54 52c10-6 20-8 28-6" stroke="var(--b)" stroke-width="2.5" fill="none" stroke-linecap="round"/><circle cx="42" cy="64" r="8" fill="#fff" stroke="var(--b)" stroke-width="3"/><circle cx="58" cy="64" r="8" fill="#fff" stroke="var(--b)" stroke-width="3"/><circle cx="50" cy="74" r="8" fill="#fff" stroke="var(--b)" stroke-width="3"/></svg>` },
  // a fir tree, its trunk and its star
  o_tannenbaum: { color: "#1f7a6a", svg: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 20 30 46h10L24 66h12L18 84h64L64 66h12L60 46h10z" fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><rect x="44" y="84" width="12" height="9" rx="2" fill="#fff"/><path d="M50 6l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#fff"/><circle cx="42" cy="58" r="3.5" fill="var(--b)"/><circle cx="58" cy="72" r="3.5" fill="var(--b)"/><circle cx="54" cy="44" r="3" fill="var(--b)"/></svg>` },
  // a star and two sparkles
  les_anges: { color: "#3a6fc4", svg: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 14l10 22 24 3-18 16 5 24-21-12-21 12 5-24-18-16 24-3z" fill="#fff" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><path d="M82 64v16M74 72h16M18 18v12M12 24h12" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>` },
};
