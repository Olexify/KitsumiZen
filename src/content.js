// KitsumiZen content script. Mirrors settings onto <html> attributes (zen.css does
// the hiding), draws the optional custom pointer inside the player element and
// fires meme effects (meme.js, sounds.js) on click or hotkey.
(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  const root = document.documentElement;
  const { DEFAULTS, POINTERS, normalize, pointerLayout, memeFx, hotkeyOf } = globalThis.KZ;
  const { KZMeme, KZSound } = globalThis;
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
    syncCursor();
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
    [root, "pointerleave", hide, false],
  ];

  function syncCursor() {
    L = pointerHere() ? pointerLayout(S) : null;
    const want = !!L || (zenOn() && memeFx(S));
    if (want && !active) {
      active = true;
      if (!box) build();
      for (const [t, type, fn, cap] of listeners) t.addEventListener(type, fn, cap);
    } else if (!want && active) {
      active = false;
      for (const [t, type, fn, cap] of listeners) t.removeEventListener(type, fn, cap);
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

  function setFacing(dir) {
    if (dir === facing) return;
    facing = dir;
    flip.style.setProperty("--kz-flip", dir);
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
    fx.appendChild(p);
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

  function clickEffect(x, y) {
    const s = S.cursorSize;
    if (S.clickEffect === "ripple") {
      const r = el("kz-ripple");
      r.style.setProperty("--x", `${x}px`);
      r.style.setProperty("--y", `${y}px`);
      r.addEventListener("animationend", () => r.remove(), { once: true });
      fx.appendChild(r);
    } else if (S.clickEffect === "burst") {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + rand(-0.2, 0.2), dist = s * rand(1.1, 1.8);
        particle("sparkle", x, y, {
          s: `${(s * rand(0.35, 0.55)).toFixed(1)}px`, dx: `${(Math.cos(a) * dist).toFixed(1)}px`,
          dy: `${(Math.sin(a) * dist).toFixed(1)}px`, r: `${rand(-180, 180)}deg`, d: `${rand(0.45, 0.65)}s`,
        }, true);
      }
    } else if (S.clickEffect === "poof") {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2, dist = s * rand(0.5, 1);
        particle("poof", x, y, {
          s: `${(s * rand(0.9, 1.4)).toFixed(1)}px`, dx: `${(Math.cos(a) * dist).toFixed(1)}px`,
          dy: `${(Math.sin(a) * dist - s * 0.3).toFixed(1)}px`, r: "0deg", d: `${rand(0.5, 0.75)}s`,
          s0: 0.4, s1: 1.5, o0: 0.9,
        }, true);
      }
    }
  }

  // Reaction + sound + screen effect at (x, y) in layer coordinates, aimed at player `p`.
  function fireMeme(p, x, y) {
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
      clickEffect(tx, ty);
    }
    if (player && zenOn() && S.fxOnClick && memeFx(S)) fireMeme(player, tx, ty);
  }
  function onUp() { box?.classList.remove("kz-down"); }

  // Meme hotkey: fire at the mouse if it is over the player, else at the player's center.
  function memeHotkey() {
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
    fireMeme(p, tx, ty);
  }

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
    } else if (key === S.stickerHotkey && zenOn() && S.sticker !== "none") {
      e.preventDefault();
      KZMeme.stickerHotkey(S);
    }
  }, true);
})();
