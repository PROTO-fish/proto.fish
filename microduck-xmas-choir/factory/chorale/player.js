// Plays the duck choir's rendered voices (voice.js) with Web Audio, at a reasonable level, and
// gives the choir its clock: seconds since the first beat, from the audio clock when it sings,
// from the page's clock when it is silent (muted, no audio), so that the beaks keep time either way.
// Nothing touches AudioContext until unlock() or start().

const DEFAULT_VOLUME = 0.35;
// The player's volume (0..1, the game's 0.35) times this: the rendered choir peaks at -3 dBFS, so
// it comes out about as loud as the music, under Reachy's voice and the effects.
const MIX = 0.6;
const FADE_S = 0.25;
// Leave a few render quanta to queue both starts, even when resuming late.
const START_GUARD_S = 0.02;
// A tiny silent WAV: played in a loop from the first gesture, it moves older iOS out of the
// "ambient" audio session that the silent switch mutes.
const SILENT_WAV =
  "data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==";

export function createChoirPlayer() {
  let ctx = null, master = null;
  let volume = DEFAULT_VOLUME, enabled = true, accompaniment = true;
  const backingGains = new Set();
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
    /** Whether the mix is audible (a muted transport can still play at gain zero). */
    get enabled() {
      return enabled;
    },
    /**
     * Starts the piece `leadS` seconds from now. Voices are mono or a [left, right] pair;
     * `backing` is a mono Float32Array of the same length. Pass null voices for a clock only.
     * Returns { time() (seconds since the first beat, negative before playback), stop() }.
     */
    start(voices, sampleRate, leadS, backing = null) {
      const channels = Array.isArray(voices) ? voices : [voices];
      const samples = channels[0];
      const page = performance.now() / 1000 + leadS; // the page's clock until the audio runs
      const a = samples?.length ? audio() : null;
      let src = null, band = null, g = null, t0 = null, startAt = null, stopped = false, expiry = null;
      const unwatch = () => {
        if (expiry === null) return;
        clearTimeout(expiry);
        expiry = null;
        a.removeEventListener("statechange", onState);
      };
      const play = () => {
        if (stopped || src) return;
        const lengthS = samples.length / sampleRate;
        if (performance.now() / 1000 - page >= lengthS) return;
        const source = (data) => {
          const buf = a.createBuffer(data.length, samples.length, sampleRate);
          data.forEach((ch, i) => buf.copyToChannel(ch, i));
          const node = a.createBufferSource();
          node.buffer = buf;
          return node;
        };
        const vocalSource = source(channels);
        const instruments = backing?.length === samples.length ? source([backing]) : null;
        // Read both clocks after copying the buffers, and give both sources the same start/seek.
        const late = performance.now() / 1000 - page, now = a.currentTime;
        const origin = now - late, when = Math.max(now + START_GUARD_S, origin);
        const offset = when - origin;
        if (offset >= lengthS) return;
        src = vocalSource;
        band = instruments;
        t0 = origin;
        startAt = when;
        g = a.createGain();
        src.connect(g);
        g.connect(master);
        if (band) {
          const gain = a.createGain();
          gain.gain.value = Number(accompaniment);
          backingGains.add(gain);
          band.connect(gain);
          gain.connect(g);
          band.onended = () => {
            backingGains.delete(gain);
            gain.disconnect();
          };
        }
        src.start(when, offset);
        band?.start(when, offset);
      };
      const onState = () => {
        if (a.state === "running") {
          unwatch();
          play();
        } else if (a.state === "closed") unwatch();
      };
      if (a?.state === "running") play();
      else if (a && a.state !== "closed") {
        // Audio can be blocked until a gesture. Run on the page clock in the meantime, then
        // seek both stems to the same point if the context wakes before the piece ends.
        expiry = setTimeout(unwatch, Math.max(0, (leadS + samples.length / sampleRate) * 1000));
        a.addEventListener("statechange", onState);
      }
      return {
        time: () => (t0 === null ? performance.now() / 1000 - page : a.currentTime - t0),
        stop() {
          if (stopped) return;
          stopped = true;
          unwatch();
          if (!src) return;
          const now = a.currentTime;
          let end = now;
          if (now >= startAt) {
            g.gain.setValueAtTime(g.gain.value, now);
            g.gain.linearRampToValueAtTime(0, now + FADE_S);
            end += FADE_S + 0.02;
          }
          for (const node of [src, band]) {
            try {
              node?.stop(end);
            } catch {}
          }
        },
      };
    },
    setAccompaniment(on) {
      accompaniment = !!on;
      for (const gain of backingGains) gain.gain.setTargetAtTime(Number(accompaniment), ctx.currentTime, 0.02);
    },
    setVolume(v) {
      volume = Math.min(1, Math.max(0, Number(v) || 0));
      if (master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.02);
    },
    setEnabled(on) {
      enabled = !!on;
      if (master) {
        master.gain.setTargetAtTime(level(), ctx.currentTime, 0.02);
        if (enabled && ctx.state !== "running" && ctx.state !== "closed") ctx.resume().catch(() => {});
      }
    },
    /** Call from the first key or click: browsers only start audio after a gesture. */
    unlock() {
      const a = audio();
      if (a) prime(a);
    },
  };
}
