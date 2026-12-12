// Plays the duck choir's rendered voices (voice.js) with Web Audio, at a reasonable level, and
// gives the choir its clock: seconds since the first beat, from the audio clock when it sings,
// from the page's clock when it is silent (muted, no audio), so that the beaks keep time either way.
// Nothing touches AudioContext until unlock() or start().

const DEFAULT_VOLUME = 0.35;
// The player's volume (0..1, the game's 0.35) times this: the rendered choir peaks at -3 dBFS, so
// it comes out about as loud as the music, under Reachy's voice and the effects.
const MIX = 0.6;
const FADE_S = 0.25;

export function createChoirPlayer() {
  let ctx = null, master = null;
  let volume = DEFAULT_VOLUME, enabled = true;
  const level = () => (enabled ? volume * MIX : 0);

  function audio() {
    if (!ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
      } catch {
        return null;
      }
      master = ctx.createGain();
      master.gain.value = level();
      const lim = ctx.createDynamicsCompressor();
      lim.threshold.value = -14;
      lim.knee.value = 12;
      lim.ratio.value = 12;
      lim.attack.value = 0.003;
      lim.release.value = 0.2;
      master.connect(lim);
      lim.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  return {
    /** Whether the voices are to be rendered and heard at all (false when muted). */
    get enabled() {
      return enabled;
    },
    /**
     * Starts the piece `leadS` seconds from now: `samples` (a Float32Array at `sampleRate`, or
     * null for a silent choir). Returns { time() (seconds since the first beat, negative during
     * the count-in), stop() }.
     */
    start(samples, sampleRate, leadS) {
      const a = samples && enabled ? audio() : null;
      if (a && a.state === "running") {
        const buf = a.createBuffer(1, samples.length, sampleRate);
        buf.copyToChannel(samples, 0);
        const src = a.createBufferSource();
        src.buffer = buf;
        const g = a.createGain();
        src.connect(g);
        g.connect(master);
        const t0 = a.currentTime + leadS;
        src.start(t0);
        let stopped = false;
        return {
          time: () => a.currentTime - t0,
          stop() {
            if (stopped) return;
            stopped = true;
            const now = a.currentTime;
            g.gain.setValueAtTime(g.gain.value, now);
            g.gain.linearRampToValueAtTime(0, now + FADE_S);
            try {
              src.stop(now + FADE_S + 0.02);
            } catch {}
          },
        };
      }
      const t0 = performance.now() / 1000 + leadS;
      return { time: () => performance.now() / 1000 - t0, stop() {} };
    },
    setVolume(v) {
      volume = Math.min(1, Math.max(0, Number(v) || 0));
      if (master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.02);
    },
    setEnabled(on) {
      enabled = !!on;
      if (master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.02);
    },
    /** Call from the first key or click: browsers only start audio after a gesture. */
    unlock() {
      if (enabled) audio();
    },
  };
}
