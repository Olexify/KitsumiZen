// KitsumiZen content script. Mirrors settings onto <html> attributes (zen.css does
// the hiding), draws the optional custom pointer inside the player element and
// fires meme effects (meme.js, sounds.js) on click or hotkey.
(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  const root = document.documentElement;
  const { DEFAULTS, POINTERS, normalize, pointerLayout, memeFx, hotkeyOf } = globalThis.KZ;
  const { KZMeme, KZSound, KZPet, KZ } = globalThis;
  const TRAIL_LEN = 9;
  let S = normalize();

  const flag = (name, on) =>
    on ? root.setAttribute(name, "") : root.removeAttribute(name);
  const el = (cls, parent) => {
    const e = document.createElement("div");
    e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  };
  const rand = (a, b) => a + Math.random() * (b - a);

  // This script also runs on other sites when the pointer area is "every website";
  // there it only draws the pointer.
  const isYouTube = /(^|\.)youtube(-nocookie)?\.com$/.test(location.hostname);

  // Zen applies when enabled, and (in "fullscreen" scope) only while fullscreen.
  const zenOn = () => isYouTube && S.enabled && (S.scope === "always" || !!document.fullscreenElement);
  // The pointer swap is independent of zen: it applies wherever its area reaches.
  const pointerHere = () => isYouTube || S.pointerArea === "everywhere";
  const pageMode = () => S.pointerArea !== "player";

  function apply() {
    if (isYouTube) {
      flag("data-kitsumizen", zenOn());
      flag("data-kz-seek", S.hideSeek);
      flag("data-kz-speed", S.hideSpeed);
      flag("data-kz-captions", S.hideCaptions);
      flag("data-kz-page", S.hidePage);
    }
    // Hide the real cursor (over the player, or the whole page) for any non-system pointer.
    if (pointerHere() && S.cursor !== "system") root.setAttribute("data-kz-hidecursor", pageMode() ? "page" : "player");
    else root.removeAttribute("data-kz-hidecursor");
    if (pointerHere()) {
      root.style.setProperty("--kz-color", S.cursorColor);
      root.style.setProperty("--kz-size", `${S.cursorSize}px`);
      root.style.setProperty("--kz-opacity", S.cursorOpacity / 100);
    }
    root.setAttribute("data-kz-perf", S.perf);
    syncCursor();
    KZPet.sync(S, pointerHere());
    if (isYouTube) KZMeme.syncOverlay(S, zenOn());
  }
  document.addEventListener("fullscreenchange", apply);

  // ---------- pointer + effect layer ----------
  // box (.kz-cursor, fills the player)
  //   fx (.kz-fx): particles, ripples, reactions (under the pointer)
  //   pw (.kz-pointer): trail dots + the pointer; hides off-player and when idle
  //     ptr (.kz-ptr)       translate to the mouse   (JS, every frame)
  //       flip (.kz-flip)   face left/right          (CSS transition)
  //         tilt (.kz-tilt) sway with velocity       (JS, every frame)
  //           anim (.kz-anim) hop / spin             (CSS keyframes)
  //             shape (.kz-shape) art; shrinks while pressed
  let box, fx, pw, ptr, flip, tilt, shape, img;
  let L = null; // current pointerLayout(), or null when only meme effects are on
  let trail = [];
  let active = false, raf = 0, idleTimer = 0, moveTimer = 0;
  let mx = 0, my = 0, tx = 0, ty = 0, cx = 0, cy = 0, px = 0, py = 0, w = 0, h = 0;
  let host = null; // element the layer is attached to: the player, or the page in page mode
  let player = null; // player under the mouse (target of meme effects)
  let snap = true;
  let lastTarget = null;
  let facing = 1, faceAcc = 0, angle = 0, travelled = 0, particles = 0;

  function build() {
    box = el("kz-cursor kz-off");
    fx = el("kz-fx", box);
    pw = el("kz-pointer", box);
    ptr = el("kz-ptr", pw);
    flip = el("kz-flip", ptr);
    tilt = el("kz-tilt", flip);
    shape = el("kz-shape", el("kz-anim", tilt));
    img = document.createElement("img");
    img.className = "kz-img";
    img.alt = "";
    img.draggable = false;
  }

  const listeners = [
    [window, "pointermove", onMove, true],
    [window, "pointerdown", onDown, true],
    [window, "pointerup", onUp, true],
    [window, "wheel", onWheel, { capture: true, passive: true }],
    [root, "pointerleave", hide, false],
  ];

  function syncCursor() {
    L = pointerHere() ? pointerLayout(S) : null;
    const want = !!L || (zenOn() && (memeFx(S) || S.combos.some((x) => x.hotkey)));
    if (want && !active) {
      active = true;
      if (!box) build();
      for (const [t, type, fn, cap] of listeners) t.addEventListener(type, fn, cap);
    } else if (!want && active) {
      active = false;
      for (const [t, type, fn, cap] of listeners) t.removeEventListener(type, fn, cap);
      if (img) KZ.blink(img, "");
      cancelAnimationFrame(raf); raf = 0;
      clearTimeout(idleTimer);
      clearTimeout(moveTimer);
      box.remove();
    }
    if (!active) return;

    box.dataset.kind = L ? L.kind : "none";
    box.classList.toggle("kz-page", pageMode());
    if (!L) { trail.forEach((t) => t.el.remove()); trail = []; return; }

    box.dataset.style = S.cursor;
    box.dataset.motion = L.motion;
    box.dataset.hop = S.hopMode;
    box.style.setProperty("--kz-hop-h", S.hopHeight / 100);
    box.style.setProperty("--kz-hop-s", S.hopSpeed / 100);
    box.style.setProperty("--kz-psize", `${L.size}px`);
    box.dataset.flip = S.flipMode;
    setFacing(facing); // re-validates against the flip mode (and refreshes the point)
    applyHot();
    box.style.setProperty("--kz-hy", L.hot[1]);
    box.style.setProperty("--kz-px", L.pivot[0]);
    box.style.setProperty("--kz-py", L.pivot[1]);
    box.classList.toggle("kz-tip", S.cursor === "custom" && S.customHotspot === "tip");

    if (L.live) {
      img.remove();
      KZ.blink(img, "");
      Live.attach(shape);
    } else {
      Live.detach();
      if (L.kind === "img") {
        const src = S.cursor === "custom" ? S.cursorImage : api.runtime.getURL(POINTERS[S.cursor].img);
        if (img.getAttribute("src") !== src) img.src = src;
        if (img.parentNode !== shape) shape.appendChild(img);
        const def = POINTERS[S.cursor];
        KZ.blink(img, def.blink && S.cursor !== "custom" && KZ.PERF[S.perf].life ? api.runtime.getURL(def.blink) : "");
      } else { img.remove(); KZ.blink(img, ""); }
    }

    if (L.motion !== "face" && L.motion !== "hop") setFacing(1);
    if (L.motion !== "sway") { angle = 0; tilt.style.transform = ""; }

    // trail dots exist only for the comet style
    const n = S.cursor === "trail" ? TRAIL_LEN : 0;
    while (trail.length > n) trail.pop().el.remove();
    while (trail.length < n) {
      const dot = el("kz-t");
      const k = 1 - (trail.length + 1) / (TRAIL_LEN + 1);
      dot.style.opacity = (0.55 * k).toFixed(3);
      dot.style.scale = (0.25 + 0.75 * k).toFixed(3);
      pw.insertBefore(dot, ptr);
      trail.push({ el: dot, x: cx, y: cy });
    }
  }

  function hide() { box?.classList.add("kz-off"); }

  // Fade the pointer out after `idleHide` seconds without movement.
  function wake() {
    box.classList.remove("kz-idle");
    clearTimeout(idleTimer);
    if (S.idleHide > 0) idleTimer = setTimeout(() => box.classList.add("kz-idle"), S.idleHide * 1000);
  }

  // Mirror mode: turning around swaps the mouse point to the mirrored spot (e.g. the other ear).
  function applyHot() {
    if (!L) return;
    const mirrored = S.flipMode === "mirror" && facing === -1;
    box.style.setProperty("--kz-hx", mirrored ? 1 - L.hot[0] : L.hot[0]);
  }
  function setFacing(dir) {
    if (S.flipMode === "none") dir = 1;
    if (dir === facing) return;
    facing = dir;
    flip.style.setProperty("--kz-flip", dir);
    applyHot();
  }

  // In page mode the layer is fixed to the viewport; in fullscreen it must live inside
  // the fullscreen element to be visible.
  function pageHost() {
    const fs = document.fullscreenElement;
    return fs && !(fs instanceof HTMLVideoElement) ? fs : root;
  }

  function attachTo(el) {
    if (box.parentNode !== el) { el.appendChild(box); snap = true; }
    host = el;
  }

  function onMove(e) {
    if (e.pointerType === "touch") return;
    const p = e.target instanceof Element ? e.target.closest(".html5-video-player") : null;
    player = p;
    if (pageMode()) attachTo(pageHost());
    else if (p) attachTo(p);
    else return hide();
    const dx = e.clientX - mx;
    mx = e.clientX; my = e.clientY;
    if (snap || box.classList.contains("kz-off")) { snap = true; measure(); }
    box.classList.remove("kz-off");
    if (!L) return;
    wake();
    if (L.live) {
      Live.moved();
      if (e.target !== lastTarget) { // hovering something clickable makes her curious
        lastTarget = e.target;
        Live.hover(e.target instanceof Element && !!e.target.closest('a[href], button, [role="button"], [role="link"], input, textarea, select, summary, label'));
      }
    }

    if (L.motion === "face" || L.motion === "hop") {
      // Turn around only after a deliberate move, not on jitter.
      faceAcc = faceAcc * 0.7 + dx;
      if (Math.abs(faceAcc) > 6) setFacing(Math.sign(faceAcc) === L.faces ? 1 : -1);
    }
    box.classList.add("kz-moving");
    clearTimeout(moveTimer);
    moveTimer = setTimeout(() => box.classList.remove("kz-moving"), S.hopMode === "moving" ? S.hopStop * 1000 : 150);

    if (!raf) raf = requestAnimationFrame(tick);
  }

  // Player-relative target position; measured once per frame, not per event.
  function measure() {
    const r = box.classList.contains("kz-page")
      ? { left: 0, top: 0, width: innerWidth, height: innerHeight }
      : host.getBoundingClientRect();
    tx = mx - r.left;
    ty = my - r.top;
    w = r.width;
    h = r.height;
    if (snap) {
      cx = px = tx; cy = py = ty; snap = false;
      trail.forEach((t) => { t.x = tx; t.y = ty; });
    }
  }

  function tick() {
    raf = 0;
    if (!active || !L || box.classList.contains("kz-off")) return;
    measure();
    const f = L.eased ? 0.22 : 1;
    cx += (tx - cx) * f;
    cy += (ty - cy) * f;
    ptr.style.transform = `translate(${cx}px, ${cy}px)`;
    const vx = cx - px, vy = cy - py;
    px = cx; py = cy;
    let busy = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.1;

    if (L.motion === "sway") {
      const target = Math.max(-28, Math.min(28, vx * 1.6));
      angle += (target - angle) * 0.2;
      if (Math.abs(angle) < 0.05) angle = 0;
      tilt.style.transform = `rotate(${angle.toFixed(2)}deg)`;
      if (angle) busy = true;
    }

    let lx = cx, ly = cy;
    for (const t of trail) {
      t.x += (lx - t.x) * 0.4;
      t.y += (ly - t.y) * 0.4;
      t.el.style.transform = `translate(${t.x}px, ${t.y}px)`;
      if (Math.abs(lx - t.x) + Math.abs(ly - t.y) > 0.1) busy = true;
      lx = t.x; ly = t.y;
    }

    if (S.particles !== "none") {
      travelled += Math.hypot(vx, vy);
      const spacing = (10 + S.cursorSize * 0.35) * KZ.PERF[S.perf].gap;
      while (travelled > spacing) {
        travelled -= spacing;
        spawnTrailParticle();
      }
    }

    if (L.live && Live.frame(vx, vy)) busy = true;

    if (busy) raf = requestAnimationFrame(tick);
  }

  // ---------- Live Kitsumi: moods and an eye that follows the motion ----------
  // Layers (pointers/live/): base, eye-*, pupil (moves), mouth-*, extra-*.
  // Moods come from how the mouse behaves: speed (excited), circling (dizzy), shaking (annoyed, then crying),
  // a sudden stop (startled), clicks (wink / happy; double click: love; rapid clicks: giggles), holding the
  // button (cool), hovering something clickable (curious), a long pause (yawn, then sleep), scrolling (eye looks
  // up / down) and the first move after a while away (hello).
  const Live = (() => {
    const MOODS = { // eye, mouth, extra
      calm: ["normal", "smile", ""], excited: ["star", "open", ""], wink: ["wink", "open", "love"],
      happy: ["happy", "laugh", ""], dizzy: ["dizzy", "wavy", "dizzy"], sleepy: ["sleepy", "sleep", "sleepy"],
      shock: ["shock", "o", "sweat"],
      curious: ["up", "hmm", "think"], annoyed: ["pout", "pout", "pout"], giggle: ["lol", "laugh", ""],
      love: ["heart", "open", "love"], cool: ["shades", "smirk", "cool"], cry: ["cry", "cry", "cry"], yawn: ["sleepy", "o", ""],
    };
    const BASIC = new Set(["calm", "excited", "wink", "happy", "dizzy", "sleepy", "shock"]);
    // liveReact: "full" (all moods), "basic" (the original seven), "off" (always calm; the eye still follows)
    const allowed = (m) => S.liveReact === "full" || (S.liveReact === "basic" && BASIC.has(m)) || m === "calm";
    const url = (n) => api.runtime.getURL(`pointers/live/${n}.svg`);
    let layers = null, mood = "", until = 0, back = 0, sleepTimer = 0, yawnTimer = 0, holdTimer = 0, lookTimer = 0;
    let speed = 0, turn = 0, dir = null, lx = 0, ly = 0, hovering = false;
    let fast = 0, lastSign = 0, revs = [], lastAnnoyed = 0, clicks = [], lastMove = 0, preloaded = false;

    function layer(name) {
      const i = document.createElement("img");
      i.className = `kz-img kz-live-${name}`;
      i.alt = "";
      i.draggable = false;
      return i;
    }
    function attach(shape) {
      if (!layers) {
        layers = { base: layer("base"), eye: layer("eye"), pupil: layer("pupil"), mouth: layer("mouth"), extra: layer("extra") };
        layers.base.src = url("base");
        layers.pupil.src = url("pupil");
      }
      if (!preloaded) { // load every mood's art once so switching never flickers
        preloaded = true;
        const files = new Set();
        for (const [e, m, x] of Object.values(MOODS)) { files.add(`eye-${e}`); files.add(`mouth-${m}`); if (x) files.add(`extra-${x}`); }
        for (const f of files) new Image().src = url(f);
      }
      for (const k of ["base", "eye", "pupil", "mouth", "extra"]) if (layers[k].parentNode !== shape) shape.appendChild(layers[k]);
      if (!mood) set("calm");
      moved();
    }
    function detach() {
      if (!layers) return;
      Object.values(layers).forEach((l) => l.remove());
      clearTimeout(sleepTimer); clearTimeout(yawnTimer); clearTimeout(holdTimer); clearTimeout(back);
      mood = "";
    }
    // Returns false when the reaction level does not allow this mood.
    function set(m, ms = 0) {
      if (!allowed(m)) return false;
      if (ms) { until = performance.now() + ms; clearTimeout(back); back = setTimeout(settle, ms); }
      if (m === mood) return true;
      mood = m;
      const [eye, mouth, extra] = MOODS[m];
      layers.eye.src = url(`eye-${eye}`);
      layers.pupil.hidden = eye !== "normal";
      layers.mouth.src = url(`mouth-${mouth}`);
      layers.extra.hidden = !extra;
      if (extra) layers.extra.src = url(`extra-${extra}`);
      return true;
    }
    // The resting mood: curious over something clickable, excited when moving fast, else calm.
    const base = () => (hovering && allowed("curious") ? "curious" : speed > 14 ? "excited" : "calm");
    // Back to the resting mood once a reaction is over.
    function settle() { if (performance.now() >= until && layers) set(base()); }

    // Any movement: greet after a while away, wake up (startled if asleep), restart the yawn / doze timers.
    function moved() {
      if (!layers) return;
      const now = performance.now();
      if (mood === "sleepy") set("shock", 500);
      else if (lastMove && now - lastMove > 6000) set("happy", 900); // hello again
      lastMove = now;
      clearTimeout(sleepTimer); clearTimeout(yawnTimer);
      yawnTimer = setTimeout(() => set("yawn", 1500), 4500);
      sleepTimer = setTimeout(() => set("sleepy"), 7000);
    }

    // The pointer moved over something clickable (or left it).
    function hover(on) {
      if (!layers || on === hovering) return;
      hovering = on;
      if (performance.now() >= until) set(base());
    }

    // Per frame while moving; returns true while the eye is still easing.
    function frame(vx, vy) {
      if (!layers) return false;
      const now = performance.now();
      const v = Math.hypot(vx, vy);
      speed = speed * 0.85 + v * 0.15;
      // Circling fast winds up `turn`; enough of it makes her dizzy (with a head spin).
      if (v > 3) {
        const d = Math.atan2(vy, vx);
        if (dir !== null) {
          let delta = d - dir;
          delta -= Math.round(delta / (2 * Math.PI)) * 2 * Math.PI;
          if (Math.abs(delta) < 1.3) turn += delta; // a sharp reversal is shaking, not circling
        }
        dir = d;
      }
      // How easily she gets dizzy: loops needed (radians) and how fast the winding-up fades.
      const [need, fade] = { off: [Infinity, 0.99], hard: [5 * Math.PI, 0.985], normal: [3 * Math.PI, 0.99], easy: [1.5 * Math.PI, 0.995] }[S.dizzy];
      turn *= fade; // unwinds when she stops circling
      if (Math.abs(turn) > need && mood !== "dizzy" && allowed("dizzy")) { // normal: ~1.5 quick loops
        turn = 0;
        set("dizzy", S.dizzyTime * 1000);
        box.classList.remove("kz-dizzy");
        void box.offsetWidth;
        box.classList.add("kz-dizzy");
        setTimeout(() => box.classList.remove("kz-dizzy"), 950);
      }
      // Shaking the mouse side to side annoys her; keep going and she cries.
      if (Math.abs(vx) > 7) {
        const s = Math.sign(vx);
        if (lastSign && s !== lastSign) revs.push(now);
        lastSign = s;
      }
      revs = revs.filter((t) => now - t < 650);
      if (revs.length >= 4 && mood !== "annoyed" && mood !== "cry" && mood !== "dizzy") {
        revs = [];
        const again = now - lastAnnoyed < 5000;
        lastAnnoyed = now;
        set(again ? "cry" : "annoyed", 1500);
      }
      // A sudden stop after a fast move startles her.
      fast = Math.max(fast * 0.92, v);
      if (v < 0.5 && fast > 20) { fast = 0; if (!["dizzy", "annoyed", "cry"].includes(mood)) set("shock", 450); }
      if (now >= until) set(base());
      // Eye looks the way she is moving.
      const k = v > 0.5 ? Math.min(1, v / 6) * 1.6 / v : 0;
      lx += (vx * k - lx) * 0.25;
      ly += (vy * k - ly) * 0.25;
      if (Math.abs(lx) < 0.02 && Math.abs(ly) < 0.02 && !v) lx = ly = 0;
      layers.pupil.style.setProperty("--lx", lx.toFixed(2));
      layers.pupil.style.setProperty("--ly", ly.toFixed(2));
      return lx !== 0 || ly !== 0;
    }

    // Scrolling: the eye glances up or down for a moment.
    function look(dy) {
      if (!layers || mood !== "calm" && mood !== "excited" && mood !== "curious") return;
      lx = 0; ly = Math.sign(dy) * 1.8;
      layers.pupil.style.setProperty("--lx", "0");
      layers.pupil.style.setProperty("--ly", ly);
      clearTimeout(lookTimer);
      lookTimer = setTimeout(() => { lx = ly = 0; layers?.pupil.style.setProperty("--ly", "0"); }, 450);
    }

    // Clicks: one is a wink or a happy face, a quick double click is love, rapid clicking tickles her.
    function clicked() {
      if (!layers) return;
      const now = performance.now();
      clicks = clicks.filter((t) => now - t < 700);
      clicks.push(now);
      if (clicks.length >= 4 && set("giggle", 1400)) { clicks = []; return; }
      if (clicks.length === 2 && now - clicks[0] < 380 && set("love", 1000)) return;
      set(Math.random() < 0.6 ? "wink" : "happy", 700);
    }

    // Holding the button down for a moment makes her put on her shades.
    function down() {
      if (!layers) return;
      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => set("cool", 1600), 650);
    }
    function up() { clearTimeout(holdTimer); }

    return { attach, detach, moved, frame, clicked, hover, look, down, up };
  })();

  // One short-lived element animated entirely by CSS (see .kz-p in pointer.css).
  // Trails respect the cap; click effects (`force`) are bounded and always shown.
  const EASE = { petal: "ease-in", poof: "ease-out" };
  function particle(type, x, y, vars, force = false) {
    if (particles >= KZ.PERF[S.perf].cap && !force) return;
    particles++;
    const p = el(`kz-p kz-p-${type}`);
    for (const k of ["s", "c", "kz-color"]) if (vars[k] !== undefined) p.style.setProperty(`--${k}`, vars[k]);
    const n = (k, dflt) => (vars[k] === undefined ? dflt : parseFloat(vars[k]));
    fx.appendChild(p);
    KZ.fly(p, { x, y, dx: n("dx", 0), dy: n("dy", 0), r: n("r", 0), s0: n("s0", 1), s1: n("s1", 0.2), o0: n("o0", 1), d: n("d", 0.8), ease: EASE[type] })
      .then(() => { p.remove(); particles--; });
  }

  function spawnTrailParticle() {
    const s = S.cursorSize;
    if (S.particles === "sparkles") {
      particle("sparkle", cx + rand(-4, 4), cy + rand(-4, 4), {
        s: `${(s * rand(0.35, 0.6)).toFixed(1)}px`, dx: `${rand(-8, 8)}px`, dy: `${rand(-10, 6)}px`,
        r: `${rand(-90, 90)}deg`, d: `${rand(0.5, 0.85)}s`,
      });
    } else if (S.particles === "petals") {
      particle("petal", cx, cy, {
        s: `${(s * rand(0.4, 0.6)).toFixed(1)}px`, dx: `${rand(-18, 18)}px`, dy: `${rand(24, 48)}px`,
        r: `${rand(120, 300) * (Math.random() < 0.5 ? -1 : 1)}deg`, d: `${rand(0.9, 1.4)}s`, s1: 0.7,
      });
    } else if (S.particles === "hearts") {
      particle("heart", cx + rand(-4, 4), cy, {
        s: `${(s * rand(0.4, 0.6)).toFixed(1)}px`, dx: `${rand(-10, 10)}px`, dy: `${rand(-34, -20)}px`,
        r: `${rand(-20, 20)}deg`, d: `${rand(0.7, 1.1)}s`, s1: 0.6,
      });
    }
  }

  function clickEffect(x, y, kind = S.clickEffect) {
    const s = S.cursorSize;
    if (kind === "ripple") {
      const r = el("kz-ripple");
      r.style.setProperty("--x", `${x}px`);
      r.style.setProperty("--y", `${y}px`);
      r.addEventListener("animationend", () => r.remove(), { once: true });
      fx.appendChild(r);
    } else if (kind === "burst") {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + rand(-0.2, 0.2), dist = s * rand(1.1, 1.8);
        particle("sparkle", x, y, {
          s: `${(s * rand(0.35, 0.55)).toFixed(1)}px`, dx: `${(Math.cos(a) * dist).toFixed(1)}px`,
          dy: `${(Math.sin(a) * dist).toFixed(1)}px`, r: `${rand(-180, 180)}deg`, d: `${rand(0.45, 0.65)}s`,
        }, true);
      }
    } else if (kind === "poof") {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2, dist = s * rand(0.5, 1);
        particle("poof", x, y, {
          s: `${(s * rand(0.9, 1.4)).toFixed(1)}px`, dx: `${(Math.cos(a) * dist).toFixed(1)}px`,
          dy: `${(Math.sin(a) * dist - s * 0.3).toFixed(1)}px`, r: "0deg", d: `${rand(0.5, 0.75)}s`,
          s0: 0.4, s1: 1.5, o0: 0.9,
        }, true);
      }
    } else if (kind === "shockwave") {
      for (const [delay, scale] of [[0, 3.2], [0.09, 4.4]]) {
        const r = el("kz-ripple kz-shock");
        r.style.setProperty("--x", `${x}px`);
        r.style.setProperty("--y", `${y}px`);
        r.style.setProperty("--sc", scale);
        r.style.animationDelay = `${delay}s`;
        r.addEventListener("animationend", () => r.remove(), { once: true });
        fx.appendChild(r);
      }
    } else if (kind === "fireworks") {
      for (const [delay, n, reach] of [[0, 14, 2.2], [0.18, 10, 1.4]]) {
        setTimeout(() => {
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2, dist = s * reach * rand(0.85, 1.15);
            particle("sparkle", x, y, {
              s: `${(s * rand(0.3, 0.5)).toFixed(1)}px`, dx: `${(Math.cos(a) * dist).toFixed(1)}px`,
              dy: `${(Math.sin(a) * dist + s * 0.5).toFixed(1)}px`, r: `${rand(-90, 90).toFixed(0)}deg`,
              d: `${rand(0.7, 1).toFixed(2)}s`, s1: 0.4, "kz-color": CONFETTI[i % CONFETTI.length],
            }, true);
          }
        }, delay * 1000);
      }
    } else if (kind === "emoji") {
      KZMeme.emojiBurst(fx, x, y, s * 0.9, S);
    } else if (BURSTS[kind]) {
      const { type, size, fall } = BURSTS[kind];
      const n = Math.max(3, Math.round(BURSTS[kind].n * KZ.PERF[S.perf].burst));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3), dist = s * rand(1.2, 2.4);
        particle(type, x, y, {
          s: `${(s * rand(size[0], size[1])).toFixed(1)}px`, dx: `${(Math.cos(a) * dist).toFixed(1)}px`,
          dy: `${(Math.sin(a) * dist + s * fall).toFixed(1)}px`, r: `${rand(-360, 360).toFixed(0)}deg`,
          d: `${rand(0.6, 1).toFixed(2)}s`, s1: 0.5, c: CONFETTI[i % CONFETTI.length],
        }, true);
      }
    }
  }
  // Particle bursts for the click effect: type, count, size range (x pointer size), gravity.
  const BURSTS = {
    petals: { type: "petal", n: 10, size: [0.45, 0.7], fall: 0.9 },
    hearts: { type: "heart", n: 9, size: [0.45, 0.7], fall: -0.4 },
    confetti: { type: "confetti", n: 18, size: [0.3, 0.45], fall: 1.2 },
    flowers: { type: "flower", n: 8, size: [0.5, 0.75], fall: 0.3 },
    stars: { type: "star", n: 10, size: [0.4, 0.7], fall: 0.4 },
    bubbles: { type: "bubble", n: 9, size: [0.35, 0.75], fall: -1.1 },
  };
  const CONFETTI = ["#ff4fa3", "#ffd400", "#29d3ff", "#7dff4f", "#ff8a3d", "#b06bff"];

  // Reaction + sound + screen effect at (x, y) in layer coordinates, aimed at player `p`.
  // Combos: timed chains of effects (see parseSteps in defaults.js).
  function runCombo(combo, p, x, y) {
    const r = p.getBoundingClientRect();
    const off = box.classList.contains("kz-page") ? r : { left: 0, top: 0 };
    for (const st of KZ.parseSteps(combo.steps)) {
      setTimeout(() => {
        if (!active || !box?.isConnected) return;
        if (st.kind === "sound") KZSound.play(st.arg, S.soundVolume > 0 ? S.soundVolume : 60);
        else if (st.kind === "words") KZMeme.reaction(fx, x, y, w, h, { ...S, reaction: "words", reactionWords: st.arg || S.reactionWords });
        else if (st.kind === "emoji") KZMeme.reaction(fx, x, y, w, h, { ...S, reaction: "emoji", emojiSet: st.arg });
        else if (st.kind === "sticker") KZMeme.reaction(fx, x, y, w, h, { ...S, reaction: "stickers", reactionSticker: st.arg === "random" ? "" : st.arg });
        else if (st.kind === "fx") KZMeme.screenFx(p, x - off.left, y - off.top, st.arg);
        else if (st.kind === "click") clickEffect(x, y, st.arg);
      }, st.at);
    }
  }

  function fireMeme(p, x, y, combo = S.combos.find((c) => c.name === S.comboOnClick)) {
    if (combo) return runCombo(combo, p, x, y);
    if (S.reaction !== "none") KZMeme.reaction(fx, x, y, w, h, S);
    KZSound.play(S.sound, S.soundVolume);
    const r = p.getBoundingClientRect();
    const off = box.classList.contains("kz-page") ? r : { left: 0, top: 0 };
    KZMeme.screenFx(p, x - off.left, y - off.top, S.screenFx);
  }

  function onDown(e) {
    if (!host || box.classList.contains("kz-off") || e.button !== 0) return;
    measure();
    if (L) {
      box.classList.add("kz-down");
      if (L.live) { Live.clicked(); Live.down(); }
      if (L.motion === "hop" && S.hopMode === "click") { // two quick hops per click
        box.classList.remove("kz-hopping");
        void box.offsetWidth;
        box.classList.add("kz-hopping");
        setTimeout(() => box.classList.remove("kz-hopping"), (0.68 * 1000) / (S.hopSpeed / 100));
      }
      clickEffect(tx, ty);
    }
    if (player && zenOn() && S.fxOnClick && memeFx(S)) fireMeme(player, tx, ty);
  }
  function onUp() { box?.classList.remove("kz-down"); if (L?.live) Live.up(); }
  function onWheel(e) { if (L?.live && !box.classList.contains("kz-off")) Live.look(e.deltaY); }

  // Meme hotkey: fire at the mouse if it is over the player, else at the player's center.
  function memeHotkey(combo) {
    const over = player?.isConnected && box.isConnected && !box.classList.contains("kz-off");
    const p = over ? player : KZMeme.mainPlayer();
    if (!p) return;
    attachTo(pageMode() ? pageHost() : p);
    if (over) measure();
    else {
      const r = p.getBoundingClientRect();
      const page = box.classList.contains("kz-page");
      w = page ? innerWidth : r.width; h = page ? innerHeight : r.height;
      tx = (page ? r.left : 0) + r.width / 2; ty = (page ? r.top : 0) + r.height / 2;
    }
    fireMeme(p, tx, ty, combo);
  }

  // Popup "Try it" button: fire the meme effects and the click effect at the player's center.
  api.runtime.onMessage.addListener((msg, _sender, reply) => {
    if ((msg?.kz !== "test" && msg?.kz !== "combo") || !isYouTube) return;
    const combo = msg.kz === "combo" ? S.combos.find((x) => x.name === msg.name) : null;
    const ok = active && zenOn() && (combo || memeFx(S)) && !!KZMeme.mainPlayer();
    if (ok) { memeHotkey(combo); if (L && !combo) clickEffect(tx, ty); }
    if (ok || window === top) reply({ ok });
  });

  // Optional: stop clicks on the video from reaching YouTube (which would pause it),
  // so effects can be clicked freely while recording. Controls and links still work.
  function blockClick(e) {
    if (!S.lockClicks || !zenOn() || !(e.target instanceof Element)) return;
    if (!e.target.closest(".html5-video-player")) return;
    if (e.target.closest(".ytp-chrome-bottom, .ytp-chrome-top, .ytp-popup, .ytp-ad-module, a, button")) return;
    e.stopPropagation();
  }
  window.addEventListener("click", blockClick, true);
  window.addEventListener("dblclick", blockClick, true);

  // ---------- settings ----------
  apply(); // defaults immediately (no flash of UI), then saved values
  Promise.resolve()
    .then(() => api.storage.local.get(null))
    .then((res) => { S = normalize(res); apply(); })
    .catch(() => { /* storage unavailable: defaults stay */ });
  api.storage?.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    const next = { ...S };
    for (const k in changes) if (k in DEFAULTS) next[k] = changes[k].newValue;
    S = normalize(next);
    apply();
  });

  // Hotkeys (capture phase so YouTube can't swallow them):
  // toggle (default Alt+Shift+Z) and meme effects (default Alt+Shift+X).
  window.addEventListener("keydown", (e) => {
    const key = hotkeyOf(e);
    if (!isYouTube) return;
    if (key === S.hotkey) {
      e.preventDefault();
      S.enabled = !S.enabled;
      apply();
      Promise.resolve().then(() => api.storage.local.set({ enabled: S.enabled })).catch(() => {});
    } else if (key === S.fxHotkey && active && zenOn() && memeFx(S)) {
      e.preventDefault();
      memeHotkey();
    } else if (S.combos.some((x) => x.hotkey === key) && active && zenOn()) {
      e.preventDefault();
      memeHotkey(S.combos.find((x) => x.hotkey === key));
    } else if (key === S.cycleHotkey && pointerHere() && S.cursor !== "system" && S.cursor !== "hidden") {
      e.preventDefault();
      const list = Object.keys(POINTERS).filter((k) => k !== "custom");
      const next = list[(list.indexOf(S.cursor) + 1) % list.length];
      S.cursor = next;
      apply();
      Promise.resolve().then(() => api.storage.local.set({ cursor: next })).catch(() => {});
    } else if (key === S.stickerHotkey && zenOn() && S.sticker !== "none") {
      e.preventDefault();
      KZMeme.stickerHotkey(S);
    }
  }, true);
})();
