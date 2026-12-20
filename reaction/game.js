// Reaction Time rules: the round's state machine and the statistics. No DOM,
// so the tests in test/ can load them with require(). In the browser they're
// on window.Reaction.
//
// A round is ATTEMPTS timed presses. The state is a plain object and next()
// returns a new one for each event:
//   idle    press to start an attempt (also after a result or "too soon")
//   waiting the random wait; pressing now is "too soon"
//   go      the screen has turned green; the press is timed
//   result  one attempt done, press for the next
//   early   pressed during the wait: doesn't count, press to retry
//   done    all ATTEMPTS done, press for a new round
(function (root) {
  const ATTEMPTS = 5;
  const MIN_WAIT = 1500;
  const MAX_WAIT = 5000;

  // A small seeded generator (mulberry32) for repeatable waits in tests.
  function seeded(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // A wait in [1500, 5000) ms.
  function randomDelay(random) {
    return MIN_WAIT + (random || Math.random)() * (MAX_WAIT - MIN_WAIT);
  }

  function initial() {
    return { phase: 'idle', times: [], last: null, delay: 0, goAt0: 0, goAt: 0 };
  }

  // Events:
  //   { type: 'press', t, delay }  a click/tap/key at time t; `delay` is the
  //                                wait to use if this press starts one
  //   { type: 'go', t }            the frame that turns the screen green
  //                                starts at t (the earliest it can show)
  //   { type: 'shown', t }         the next frame starts at t: by then the
  //                                green has been presented
  //   { type: 'cancel' }           the tab was hidden mid-attempt
  function next(s, ev) {
    const n = Object.assign({}, s, { times: s.times.slice() });
    switch (ev.type) {
      case 'press':
        if (s.phase === 'waiting') {
          n.phase = 'early';
        } else if (s.phase === 'go') {
          // Normally timed from `shown`. A press whose timestamp is before
          // it (it happened between the two frames) is timed from `go`.
          const from = ev.t >= s.goAt ? s.goAt : s.goAt0;
          n.last = Math.max(0, Math.round(ev.t - from));
          n.times.push(n.last);
          n.phase = n.times.length >= ATTEMPTS ? 'done' : 'result';
        } else {
          if (s.phase === 'done') n.times = [];
          n.phase = 'waiting';
          n.delay = ev.delay;
          n.last = null;
        }
        return n;
      case 'go':
        if (s.phase !== 'waiting') return s;
        n.phase = 'go';
        n.goAt0 = ev.t;
        n.goAt = ev.t;
        return n;
      case 'shown':
        if (s.phase !== 'go' || ev.t < s.goAt0) return s;
        n.goAt = ev.t;
        return n;
      case 'cancel':
        if (s.phase !== 'waiting' && s.phase !== 'go') return s;
        n.phase = 'idle';
        return n;
      default:
        return s;
    }
  }

  // { count, average, best, worst } of a list of times (ms), with null
  // statistics for an empty list. The average is rounded to whole ms.
  function stats(times) {
    if (!times.length) return { count: 0, average: null, best: null, worst: null };
    const sum = times.reduce(function (a, b) { return a + b; }, 0);
    return { count: times.length, average: Math.round(sum / times.length),
             best: Math.min.apply(null, times), worst: Math.max.apply(null, times) };
  }

  // Counts of times in `bins` buckets of `width` ms starting at `min`. The
  // first bucket also takes everything faster and the last everything
  // slower, so no time is ever left out. Labels: "<200", "200", …, "500+".
  function histogram(times, opts) {
    opts = Object.assign({ min: 150, width: 50, bins: 8 }, opts);
    const out = [];
    for (let i = 0; i < opts.bins; i++) {
      const from = opts.min + i * opts.width;
      out.push({
        from: i === 0 ? -Infinity : from,
        to: i === opts.bins - 1 ? Infinity : from + opts.width,
        label: i === 0 ? '<' + (from + opts.width) : i === opts.bins - 1 ? from + '+' : String(from),
        count: 0
      });
    }
    times.forEach(function (t) {
      const i = Math.min(opts.bins - 1, Math.max(0, Math.floor((t - opts.min) / opts.width)));
      out[i].count++;
    });
    return out;
  }

  const api = { ATTEMPTS: ATTEMPTS, MIN_WAIT: MIN_WAIT, MAX_WAIT: MAX_WAIT, seeded: seeded,
                randomDelay: randomDelay, initial: initial, next: next, stats: stats, histogram: histogram };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Reaction = api;
})(this);
