// KitsumiZen content script. Mirrors settings onto <html> attributes (zen.css does
// the hiding) and draws the optional custom pointer inside the player element.
(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  const root = document.documentElement;
  const { DEFAULTS, POINTERS, normalize, pointerLayout, hotkeyOf } = globalThis.KZ;
  const TRAIL_LEN = 9;
  const MAX_PARTICLES = 48;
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

  // Zen applies when enabled, and (in "fullscreen" scope) only while fullscreen.
  const zenOn = () => S.enabled && (S.scope === "always" || !!document.fullscreenElement);

  function apply() {
    flag("data-kitsumizen", zenOn());
    flag("data-kz-seek", S.hideSeek);
    flag("data-kz-speed", S.hideSpeed);
    flag("data-kz-captions", S.hideCaptions);
    flag("data-kz-page", S.hidePage);
    root.setAttribute("data-kz-cursor", S.cursor);
    root.style.setProperty("--kz-color", S.cursorColor);
    root.style.setProperty("--kz-size", `${S.cursorSize}px`);
    root.style.setProperty("--kz-opacity", S.cursorOpacity / 100);
    syncCursor();
  }
  document.addEventListener("fullscreenchange", apply);

  // ---------- custom pointer ----------
  // box (.kz-cursor, fills the player)
  //   particles / trail dots
  //   ptr (.kz-ptr)       translate to the mouse   (JS, every frame)
  //     flip (.kz-flip)   face left/right          (CSS transition)
  //       tilt (.kz-tilt) sway with velocity       (JS, every frame)
  //         anim (.kz-anim) hop / spin             (CSS keyframes)
  //           shape (.kz-shape) art; shrinks while pressed
  let box, ptr, flip, tilt, shape, img;
  let L = null; // current pointerLayout()
  let trail = [];
  let active = false, raf = 0, idleTimer = 0, moveTimer = 0;
  let mx = 0, my = 0, tx = 0, ty = 0, cx = 0, cy = 0, px = 0, py = 0;
  let player = null, snap = true;
  let facing = 1, faceAcc = 0, angle = 0, travelled = 0, particles = 0;

  function build() {
    box = el("kz-cursor kz-off");
    ptr = el("kz-ptr", box);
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
    [root, "pointerleave", hide, false],
  ];

  function syncCursor() {
    L = zenOn() ? pointerLayout(S) : null;
    if (L && !active) {
      active = true;
      if (!box) build();
      for (const [t, type, fn, cap] of listeners) t.addEventListener(type, fn, cap);
    } else if (!L && active) {
      active = false;
      for (const [t, type, fn, cap] of listeners) t.removeEventListener(type, fn, cap);
      cancelAnimationFrame(raf); raf = 0;
      clearTimeout(idleTimer);
      clearTimeout(moveTimer);
      box.remove();
    }
    if (!active) return;

    box.dataset.style = S.cursor;
    box.dataset.kind = L.kind;
    box.dataset.motion = L.motion;
    box.style.setProperty("--kz-psize", `${L.size}px`);
    box.style.setProperty("--kz-hx", L.hot[0]);
    box.style.setProperty("--kz-hy", L.hot[1]);
    box.classList.toggle("kz-tip", S.cursor === "custom" && S.customHotspot === "tip");

    if (L.kind === "img") {
      const src = S.cursor === "custom" ? S.cursorImage : api.runtime.getURL(POINTERS[S.cursor].img);
      if (img.getAttribute("src") !== src) img.src = src;
      if (img.parentNode !== shape) shape.appendChild(img);
    } else img.remove();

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
      box.insertBefore(dot, ptr);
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

  function setFacing(dir) {
    if (dir === facing) return;
    facing = dir;
    flip.style.setProperty("--kz-flip", dir);
  }

  function onMove(e) {
    if (e.pointerType === "touch") return;
    const p = e.target instanceof Element ? e.target.closest(".html5-video-player") : null;
    if (!p) return hide();
    if (box.parentNode !== p) { p.appendChild(box); snap = true; }
    player = p;
    const dx = e.clientX - mx;
    mx = e.clientX; my = e.clientY;
    if (snap || box.classList.contains("kz-off")) { snap = true; measure(); }
    box.classList.remove("kz-off");
    wake();

    if (L.motion === "face" || L.motion === "hop") {
      // Turn around only after a deliberate move, not on jitter.
      faceAcc = faceAcc * 0.7 + dx;
      if (Math.abs(faceAcc) > 6) setFacing(Math.sign(faceAcc) === L.faces ? 1 : -1);
    }
    box.classList.add("kz-moving");
    clearTimeout(moveTimer);
    moveTimer = setTimeout(() => box.classList.remove("kz-moving"), 150);

    if (!raf) raf = requestAnimationFrame(tick);
  }

  // Player-relative target position; measured once per frame, not per event.
  function measure() {
    const r = player.getBoundingClientRect();
    tx = mx - r.left;
    ty = my - r.top;
    if (snap) {
      cx = px = tx; cy = py = ty; snap = false;
      trail.forEach((t) => { t.x = tx; t.y = ty; });
    }
  }

  function tick() {
    raf = 0;
    if (!active || box.classList.contains("kz-off")) return;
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
      const spacing = 10 + S.cursorSize * 0.35;
      while (travelled > spacing) {
        travelled -= spacing;
        spawnTrailParticle();
      }
    }

    if (busy) raf = requestAnimationFrame(tick);
  }

  // One short-lived element animated entirely by CSS (see .kz-p in pointer.css).
  // Trails respect the cap; click effects (`force`) are bounded and always shown.
  function particle(type, x, y, vars, force = false) {
    if (particles >= MAX_PARTICLES && !force) return;
    particles++;
    const p = el(`kz-p kz-p-${type}`);
    p.style.setProperty("--x", `${x.toFixed(1)}px`);
    p.style.setProperty("--y", `${y.toFixed(1)}px`);
    for (const k in vars) p.style.setProperty(`--${k}`, vars[k]);
    p.addEventListener("animationend", () => { p.remove(); particles--; }, { once: true });
    box.insertBefore(p, ptr);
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

  function onDown(e) {
    if (!player || box.classList.contains("kz-off") || e.button !== 0) return;
    box.classList.add("kz-down");
    const s = S.cursorSize;
    if (S.clickEffect === "ripple") {
      const r = el("kz-ripple");
      r.style.setProperty("--x", `${tx}px`);
      r.style.setProperty("--y", `${ty}px`);
      r.addEventListener("animationend", () => r.remove(), { once: true });
      box.insertBefore(r, ptr);
    } else if (S.clickEffect === "burst") {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + rand(-0.2, 0.2), dist = s * rand(1.1, 1.8);
        particle("sparkle", tx, ty, {
          s: `${(s * rand(0.35, 0.55)).toFixed(1)}px`, dx: `${(Math.cos(a) * dist).toFixed(1)}px`,
          dy: `${(Math.sin(a) * dist).toFixed(1)}px`, r: `${rand(-180, 180)}deg`, d: `${rand(0.45, 0.65)}s`,
        }, true);
      }
    } else if (S.clickEffect === "poof") {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2, dist = s * rand(0.5, 1);
        particle("poof", tx, ty, {
          s: `${(s * rand(0.9, 1.4)).toFixed(1)}px`, dx: `${(Math.cos(a) * dist).toFixed(1)}px`,
          dy: `${(Math.sin(a) * dist - s * 0.3).toFixed(1)}px`, r: "0deg", d: `${rand(0.5, 0.75)}s`,
          s0: 0.4, s1: 1.5, o0: 0.9,
        }, true);
      }
    }
  }
  function onUp() { box?.classList.remove("kz-down"); }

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

  // Hotkey (default Alt+Shift+Z) toggles. Capture phase so YouTube can't swallow it.
  window.addEventListener("keydown", (e) => {
    if (hotkeyOf(e) === S.hotkey) {
      e.preventDefault();
      S.enabled = !S.enabled;
      apply();
      Promise.resolve().then(() => api.storage.local.set({ enabled: S.enabled })).catch(() => {});
    }
  }, true);
})();
