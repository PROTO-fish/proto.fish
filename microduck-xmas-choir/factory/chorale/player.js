// Plays the duck choir's rendered voices (voice.js) with Web Audio, at a reasonable level, and
// gives the choir its clock: seconds since the first beat, from the audio clock when it sings,
// from the page's clock when it is silent (muted, no audio), so that the beaks keep time either way.
// Nothing touches AudioContext until unlock() or start().

const DEFAULT_VOLUME = 0.35;
// The player's volume (0..1, the game's 0.35) times this: the rendered choir peaks at -3 dBFS, so
// it comes out about as loud as the music, under Reachy's voice and the effects.
const MIX = 0.6;
const FADE_S = 0.25;
// How long start() waits for a suspended or interrupted context (iOS) before singing silently.
const RESUME_WAIT_S = 1.5;
// A tiny silent WAV: played in a loop from the first gesture, it moves older iOS out of the
// "ambient" audio session that the silent switch mutes.
const SILENT_WAV =
  "data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==";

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
    if (ctx.state !== "running" && ctx.state !== "closed") ctx.resume().catch(() => {});
    return ctx;
  }

  let primed = false, keepAlive = null;
  // Inside a gesture: the playback session (not muted by the iPhone's silent switch), and a sound
  // started within the gesture, which some iOS versions need before the context really runs.
  function prime(a) {
    try {
      if (navigator.audioSession) navigator.audioSession.type = "playback";
    } catch {}
    try {
      const src = a.createBufferSource();
      src.buffer = a.createBuffer(1, 1, a.sampleRate);
      src.connect(a.destination);
      src.start(0);
    } catch {}
    if (primed) return;
    primed = true;
    if (!navigator.audioSession && typeof Audio === "function") {
      try {
        keepAlive = new Audio(SILENT_WAV);
        keepAlive.loop = true;
        keepAlive.setAttribute("playsinline", "");
        keepAlive.play()?.catch?.(() => {});
      } catch {}
    }
    // back from another app or a call: the context comes back suspended or interrupted
    globalThis.document?.addEventListener?.("visibilitychange", () => {
      if (document.visibilityState === "visible" && ctx && ctx.state !== "running" && ctx.state !== "closed")
        ctx.resume().catch(() => {});
    });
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
      const page = performance.now() / 1000 + leadS; // the page's clock until the audio runs
      let src = null, g = null, t0 = null, stopped = false;
      const play = () => {
        if (stopped || src) return;
        const late = performance.now() / 1000 - page; // seconds into the piece already
        if (late > samples.length / sampleRate) return;
        const buf = a.createBuffer(1, samples.length, sampleRate);
        buf.copyToChannel(samples, 0);
        src = a.createBufferSource();
        src.buffer = buf;
        g = a.createGain();
        src.connect(g);
        g.connect(master);
        t0 = a.currentTime - late;
        src.start(Math.max(a.currentTime, t0), Math.max(0, late));
      };
      if (a && a.state === "running") play();
      else if (a && a.state !== "closed") {
        // iOS: resume() may still be pending, or the context interrupted; wait a little for it
        const wait = Promise.race([
          a.resume().catch(() => {}),
          new Promise((r) => setTimeout(r, RESUME_WAIT_S * 1000)),
        ]);
        wait.then(() => {
          if (a.state === "running") play();
        });
      }
      return {
        time: () => (t0 === null ? performance.now() / 1000 - page : a.currentTime - t0),
        stop() {
          if (stopped) return;
          stopped = true;
          if (!src) return;
          const now = a.currentTime;
          g.gain.setValueAtTime(g.gain.value, now);
          g.gain.linearRampToValueAtTime(0, now + FADE_S);
          try {
            src.stop(now + FADE_S + 0.02);
          } catch {}
        },
      };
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
      if (!enabled) return;
      const a = audio();
      if (a) prime(a);
    },
  };
}
