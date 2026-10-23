// Meme sound effects, synthesized live with Web Audio (no audio files, no samples).
// Shared by the content script and the popup's preview button.
globalThis.KZSound = (() => {
  let ctx = null, bus = null;

  // Created lazily: browsers only allow audio after a user gesture (a click or key press).
  function audio() {
    if (!ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      // Gentle limiter: only catches peaks, so stacked sounds don't clip.
      bus = ctx.createDynamicsCompressor();
      bus.threshold.value = -6;
      bus.knee.value = 6;
      bus.ratio.value = 6;
      bus.attack.value = 0.003;
      bus.release.value = 0.2;
      bus.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  // Gain node with a quick attack and exponential decay.
  function env(c, out, t, attack, peak, decay) {
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.001, t + attack + decay);
    g.connect(out);
    return g;
  }

  function tone(c, out, { t, type = "sine", f0, f1, glide, attack = 0.005, peak = 0.8, decay }) {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + (glide ?? decay));
    o.connect(env(c, out, t, attack, peak, decay));
    o.start(t);
    o.stop(t + attack + decay + 0.05);
  }

  function noise(c, out, t, secs, filter) {
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * secs), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    src.connect(filter).connect(out);
    src.start(t);
  }

  function filter(c, type, freq, q = 1) {
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }

  const SOUNDS = {
    // bubbly blip
    pop: (c, out, t) => tone(c, out, { t, f0: 480, f1: 1500, glide: 0.05, peak: 1.6, decay: 0.12 }),

    // wooden cartoon bonk: falling knock + short click
    bonk: (c, out, t) => {
      tone(c, out, { t, type: "triangle", f0: 420, f1: 110, glide: 0.12, peak: 1.8, decay: 0.2 });
      noise(c, env(c, out, t, 0.002, 1.5, 0.05), t, 0.07, filter(c, "bandpass", 2200, 1.5));
    },

    // spring: rising pitch with fading wobble
    boing: (c, out, t) => {
      const o = c.createOscillator();
      o.frequency.setValueAtTime(130, t);
      o.frequency.exponentialRampToValueAtTime(390, t + 0.5);
      const lfo = c.createOscillator();
      lfo.frequency.value = 16;
      const depth = c.createGain();
      depth.gain.setValueAtTime(60, t);
      depth.gain.exponentialRampToValueAtTime(4, t + 0.55);
      lfo.connect(depth).connect(o.frequency);
      o.connect(env(c, out, t, 0.01, 1.2, 0.55));
      o.start(t); lfo.start(t);
      o.stop(t + 0.65); lfo.stop(t + 0.65);
    },

    // deep dramatic boom: distorted falling sub + rumble
    boom: (c, out, t) => {
      const shaper = c.createWaveShaper();
      const curve = new Float32Array(1024);
      for (let i = 0; i < curve.length; i++) {
        const x = (i / (curve.length - 1)) * 2 - 1;
        curve[i] = (9 * x) / (1 + 8 * Math.abs(x));
      }
      shaper.curve = curve;
      shaper.connect(env(c, out, t, 0.004, 0.7, 1.5));
      const o = c.createOscillator();
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(34, t + 0.8);
      o.connect(shaper);
      o.start(t); o.stop(t + 1.6);
      noise(c, env(c, out, t, 0.004, 0.5, 0.5), t, 0.6, filter(c, "lowpass", 280));
    },

    // party air horn: three blasts of a detuned sawtooth cluster
    airhorn: (c, out, t) => {
      for (const [start, len] of [[0, 0.12], [0.16, 0.12], [0.32, 0.6]]) {
        const s = t + start;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, s);
        g.gain.exponentialRampToValueAtTime(0.22, s + 0.015);
        g.gain.setValueAtTime(0.22, s + len - 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, s + len);
        const bp = filter(c, "bandpass", 1400, 0.6);
        bp.connect(g).connect(out);
        for (const f of [440, 446, 554, 659]) {
          const o = c.createOscillator();
          o.type = "sawtooth";
          o.frequency.setValueAtTime(f * 1.06, s);
          o.frequency.exponentialRampToValueAtTime(f, s + 0.05);
          o.connect(bp);
          o.start(s); o.stop(s + len + 0.02);
        }
      }
    },

    // ninja whoosh: band-passed noise sweeping up and back down
    whoosh: (c, out, t) => {
      const bp = filter(c, "bandpass", 300, 1.4);
      bp.frequency.setValueAtTime(300, t);
      bp.frequency.exponentialRampToValueAtTime(3200, t + 0.22);
      bp.frequency.exponentialRampToValueAtTime(700, t + 0.45);
      noise(c, env(c, out, t, 0.12, 4, 0.33), t, 0.5, bp);
    },

    // kawaii sparkle chime: quick major arpeggio
    chime: (c, out, t) => [1046.5, 1318.5, 1568, 2093].forEach((f, i) =>
      tone(c, out, { t: t + i * 0.07, f0: f, peak: 0.4, decay: 0.6 })),
    // 8-bit coin: two quick square blips
    coin: (c, out, t) => {
      tone(c, out, { t, type: "square", f0: 988, peak: 0.25, decay: 0.07 });
      tone(c, out, { t: t + 0.07, type: "square", f0: 1319, peak: 0.25, decay: 0.45 });
    },

    // sci-fi pew
    laser: (c, out, t) => tone(c, out, { t, type: "sawtooth", f0: 2400, f1: 140, glide: 0.22, peak: 0.45, decay: 0.26 }),

    // record scratch: two fast noise sweeps
    scratch: (c, out, t) => {
      for (const [d, a, b] of [[0, 400, 3600], [0.13, 3200, 500]]) {
        const bp = filter(c, "bandpass", a, 3);
        bp.frequency.setValueAtTime(a, t + d);
        bp.frequency.exponentialRampToValueAtTime(b, t + d + 0.12);
        noise(c, env(c, out, t + d, 0.01, 3, 0.12), t + d, 0.16, bp);
      }
    },

    // sad trombone: four sagging notes
    sad: (c, out, t) => [[233, 0], [220, 0.32], [208, 0.64], [196, 0.96]].forEach(([f, d], i) => {
      const lp = filter(c, "lowpass", 900, 0.7);
      lp.connect(env(c, out, t + d, 0.04, 0.5, i === 3 ? 0.9 : 0.3));
      const o = c.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(f, t + d);
      if (i === 3) { // last note wobbles and drops
        o.frequency.linearRampToValueAtTime(f * 0.92, t + d + 0.9);
        const lfo = c.createOscillator(), depth = c.createGain();
        lfo.frequency.value = 6; depth.gain.value = 5;
        lfo.connect(depth).connect(o.frequency);
        lfo.start(t + d); lfo.stop(t + d + 1);
      }
      o.connect(lp);
      o.start(t + d); o.stop(t + d + 1);
    }),

    // ba-dum-tss
    rimshot: (c, out, t) => {
      for (const d of [0, 0.14]) {
        tone(c, out, { t: t + d, type: "triangle", f0: 200, f1: 70, glide: 0.1, peak: 1.5, decay: 0.12 });
        noise(c, env(c, out, t + d, 0.002, 1, 0.08), t + d, 0.1, filter(c, "bandpass", 1900, 1));
      }
      noise(c, env(c, out, t + 0.32, 0.003, 0.9, 0.6), t + 0.32, 0.7, filter(c, "highpass", 5200));
    },

    // little cat/fox "meow": gliding voice through a moving formant
    meow: (c, out, t) => {
      const bp = filter(c, "bandpass", 700, 4);
      bp.frequency.setValueAtTime(700, t);
      bp.frequency.exponentialRampToValueAtTime(1800, t + 0.22);
      bp.frequency.exponentialRampToValueAtTime(900, t + 0.5);
      bp.connect(env(c, out, t, 0.05, 2.2, 0.45));
      const o = c.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(420, t);
      o.frequency.exponentialRampToValueAtTime(760, t + 0.2);
      o.frequency.exponentialRampToValueAtTime(380, t + 0.5);
      o.connect(bp);
      o.start(t); o.stop(t + 0.6);
    },

    // shop bell: inharmonic sine partials with a long ring
    bell: (c, out, t) => [[1, 0.5, 1.6], [2.76, 0.25, 1.1], [5.4, 0.12, 0.6]].forEach(([m, peak, decay]) =>
      tone(c, out, { t, f0: 880 * m, peak, decay })),

    // power-up: fast rising square arpeggio
    powerup: (c, out, t) => [262, 330, 392, 523, 659, 784, 1047, 1319].forEach((f, i) =>
      tone(c, out, { t: t + i * 0.055, type: "square", f0: f, peak: 0.18, decay: 0.12 })),

    // bubbles: three rising blips
    bubble: (c, out, t) => [0, 0.09, 0.19].forEach((d, i) =>
      tone(c, out, { t: t + d, f0: 260 + i * 90, f1: 900 + i * 250, glide: 0.07, peak: 1.2, decay: 0.1 })),

    // ta-da fanfare: short stab, then a held major chord
    tada: (c, out, t) => {
      for (const [start, len] of [[0, 0.14], [0.18, 0.7]]) {
        const bp = filter(c, "lowpass", 2400, 0.5);
        bp.connect(env(c, out, t + start, 0.02, 0.28, len));
        for (const f of [523, 659, 784, 1047]) {
          const o = c.createOscillator();
          o.type = "sawtooth";
          o.frequency.value = f;
          o.connect(bp);
          o.start(t + start); o.stop(t + start + len + 0.05);
        }
      }
    },
  };
  const NAMES = Object.keys(SOUNDS);

  // Play a sound by name ("random" picks one). Volume 0..100. Returns the name played.
  function play(name, volume = 60) {
    if (!name || name === "none" || volume <= 0) return null;
    if (name === "random") name = NAMES[Math.floor(Math.random() * NAMES.length)];
    if (!SOUNDS[name]) return null;
    const c = audio();
    if (!c) return null;
    const out = c.createGain();
    out.gain.value = Math.pow(volume / 100, 2);
    out.connect(bus);
    SOUNDS[name](c, out, c.currentTime + 0.01);
    setTimeout(() => out.disconnect(), 2500); // longest sound is ~1.6 s
    return name;
  }

  return { NAMES, play };
})();
