// Cancellable animation tasks driven by the render loop.
//
// run(tag, fn) starts `fn(task)` and returns a Promise that always resolves (never rejects):
// at the end of the animation, or as soon as the task is aborted (reset(), goTo(), a newer
// call). Inside fn, every wait goes through task.wait() / task.tween(), which throw ABORT when
// the task is aborted, so the function stops where it is; task.finally(fn) registers cleanups.
// A tween also completes on a timer, so a hidden page (no animation frames) never blocks a Promise.

export const ABORT = Symbol("factory-abort");

export const ease = {
  linear: (k) => k,
  in: (k) => k * k,
  out: (k) => 1 - (1 - k) * (1 - k),
  inOut: (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2),
  inOutCubic: (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2),
  outBack: (k) => {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * (k - 1) ** 3 + c1 * (k - 1) ** 2;
  },
  outBounce: (k) => {
    const n = 7.5625, d = 2.75;
    if (k < 1 / d) return n * k * k;
    if (k < 2 / d) return n * (k -= 1.5 / d) * k + 0.75;
    if (k < 2.5 / d) return n * (k -= 2.25 / d) * k + 0.9375;
    return n * (k -= 2.625 / d) * k + 0.984375;
  },
  sine: (k) => 0.5 - Math.cos(Math.PI * k) / 2,
};

export function createTasks(onFrame) {
  const live = new Set();

  function run(tag, fn) {
    const ctrl = new AbortController();
    const signal = ctrl.signal;
    const cleanups = [];
    const task = {
      tag,
      signal,
      abort: () => ctrl.abort(),
      get aborted() {
        return signal.aborted;
      },
      check() {
        if (signal.aborted) throw ABORT;
      },
      finally(f) {
        cleanups.push(f);
      },
      wait(ms) {
        return new Promise((resolve, reject) => {
          if (signal.aborted) return reject(ABORT);
          const onAbort = () => {
            clearTimeout(id);
            reject(ABORT);
          };
          const id = setTimeout(() => {
            signal.removeEventListener("abort", onAbort);
            resolve();
          }, Math.max(0, ms));
          signal.addEventListener("abort", onAbort, { once: true });
        });
      },
      // fn(easedK, rawK, dt) is called every frame for `ms`, then once with k = 1.
      tween(ms, f, easing = ease.inOut) {
        return new Promise((resolve, reject) => {
          if (signal.aborted) return reject(ABORT);
          const start = performance.now();
          let done = false, last = start;
          const finish = (ok) => {
            if (done) return;
            done = true;
            off();
            clearTimeout(safety);
            signal.removeEventListener("abort", onAbort);
            ok ? resolve() : reject(ABORT);
          };
          const step = () => {
            const now = performance.now();
            let k = ms <= 0 ? 1 : Math.min(1, (now - start) / ms);
            const dt = (now - last) / 1000;
            last = now;
            try {
              f(easing(k), k, dt);
            } catch (e) {
              console.warn("[factory] tween", e);
              k = 1;
            }
            if (k >= 1) finish(true);
          };
          const onAbort = () => finish(false);
          const off = onFrame(step);
          const safety = setTimeout(() => {
            if (done) return;
            try {
              f(easing(1), 1, 0);
            } catch {}
            finish(true);
          }, ms + 400);
          signal.addEventListener("abort", onAbort, { once: true });
          try {
            f(easing(0), 0, 0);
          } catch {}
        });
      },
      // Runs `fn(t, dt)` every frame until the task ends (aborted or finished).
      every(f) {
        const t0 = performance.now();
        let last = t0;
        const off = onFrame(() => {
          const now = performance.now();
          try {
            f((now - t0) / 1000, (now - last) / 1000);
          } catch (e) {
            console.warn("[factory] every", e);
            off();
          }
          last = now;
        });
        cleanups.push(off);
        return off;
      },
    };
    live.add(task);
    return new Promise((resolve) => {
      Promise.resolve()
        .then(() => fn(task))
        .catch((e) => {
          if (e !== ABORT) console.warn(`[factory] ${tag}`, e);
        })
        .finally(() => {
          live.delete(task);
          ctrl.abort();
          for (const f of cleanups.reverse()) {
            try {
              f();
            } catch (e) {
              console.warn("[factory] cleanup", e);
            }
          }
          resolve();
        });
    });
  }

  // Aborts every live task whose tag matches (string prefix, function, or all when omitted).
  function abort(match) {
    for (const t of [...live]) {
      const ok = match == null ? true : typeof match === "function" ? match(t.tag) : String(t.tag).startsWith(match);
      if (ok) t.abort();
    }
  }

  return { run, abort, live };
}
