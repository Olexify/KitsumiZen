// Meme effects for the content script: pop-up reactions, screen shake / dramatic zoom,
// and the caption + sticker overlay. Styles live in meme.css.
globalThis.KZMeme = (() => {
  const api = globalThis.browser ?? globalThis.chrome;
  const { STICKERS, REACTION_STICKERS, reactionWords, emojiList } = globalThis.KZ;
  const COLORS = ["#ffd400", "#ff4fa3", "#29d3ff", "#ffffff", "#7dff4f", "#ff8a3d"];
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const clamp = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));

  function node(tag, cls, parent) {
    const e = document.createElement(tag);
    e.className = cls;
    parent?.appendChild(e);
    return e;
  }
  // Element that removes itself when its CSS animation ends.
  function transient(tag, cls, layer, vars) {
    const e = node(tag, cls);
    for (const k in vars) e.style.setProperty(`--${k}`, vars[k]);
    e.addEventListener("animationend", () => e.remove(), { once: true });
    layer.appendChild(e);
    return e;
  }
  const stickerUrl = (key, s) => (key === "custom" ? s.stickerImage : api.runtime.getURL(STICKERS[key].img));

  // Emoji from the user's set flying out of (x, y); fs is the base size, scaled by emojiSize.
  function emojiBurst(layer, x, y, fs, s) {
    const list = emojiList(s), n = s.emojiCount, size = fs * s.emojiSize / 100, style = s.emojiStyle;
    for (let i = 0; i < n; i++) {
      let sx = x, sy = y, dx, dy;
      if (style === "fountain") { dx = rand(-2.2, 2.2) * size; dy = -rand(2.5, 4.5) * size; }
      else if (style === "rise") { sx += rand(-1.5, 1.5) * size; dx = rand(-0.6, 0.6) * size; dy = -rand(3, 5.5) * size; }
      else if (style === "rain") { sx += rand(-4, 4) * size; sy -= 3 * size; dx = rand(-0.5, 0.5) * size; dy = rand(5, 8) * size; }
      else {
        const a = (i / n) * Math.PI * 2 + (style === "ring" ? 0 : rand(-0.3, 0.3));
        const dist = size * (style === "ring" ? 2.6 : rand(1.6, 2.8));
        dx = Math.cos(a) * dist; dy = Math.sin(a) * dist;
      }
      const e = transient("div", "kz-p kz-p-emoji", layer, {
        x: `${sx.toFixed(1)}px`, y: `${sy.toFixed(1)}px`, s: `${size.toFixed(1)}px`,
        dx: `${dx.toFixed(1)}px`, dy: `${dy.toFixed(1)}px`,
        r: `${(style === "ring" ? 0 : rand(-60, 60)).toFixed(0)}deg`, d: `${rand(0.8, 1.1).toFixed(2)}s`, s0: 0.3, s1: 1.1,
      });
      e.textContent = style === "ring" ? list[i % list.length] : pick(list);
    }
  }

  // Pop a reaction at (x, y) in `layer`, a player-sized box of width w and height h.
  function reaction(layer, x, y, w, h, s) {
    const kind = s.reaction === "mix" ? pick(["words", "emoji", "stickers"]) : s.reaction;
    if (kind === "words") {
      const text = pick(reactionWords(s));
      const fs = clamp(w * 0.06, 22, 96);
      const half = Math.min(w / 2, (text.length * fs * 0.62) / 2) + 8;
      const e = transient("div", "kz-word", layer, {
        x: `${clamp(x, half, w - half).toFixed(1)}px`, y: `${clamp(y, fs, h - fs * 0.6).toFixed(1)}px`,
        fs: `${fs.toFixed(1)}px`, c: pick(COLORS), r: `${rand(-14, 14).toFixed(1)}deg`,
      });
      e.textContent = text;
    } else if (kind === "emoji") {
      emojiBurst(layer, x, y, clamp(w * 0.04, 22, 64), s);
    } else if (kind === "stickers") {
      const size = clamp(w * 0.16, 64, 220);
      const img = transient("img", "kz-pop", layer, {
        x: `${clamp(x, size / 2, w - size / 2).toFixed(1)}px`, y: `${clamp(y, size / 2, h - size / 2).toFixed(1)}px`,
        ps: `${size.toFixed(0)}px`, r: `${rand(-12, 12).toFixed(1)}deg`,
      });
      img.alt = "";
      img.src = stickerUrl(s.reactionSticker || pick(REACTION_STICKERS), s);
    }
  }

  // Shake the video, or punch-zoom it toward (x, y). The video container is
  // animated, not replaced, so YouTube's player keeps working underneath.
  let fxTimer = 0;
  function screenFx(player, x, y, kind) {
    if (!player || kind === "none") return;
    player.classList.remove("kz-shake", "kz-zoom");
    void player.offsetWidth; // restart the animation if it is already running
    player.style.setProperty("--kz-zx", `${x.toFixed(0)}px`);
    player.style.setProperty("--kz-zy", `${y.toFixed(0)}px`);
    player.classList.add(kind === "shake" ? "kz-shake" : "kz-zoom");
    clearTimeout(fxTimer);
    fxTimer = setTimeout(() => player.classList.remove("kz-shake", "kz-zoom"), 1500);
  }

  // ---------- caption + sticker overlay on the main player ----------
  // Sticker: a fixed choice or "random". Shown "always" (the hotkey hides / shows it,
  // Random changes every stickerEvery s) or only on the sticker hotkey ("hotkey" mode:
  // pops in for stickerTime s). Random picks a new sticker each time it appears.
  const O = { el: null, top: null, bottom: null, sticker: null, timer: 0, ro: null,
    key: "", userHidden: false, popTimer: 0, cycleTimer: 0, cycleSig: "", s: null };

  function mainPlayer() {
    return document.getElementById("movie_player") || document.querySelector(".html5-video-player");
  }

  function attach() {
    const p = mainPlayer();
    if (!p || O.el.parentNode === p) return;
    p.appendChild(O.el);
    O.ro.disconnect();
    O.ro.observe(p);
  }

  const pool = (s) => [...REACTION_STICKERS, ...(s.stickerImage ? ["custom"] : [])];
  function pickSticker(s) {
    if (s.sticker !== "random") return s.sticker;
    const choices = pool(s).filter((k) => k !== O.key);
    return pick(choices.length ? choices : pool(s));
  }

  function showSticker(s, key, pop) {
    O.key = key;
    const src = stickerUrl(key, s);
    if (O.sticker.getAttribute("src") !== src) O.sticker.src = src;
    O.sticker.hidden = false;
    if (pop) { // restart the pop-in animation
      O.sticker.classList.remove("kz-sticker-in");
      void O.sticker.offsetWidth;
      O.sticker.classList.add("kz-sticker-in");
    }
  }

  function syncSticker(s) {
    O.sticker.dataset.pos = s.stickerPos;
    O.sticker.dataset.anim = s.stickerAnim;
    O.sticker.style.setProperty("--kz-stw", `${s.stickerSize}%`);
    // Random cycling (always mode only)
    const sig = s.sticker === "random" && s.stickerShow === "always" ? String(s.stickerEvery) : "";
    if (sig !== O.cycleSig) {
      clearInterval(O.cycleTimer);
      O.cycleTimer = 0;
      O.cycleSig = sig;
      if (sig && s.stickerEvery > 0) {
        O.cycleTimer = setInterval(() => {
          if (!O.sticker.hidden) showSticker(O.s, pickSticker(O.s), true);
        }, s.stickerEvery * 1000);
      }
    }
    if (s.sticker === "none" || (s.stickerShow === "always" && O.userHidden)) {
      O.sticker.hidden = true;
    } else if (s.stickerShow === "always") {
      const keep = s.sticker === "random" ? pool(s).includes(O.key) : O.key === s.sticker;
      showSticker(s, keep ? O.key : pickSticker(s), !keep);
    } else if (!O.popTimer) {
      O.sticker.hidden = true; // hotkey mode: hidden until the hotkey pops it in
    }
  }

  // Sticker hotkey: toggle in "always" mode, pop in for a few seconds in "hotkey" mode.
  function stickerHotkey(s) {
    if (!O.el || s.sticker === "none") return;
    if (s.stickerShow === "always") {
      O.userHidden = !O.userHidden;
      if (O.userHidden) O.sticker.hidden = true;
      else showSticker(s, pickSticker(s), true);
      return;
    }
    showSticker(s, pickSticker(s), true);
    clearTimeout(O.popTimer);
    O.popTimer = setTimeout(() => { O.popTimer = 0; O.sticker.hidden = true; }, s.stickerTime * 1000);
  }

  function syncOverlay(s, on) {
    O.s = s;
    const caption = s.caption && (s.captionTop || s.captionBottom);
    if (!on || (!caption && s.sticker === "none")) {
      if (O.el) {
        O.el.remove();
        O.ro.disconnect();
        clearInterval(O.timer);
        clearInterval(O.cycleTimer);
        O.timer = O.cycleTimer = 0;
        O.cycleSig = "";
      }
      return;
    }
    if (!O.el) {
      O.el = node("div", "kz-overlay");
      O.top = node("div", "kz-cap kz-cap-top", O.el);
      O.bottom = node("div", "kz-cap kz-cap-bottom", O.el);
      O.sticker = node("img", "kz-sticker", O.el);
      O.sticker.alt = "";
      O.sticker.hidden = true;
      O.sticker.addEventListener("animationend", (e) => {
        if (e.animationName === "kz-sticker-in") O.sticker.classList.remove("kz-sticker-in"); // back to idle animation
      });
      O.ro = new ResizeObserver(([entry]) => O.el.style.setProperty("--kz-pw", `${entry.contentRect.width}px`));
    }
    O.top.textContent = s.caption ? s.captionTop : "";
    O.bottom.textContent = s.caption ? s.captionBottom : "";
    syncSticker(s);
    // YouTube swaps players during navigation; re-attach if ours went away.
    attach();
    if (!O.timer) O.timer = setInterval(attach, 1000);
  }

  return { reaction, emojiBurst, screenFx, syncOverlay, stickerHotkey, mainPlayer };
})();
