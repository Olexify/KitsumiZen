// Companion pet: a small friend that lives on the page. It roams around the screen, follows the
// mouse or perches in a corner, sleeps when nothing happens and hops / shows hearts on clicks.
// It never takes clicks (pointer-events: none). Styles live in pet.css.
globalThis.KZPet = (() => {
  const api = globalThis.browser ?? globalThis.chrome;
  const { POINTERS } = globalThis.KZ;
  const rand = (a, b) => a + Math.random() * (b - a);

  let S = null, el = null, body = null, inner = null, img = null, zzz = null;
  let x = 0, y = 0, tx = 0, ty = 0; // top-left of the pet, and where it is heading
  let face = 1, state = "idle", raf = 0, last = 0, thinkTimer = 0, breathTimer = 0, wakeAt = 0;
  const mouse = { x: -1e4, y: -1e4, t: 0 };
  let size = 56;

  const bounds = () => ({ w: innerWidth, h: innerHeight });
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const center = () => ({ x: x + size / 2, y: y + size / 2 });
  const host = () => {
    const fs = document.fullscreenElement;
    return fs && !(fs instanceof HTMLVideoElement) ? fs : document.documentElement;
  };

  function place() {
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }

  function setState(next) {
    state = next;
    el.dataset.state = next;
    zzz.hidden = next !== "sleep";
  }

  function goTo(px, py) {
    const b = bounds();
    tx = clamp(px, 4, b.w - size - 4);
    ty = clamp(py, 4, b.h - size - 4);
    setState("walk");
    last = 0;
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function tick(now) {
    raf = 0;
    if (!el || state !== "walk") return;
    if (last && now - last < 1000 / globalThis.KZ.PERF[S.perf].fps - 2) { raf = requestAnimationFrame(tick); return; } // light: 30 fps
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    const dx = tx - x, dy = ty - y, dist = Math.hypot(dx, dy);
    // follow mode catches up faster the further the mouse is
    const speed = S.petMode === "follow" ? clamp(dist * 3, 90, 520) : 110;
    if (dist < 2) { arrive(); return; }
    const step = Math.min(dist, speed * dt);
    x += (dx / dist) * step;
    y += (dy / dist) * step;
    if (Math.abs(dx) > 3) {
      const dir = dx > 0 ? 1 : -1;
      if (dir !== face) { face = dir; el.style.setProperty("--kz-pet-face", face); }
    }
    place();
    raf = requestAnimationFrame(tick);
  }

  function arrive() {
    setState("idle");
    schedule(rand(900, 2200));
  }

  // A single slow breath every few seconds while resting: no animation (and no repaints) in between.
  function breathe() {
    clearTimeout(breathTimer);
    if (!el || !S) return;
    if (!globalThis.KZ.PERF[S.perf].life) return; // light: no breathing, blinking or "z z z"
    if (state !== "walk") {
      inner.classList.remove("b");
      void inner.offsetWidth;
      inner.classList.add("b");
    }
    if (state === "sleep") { // a drifting "z z z" with each breath, not an endless animation
      zzz.classList.remove("go");
      void zzz.offsetWidth;
      zzz.classList.add("go");
    }
    breathTimer = setTimeout(breathe, S.perf === "quality" ? rand(2500, 5000) : rand(3500, 7000));
  }

  function schedule(ms) {
    clearTimeout(thinkTimer);
    thinkTimer = setTimeout(think, ms);
  }

  // Decide what to do next, depending on the mode.
  function think() {
    if (!el || !S) return;
    const b = bounds();
    const c = center();
    const mouseNear = performance.now() - mouse.t < 2500 ? Math.hypot(mouse.x - c.x, mouse.y - c.y) : Infinity;
    const mouseIdle = performance.now() - mouse.t > 6000;

    if (S.petMode === "follow") {
      const side = mouse.x > b.w / 2 ? -1 : 1; // stay on the roomier side of the mouse
      const goalX = mouse.x + side * (size * 0.9) - size / 2, goalY = mouse.y + size * 0.4 - size / 2;
      if (mouse.t && Math.hypot(goalX - x, goalY - y) > size * 0.8) goTo(goalX, goalY);
      else if (S.petSleep && mouseIdle && state !== "sleep") { setState("sleep"); schedule(4000); return; }
      else if (state !== "sleep") { setState("idle"); }
      schedule(state === "walk" ? 120 : 600);
      return;
    }

    if (S.petMode === "perch") {
      const hx = b.w - size - 16, hy = b.h - size - 16;
      if (Math.hypot(hx - x, hy - y) > 6) { goTo(hx, hy); return; }
      if (mouseNear < size * 2.2) { setState("idle"); schedule(1500); return; }
      if (S.petSleep && Math.random() < 0.5) { setState("sleep"); schedule(rand(8000, 16000)); return; }
      setState("idle");
      schedule(rand(3000, 7000));
      return;
    }

    // roam
    if (state === "sleep" && performance.now() < wakeAt) { schedule(2000); return; }
    const roll = Math.random();
    if (mouseNear < 320 && mouseNear > size * 1.3 && roll < 0.55) { // curious: wander over to the mouse
      const ang = Math.atan2(c.y - mouse.y, c.x - mouse.x);
      goTo(mouse.x + Math.cos(ang) * size * 1.1 - size / 2, mouse.y + Math.sin(ang) * size * 1.1 - size / 2);
    } else if (roll < 0.62) {
      goTo(rand(4, b.w - size - 4), rand(4, b.h - size - 4));
    } else if (roll < 0.78 && S.petSleep) {
      setState("sleep");
      wakeAt = performance.now() + rand(7000, 14000);
      schedule(wakeAt - performance.now());
    } else if (roll < 0.9) {
      goTo(x + rand(-220, 220), y + rand(-120, 120)); // short stroll
    } else {
      setState("idle");
      schedule(rand(2500, 6000));
    }
  }

  // A hop in place, and hearts when the click was close to the pet.
  function react(px, py) {
    if (!el) return;
    const c = center();
    const near = Math.hypot(px - c.x, py - c.y) < size * 1.3;
    if (state === "sleep") { setState("idle"); schedule(1200); }
    body.classList.remove("hop");
    void body.offsetWidth;
    body.classList.add("hop");
    if (near) hearts();
    else if (state === "idle" && Math.abs(px - c.x) > 2) {
      face = px > c.x ? 1 : -1;
      el.style.setProperty("--kz-pet-face", face);
    }
  }

  function hearts() {
    for (let i = 0; i < 4; i++) {
      const h = document.createElement("div");
      h.className = "kz-pet-heart";
      h.textContent = "♥";
      h.style.setProperty("--dx", `${rand(-size * 0.6, size * 0.6).toFixed(0)}px`);
      h.style.animationDelay = `${i * 90}ms`;
      h.addEventListener("animationend", () => h.remove(), { once: true });
      body.appendChild(h);
    }
  }

  function onMove(e) {
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.t = performance.now();
    if (state === "sleep" && S.petMode !== "roam") {
      const c = center();
      if (Math.hypot(mouse.x - c.x, mouse.y - c.y) < size * 1.5) { setState("idle"); schedule(300); }
    }
  }
  function onDown(e) { if (e.button === 0) react(e.clientX, e.clientY); }
  function onResize() { if (el) { x = clamp(x, 4, innerWidth - size - 4); y = clamp(y, 4, innerHeight - size - 4); place(); } }
  function onVisibility() {
    if (!el) return;
    if (document.hidden) { clearTimeout(thinkTimer); clearTimeout(breathTimer); }
    else { schedule(300); breathe(); }
  }
  function onFullscreen() { if (el && el.parentNode !== host()) host().appendChild(el); }

  const listeners = [
    [window, "pointermove", onMove, true],
    [window, "pointerdown", onDown, true],
    [window, "resize", onResize, false],
    [document, "fullscreenchange", onFullscreen, false],
    [document, "visibilitychange", onVisibility, false],
  ];

  function stop() {
    if (!el) return;
    for (const [t, type, fn, cap] of listeners) t.removeEventListener(type, fn, cap);
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(thinkTimer);
    clearTimeout(breathTimer);
    globalThis.KZ.blink(img, "");
    el.remove();
    el = body = inner = img = zzz = null;
  }

  // Called by content.js whenever settings change. `on` is false where pointers are not allowed.
  function sync(s, on) {
    S = s;
    const def = POINTERS[s.pet];
    if (!on || !def?.img) return stop();
    size = s.petSize;
    if (!el) {
      el = document.createElement("div");
      el.className = "kz-pet";
      body = document.createElement("div");
      body.className = "kz-pet-body";
      img = document.createElement("img");
      img.alt = "";
      img.draggable = false;
      zzz = document.createElement("div");
      zzz.className = "kz-pet-zzz";
      zzz.textContent = "z z z";
      inner = document.createElement("div");
      inner.className = "kz-pet-in";
      inner.appendChild(img);
      body.append(inner, zzz);
      el.appendChild(body);
      body.addEventListener("animationend", (e) => { if (e.animationName === "kz-pet-hop") body.classList.remove("hop"); });
      for (const [t, type, fn, cap] of listeners) t.addEventListener(type, fn, cap);
      const b = bounds();
      x = rand(b.w * 0.2, b.w * 0.8); y = b.h - size - 16; // starts near the bottom
      host().appendChild(el);
      setState("idle");
      schedule(600);
      breathe();
    } else if (el.parentNode !== host()) host().appendChild(el);
    el.style.setProperty("--kz-pet-size", `${size}px`);
    el.dataset.mode = s.petMode;
    const src = api.runtime.getURL(def.img);
    if (img.getAttribute("src") !== src) img.src = src;
    globalThis.KZ.blink(img, def.blink && globalThis.KZ.PERF[s.perf].life ? api.runtime.getURL(def.blink) : "");
    if (!s.petSleep && state === "sleep") { setState("idle"); schedule(300); }
    breathe();
    onResize();
    schedule(300); // re-plan with the new settings
  }

  return { sync };
})();
