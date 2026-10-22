// Shared by the content script and the popup (loaded first in both).
globalThis.KZ = (() => {
  // Every pointer the extension can draw. CSS pointers are styled in zen.css;
  // image pointers use an SVG from /pointers (or the user's own upload for "custom").
  //   scale  - size multiplier on top of the Size slider
  //   hot    - hot spot as a fraction of the box (where the real mouse sits)
  //   motion - default motion when Motion is "auto"
  //   faces  - which way the art looks (1 right, -1 left), used by face/hop motion
  //   eased  - pointer glides toward the mouse instead of snapping
  //   live   - layered art in pointers/live/ that reacts to movement
  const POINTERS = {
    dot: { label: "Dot" },
    ring: { label: "Ring", eased: true },
    crosshair: { label: "Crosshair" },
    glow: { label: "Glow", eased: true },
    arrow: { label: "Arrow", hot: [0.125, 0.09] },
    trail: { label: "Comet" },
    "kitsumi-live": { label: "Live", img: "pointers/kitsumi-live.svg", live: true, scale: 2.6, motion: "sway" },
    kitsumi: { label: "Kitsumi", img: "pointers/kitsumi.svg", scale: 2.4, motion: "hop", faces: -1 },
    "kitsumi-head": { label: "Face", img: "pointers/kitsumi-head.svg", scale: 1.9, motion: "sway" },
    "kitsumi-wink": { label: "Wink", img: "pointers/kitsumi-wink.svg", scale: 1.9, motion: "hop", faces: 1 },
    "kitsumi-love": { label: "Smitten", img: "pointers/kitsumi-love.svg", scale: 1.9, motion: "hop", faces: 1 },
    "kitsumi-sleepy": { label: "Sleepy", img: "pointers/kitsumi-sleepy.svg", scale: 1.9, motion: "sway" },
    paw: { label: "Paw", img: "pointers/paw.svg", scale: 1.5, motion: "sway" },
    foxfire: { label: "Foxfire", img: "pointers/foxfire.svg", scale: 1.7, motion: "hop", faces: 1 },
    fan: { label: "Fan", img: "pointers/fan.svg", scale: 1.8, motion: "sway", hot: [0.11, 0.11] },
    "kitsumi-tail": { label: "Fox tail", img: "pointers/kitsumi-tail.svg", scale: 1.9, motion: "sway", hot: [0.08, 0.08] },
    kanzashi: { label: "Kanzashi", img: "pointers/kanzashi.svg", scale: 1.8, motion: "sway", hot: [0.5, 0.31] },
    sakura: { label: "Sakura", img: "pointers/sakura.svg", scale: 1.5, motion: "spin" },
    pony: { label: "Pony racer", img: "pointers/pony.svg", scale: 2.4, motion: "hop", faces: 1 },
    ninjafox: { label: "Ninja fox", img: "pointers/ninja-fox.svg", scale: 2.1, motion: "hop", faces: -1 },
    shuriken: { label: "Shuriken", img: "pointers/shuriken.svg", scale: 1.5, motion: "spin" },
    kunai: { label: "Kunai", img: "pointers/kunai.svg", scale: 1.8, motion: "sway", hot: [0.06, 0.06] },
    ramen: { label: "Ramen", img: "pointers/ramen.svg", scale: 1.9, motion: "sway" },
    carrot: { label: "Carrot", img: "pointers/carrot.svg", scale: 1.8, motion: "sway" },
    horseshoe: { label: "Horseshoe", img: "pointers/horseshoe.svg", scale: 1.7, motion: "sway" },
    custom: { label: "Your image", img: "", scale: 2.2, motion: "none" },
  };

  // Built-in stickers (original art in /stickers). "kitsumi-*" also pop up as click reactions.
  const STICKERS = {
    "kitsumi-wave": { label: "Hi!", img: "stickers/kitsumi-wave.svg" },
    "kitsumi-love": { label: "Love", img: "stickers/kitsumi-love.svg" },
    "kitsumi-lol": { label: "LOL", img: "stickers/kitsumi-lol.svg" },
    "kitsumi-shock": { label: "Shock", img: "stickers/kitsumi-shock.svg" },
    "kitsumi-cool": { label: "Cool", img: "stickers/kitsumi-cool.svg" },
    "kitsumi-wink": { label: "Wink", img: "stickers/kitsumi-wink.svg" },
    "kitsumi-peace": { label: "Peace", img: "stickers/kitsumi-peace.svg" },
    "kitsumi-pout": { label: "Pout", img: "stickers/kitsumi-pout.svg" },
    "kitsumi-cry": { label: "Cry", img: "stickers/kitsumi-cry.svg" },
    "kitsumi-think": { label: "Hmm?", img: "stickers/kitsumi-think.svg" },
    "kitsumi-sleepy": { label: "Sleepy", img: "stickers/kitsumi-sleepy.svg" },
    pow: { label: "POW!", img: "stickers/pow.svg" },
    wow: { label: "WOW!", img: "stickers/wow.svg" },
    sugoi: { label: "SUGOI!", img: "stickers/sugoi.svg" },
    kawaii: { label: "KAWAII!", img: "stickers/kawaii.svg" },
    custom: { label: "Your image", img: "" },
  };
  const REACTION_STICKERS = Object.keys(STICKERS).filter((k) => STICKERS[k].img);

  // Default meme reactions; users can replace them (e.g. with their own brand lines).
  const WORDS = ["BONK!", "W", "SHEESH", "+1000 AURA", "NANI?!", "SUGOI!", "LET HIM COOK", "GG EZ",
    "OOF", "BRUH", "SKILL ISSUE", "NO WAY", "KAWAII~", "UwU", "POG", "BASED", "SO TRUE", "CRAZY"];
  const SOUNDS = ["random", "pop", "bonk", "boing", "boom", "airhorn", "whoosh", "chime"];

  const DEFAULTS = {
    enabled: true,
    scope: "always", // always | fullscreen
    hotkey: "Alt+Shift+KeyZ",
    hideSeek: true,
    hideSpeed: true,
    hideCaptions: false,
    hidePage: false, // hide masthead, sidebar, comments, etc. (best effort)
    cursor: "system", // system | hidden | any key of POINTERS
    pointerArea: "player", // player | youtube | everywhere (needs the optional all-sites permission)
    cursorColor: "#ffffff",
    cursorSize: 22,
    cursorOpacity: 100, // percent
    cursorImage: "", // data: URL used by the "custom" pointer
    customHotspot: "center", // center | tip (top-left)
    motion: "auto", // auto | none | face | hop | spin | sway
    particles: "none", // none | sparkles | petals | hearts
    clickEffect: "ripple", // none | ripple | burst | poof | petals | hearts | confetti | flowers
    idleHide: 0, // seconds until the custom pointer fades; 0 = never

    // Meme tab: effects fired on click and/or the meme hotkey
    reaction: "none", // none | words | emoji | stickers | mix
    reactionWords: WORDS.join("\n"),
    sound: "none", // none | one of SOUNDS
    soundVolume: 60,
    screenFx: "none", // none | shake | zoom
    fxOnClick: true,
    fxHotkey: "Alt+Shift+KeyX",
    lockClicks: false, // stop clicks on the video from pausing it
    caption: false, // classic top/bottom meme caption over the video
    captionTop: "",
    captionBottom: "",
    sticker: "none", // none | random | key of STICKERS, shown in a corner of the player
    stickerShow: "always", // always | hotkey (pops in for stickerTime seconds)
    stickerHotkey: "Alt+Shift+KeyS", // always: show / hide; hotkey: pop in. Random picks a new one.
    stickerTime: 3, // seconds visible in hotkey mode
    stickerEvery: 10, // seconds between changes for Random in always mode; 0 = keep
    stickerImage: "", // data: URL for the "custom" sticker
    stickerPos: "br", // tl | tr | bl | br
    stickerSize: 18, // % of player width
    stickerAnim: "bob", // none | bob | wiggle | pulse | spin
  };

  const CURSORS = ["system", "hidden", ...Object.keys(POINTERS)];
  const MOTIONS = ["auto", "none", "face", "hop", "spin", "sway"];
  const PARTICLES = ["none", "sparkles", "petals", "hearts"];
  const CLICKS = ["none", "ripple", "burst", "poof", "petals", "hearts", "confetti", "flowers"];
  const text = (v, max, d = "") => (typeof v === "string" ? v.slice(0, max) : d);
  const IMAGE_RE = /^data:image\/(?:png|jpeg|gif|webp|svg\+xml);base64,[A-Za-z0-9+/]+=*$/;
  const MAX_IMAGE = 3_000_000; // characters of data: URL (~2.2 MB file)
  const HOTKEY_RE = /^(?:(?:Ctrl|Alt|Shift|Meta)\+)+(?:Key[A-Z]|Digit\d|F\d{1,2})$/;
  const clamp = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);
  const oneOf = (v, list, d) => (list.includes(v) ? v : d);

  // "Alt+Shift+KeyZ" for a keydown event, or null for a bare modifier press.
  function hotkeyOf(e) {
    if (/^(Control|Alt|Shift|Meta)(Left|Right)$/.test(e.code)) return null;
    const mods = [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Meta"];
    return [...mods.filter(Boolean), e.code].join("+");
  }
  // Must include Ctrl/Alt/Meta so plain typing never triggers it.
  const validHotkey = (h) => HOTKEY_RE.test(h) && /(?:Ctrl|Alt|Meta)\+/.test(h);
  const validImage = (u) => typeof u === "string" && u.length <= MAX_IMAGE && IMAGE_RE.test(u);

  // Coerce anything read from storage into a valid settings object.
  function normalize(raw = {}) {
    const s = { ...DEFAULTS, ...raw };
    for (const k of ["enabled", "hideSeek", "hideSpeed"]) s[k] = s[k] !== false;
    for (const k of ["hideCaptions", "hidePage"]) s[k] = s[k] === true;
    s.scope = oneOf(s.scope, ["always", "fullscreen"], DEFAULTS.scope);
    if (!validHotkey(s.hotkey)) s.hotkey = DEFAULTS.hotkey;
    if (!validImage(s.cursorImage)) s.cursorImage = "";
    s.cursor = oneOf(s.cursor, CURSORS, DEFAULTS.cursor);
    if (s.cursor === "custom" && !s.cursorImage) s.cursor = DEFAULTS.cursor;
    if (!/^#[0-9a-f]{6}$/i.test(s.cursorColor)) s.cursorColor = DEFAULTS.cursorColor;
    s.cursorSize = clamp(s.cursorSize, 12, 56, DEFAULTS.cursorSize);
    s.cursorOpacity = clamp(s.cursorOpacity, 20, 100, DEFAULTS.cursorOpacity);
    s.customHotspot = oneOf(s.customHotspot, ["center", "tip"], DEFAULTS.customHotspot);
    s.motion = oneOf(s.motion, MOTIONS, DEFAULTS.motion);
    s.particles = oneOf(s.particles, PARTICLES, DEFAULTS.particles);
    // v1.0 stored a boolean "ripple" instead of clickEffect.
    if (raw.clickEffect === undefined && raw.ripple === false) s.clickEffect = "none";
    s.clickEffect = oneOf(s.clickEffect, CLICKS, DEFAULTS.clickEffect);
    s.idleHide = clamp(s.idleHide, 0, 10, DEFAULTS.idleHide);
    delete s.ripple;

    s.reaction = oneOf(s.reaction, ["none", "words", "emoji", "stickers", "mix"], DEFAULTS.reaction);
    s.reactionWords = text(s.reactionWords, 2000, DEFAULTS.reactionWords);
    s.sound = oneOf(s.sound, ["none", ...SOUNDS], DEFAULTS.sound);
    s.soundVolume = clamp(s.soundVolume, 0, 100, DEFAULTS.soundVolume);
    s.screenFx = oneOf(s.screenFx, ["none", "shake", "zoom"], DEFAULTS.screenFx);
    for (const k of ["fxOnClick"]) s[k] = s[k] !== false;
    for (const k of ["lockClicks", "caption"]) s[k] = s[k] === true;
    if (!validHotkey(s.fxHotkey)) s.fxHotkey = DEFAULTS.fxHotkey;
    s.captionTop = text(s.captionTop, 120);
    s.captionBottom = text(s.captionBottom, 120);
    if (!validImage(s.stickerImage)) s.stickerImage = "";
    s.sticker = oneOf(s.sticker, ["none", "random", ...Object.keys(STICKERS)], DEFAULTS.sticker);
    s.stickerShow = oneOf(s.stickerShow, ["always", "hotkey"], DEFAULTS.stickerShow);
    if (!validHotkey(s.stickerHotkey)) s.stickerHotkey = DEFAULTS.stickerHotkey;
    s.stickerTime = clamp(s.stickerTime, 1, 15, DEFAULTS.stickerTime);
    s.stickerEvery = clamp(s.stickerEvery, 0, 120, DEFAULTS.stickerEvery);
    s.pointerArea = oneOf(s.pointerArea, ["player", "youtube", "everywhere"], DEFAULTS.pointerArea);
    if (s.sticker === "custom" && !s.stickerImage) s.sticker = "none";
    s.stickerPos = oneOf(s.stickerPos, ["tl", "tr", "bl", "br"], DEFAULTS.stickerPos);
    s.stickerSize = clamp(s.stickerSize, 5, 50, DEFAULTS.stickerSize);
    s.stickerAnim = oneOf(s.stickerAnim, ["none", "bob", "wiggle", "pulse", "spin"], DEFAULTS.stickerAnim);
    return s;
  }

  // The reaction word list: non-empty lines, trimmed, at most 50 words of 40 chars.
  function reactionWords(s) {
    const list = s.reactionWords.split("\n").map((w) => w.trim().slice(0, 40)).filter(Boolean).slice(0, 50);
    return list.length ? list : WORDS;
  }

  // Meme effects that fire on click / hotkey (caption and sticker are separate overlays).
  const memeFx = (s) => s.reaction !== "none" || s.sound !== "none" || s.screenFx !== "none";

  // Layout for a pointer: box size, hot spot, effective motion and facing.
  function pointerLayout(s) {
    const p = POINTERS[s.cursor];
    if (!p) return null;
    const hot = s.cursor === "custom" && s.customHotspot === "tip" ? [0, 0] : p.hot || [0.5, 0.5];
    return {
      kind: "img" in p ? "img" : "css",
      size: Math.round(s.cursorSize * (p.scale || 1)),
      hot,
      motion: s.motion === "auto" ? p.motion || "none" : s.motion,
      faces: p.faces || 1,
      eased: !!p.eased,
      live: !!p.live, // layered art with moods (content.js)
    };
  }

  return {
    POINTERS, STICKERS, REACTION_STICKERS, DEFAULTS, CURSORS, MOTIONS, PARTICLES, CLICKS, SOUNDS,
    normalize, pointerLayout, reactionWords, memeFx, hotkeyOf, validHotkey, validImage,
  };
})();
