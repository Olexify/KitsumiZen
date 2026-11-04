// Shared by the content script and the popup (loaded first in both).
globalThis.KZ = (() => {
  // Every pointer the extension can draw. CSS pointers are styled in zen.css;
  // image pointers use an SVG from /pointers (or the user's own upload for "custom").
  //   scale  - size multiplier on top of the Size slider
  //   ear    - ear tip: where the pointer is anchored when Anchor is "tip" (default top-left of the art for
  //            other image pointers, or their hot spot); motion always turns around the center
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
    "kitsumi-live": { label: "Live", img: "pointers/kitsumi-live.svg", live: true, scale: 2.6, motion: "sway", ear: [0.06, 0.055] },
    kitsumi: { label: "Kitsumi", img: "pointers/kitsumi.svg", scale: 2.4, motion: "hop", faces: -1, ear: [0.14, 0.02] },
    "kitsumi-head": { label: "Face", img: "pointers/kitsumi-head.svg", scale: 1.9, motion: "sway", ear: [0.055, 0.055] },
    "kitsumi-wink": { label: "Wink", img: "pointers/kitsumi-wink.svg", scale: 1.9, motion: "hop", faces: 1, ear: [0.055, 0.055] },
    "kitsumi-love": { label: "Smitten", img: "pointers/kitsumi-love.svg", scale: 1.9, motion: "hop", faces: 1, ear: [0.055, 0.055] },
    "kitsumi-sleepy": { label: "Sleepy", img: "pointers/kitsumi-sleepy.svg", scale: 1.9, motion: "sway", ear: [0.055, 0.055] },
    "kitsumi-cool": { label: "Cool", img: "pointers/kitsumi-cool.svg", scale: 1.9, motion: "hop", faces: 1, ear: [0.055, 0.055] },
    "kitsumi-lol": { label: "LOL", img: "pointers/kitsumi-lol.svg", scale: 1.9, motion: "hop", faces: 1, ear: [0.055, 0.055] },
    "kitsumi-shock": { label: "Shocked", img: "pointers/kitsumi-shock.svg", scale: 1.9, motion: "hop", faces: 1, ear: [0.055, 0.055] },
    "kitsumi-cry": { label: "Crying", img: "pointers/kitsumi-cry.svg", scale: 1.9, motion: "hop", faces: 1, ear: [0.055, 0.055] },
    "kitsumi-pout": { label: "Pout", img: "pointers/kitsumi-pout.svg", scale: 1.9, motion: "hop", faces: 1, ear: [0.055, 0.055] },
    "kitsumi-ninja": { label: "Shinobi", img: "pointers/kitsumi-ninja.svg", scale: 1.9, motion: "hop", faces: 1, ear: [0.055, 0.055] },
    "kitsumi-party": { label: "Party", img: "pointers/kitsumi-party.svg", scale: 1.9, motion: "hop", faces: 1, ear: [0.055, 0.055] },
    "friend-neko": { label: "Neko", img: "pointers/friend-neko.svg", blink: "pointers/friend-neko-blink.svg", scale: 1.9, motion: "hop", faces: 1, ear: [0.16, 0.07] },
    "friend-usagi": { label: "Usagi", img: "pointers/friend-usagi.svg", blink: "pointers/friend-usagi-blink.svg", scale: 1.9, motion: "hop", faces: 1, ear: [0.28, 0.04] },
    "friend-tanuki": { label: "Tanuki", img: "pointers/friend-tanuki.svg", blink: "pointers/friend-tanuki-blink.svg", scale: 1.9, motion: "hop", faces: 1, ear: [0.15, 0.25] },
    "friend-panda": { label: "Panda", img: "pointers/friend-panda.svg", blink: "pointers/friend-panda-blink.svg", scale: 1.9, motion: "hop", faces: 1, ear: [0.12, 0.2] },
    "friend-piyo": { label: "Piyo", img: "pointers/friend-piyo.svg", blink: "pointers/friend-piyo-blink.svg", scale: 1.9, motion: "hop", faces: 1, ear: [0.35, 0.08] },
    "friend-kero": { label: "Kero", img: "pointers/friend-kero.svg", blink: "pointers/friend-kero-blink.svg", scale: 1.9, motion: "hop", faces: 1, ear: [0.2, 0.25] },
    "friend-obake": { label: "Obake", img: "pointers/friend-obake.svg", blink: "pointers/friend-obake-blink.svg", scale: 1.9, motion: "hop", faces: 1, ear: [0.22, 0.2] },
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
    "friend-neko": { label: "Neko", img: "stickers/friend-neko.svg" },
    "friend-usagi": { label: "Usagi", img: "stickers/friend-usagi.svg" },
    "friend-tanuki": { label: "Tanuki", img: "stickers/friend-tanuki.svg" },
    "friend-panda": { label: "Panda", img: "stickers/friend-panda.svg" },
    "friend-piyo": { label: "Piyo", img: "stickers/friend-piyo.svg" },
    "friend-kero": { label: "Kero", img: "stickers/friend-kero.svg" },
    "friend-obake": { label: "Obake", img: "stickers/friend-obake.svg" },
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
  // Emoji for reactions and the "Emoji" click effect. "mix" is the classic meme set.
  const EMOJI_SETS = {
    mix: ["😂", "🔥", "💯", "💥", "✨", "😳", "👀", "🤯", "🗿", "😭", "⚡", "🙏"],
    party: ["🎉", "🎊", "🥳", "✨", "🎈", "🪩", "🍾", "🎁"],
    love: ["❤️", "💖", "💘", "💕", "😍", "🥰", "💗", "💞"],
    animals: ["🦊", "🐱", "🐶", "🐰", "🐼", "🐸", "🐧", "🦄"],
    food: ["🍣", "🍜", "🍙", "🍡", "🍩", "🍓", "🍕", "🍔"],
    spooky: ["👻", "🎃", "💀", "🦇", "🕷️", "🔮", "🧛", "👽"],
    faces: ["😂", "🤣", "😭", "😳", "🤯", "🥲", "😎", "🗿"],
    space: ["🚀", "🌙", "⭐", "🪐", "☄️", "🌌", "👾", "🛸"],
    nature: ["🌸", "🍀", "🌈", "🔥", "💧", "⚡", "🌻", "🍁"],
  };
  const EMOJI_STYLES = ["burst", "fountain", "rise", "rain", "ring"];
  const SOUNDS = ["random", "pop", "bonk", "boing", "boom", "airhorn", "whoosh", "chime",
    "coin", "laser", "scratch", "sad", "rimshot", "meow", "bell", "powerup", "bubble", "tada"];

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
    perf: "balanced", // quality | balanced | light: how much the effects may cost (CPU / battery)
    embedded: false, // pointer / pet on other sites also inside embedded frames (costs more on ad-heavy pages)
    liveReact: "full", // full | basic | off: which moods Live Kitsumi shows
    dizzy: "normal", // off | hard | normal | easy: how easily Live Kitsumi gets dizzy from circling
    dizzyTime: 2, // seconds she stays dizzy
    flipMode: "mirror", // mirror (point jumps to the other ear/side) | none (never turn around) | tip (turn around the point)
    hopMode: "moving", // moving | always | click | off: when "hop" pointers jump
    hopStop: 0.15, // seconds a hop pointer keeps jumping after the mouse stops (moving mode)
    hopHeight: 100, // percent
    hopSpeed: 100, // percent
    anchor: "ear", // ear (top-left tip) | center: where the mouse point and particles sit on image pointers
    motion: "auto", // auto | none | face | hop | spin | sway
    particles: "none", // none | sparkles | petals | hearts
    clickEffect: "ripple", // none | ripple | burst | poof | petals | hearts | confetti | flowers
    idleHide: 0, // seconds until the custom pointer fades; 0 = never

    // Meme tab: effects fired on click and/or the meme hotkey
    reaction: "none", // none | words | emoji | stickers | mix
    reactionWords: WORDS.join("\n"),
    emojiSet: "mix", // mix | one of EMOJI_SETS | custom
    emojiCustom: "😂🔥💯", // your own emoji for emojiSet "custom"
    emojiCount: 8,
    emojiSize: 100, // percent
    emojiStyle: "burst", // burst | fountain | rise | rain | ring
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
    pet: "none", // companion that lives on the page: none | one of PET_KEYS
    petMode: "roam", // roam | follow | perch
    petSize: 56,
    petSleep: true,
    combos: [ // chains of effects: one "<delay ms> <action> <argument>" per line
      { name: "Epic fail", hotkey: "", steps: "0 sound rimshot\n0 fx shake\n120 words SKILL ISSUE\n450 sound sad" },
      { name: "Hype", hotkey: "", steps: "0 sound airhorn\n0 click confetti\n0 fx zoom\n150 emoji party" },
      { name: "Cute", hotkey: "", steps: "0 sound chime\n0 click hearts\n100 emoji love\n300 sticker random" },
      { name: "Bonk", hotkey: "", steps: "0 sound bonk\n0 fx shake\n0 words BONK!\n0 click shockwave" },
    ],
    comboOnClick: "none", // name of a combo to run instead of the plain reaction / sound / screen effect
    scenes: [], // saved setups: { name, data }
    favorites: [], // pointer keys pinned at the top of the picker
    cycleHotkey: "Alt+Shift+KeyC", // next pointer in the list
    stickerHotkey: "Alt+Shift+KeyS", // always: show / hide; hotkey: pop in. Random picks a new one.
    stickerTime: 3, // seconds visible in hotkey mode
    stickerEvery: 10, // seconds between changes for Random in always mode; 0 = keep
    stickerImage: "", // data: URL for the "custom" sticker
    stickerPos: "br", // tl | tr | bl | br
    stickerSize: 18, // % of player width
    stickerAnim: "bob", // none | bob | wiggle | pulse | spin
  };

  // Characters that can be the companion pet.
  const PET_KEYS = Object.keys(POINTERS).filter((k) => /^friend-/.test(k) || /^kitsumi-(head|wink|love|sleepy|cool|lol|shock|cry|pout|ninja|party)$/.test(k));
  // Scenes: one click applies a bundle of settings. Hotkeys, uploaded images and the lists below are never part of one.
  const NOT_IN_SCENE = ["combos", "comboOnClick", "hotkey", "fxHotkey", "cycleHotkey", "stickerHotkey", "cursorImage", "stickerImage", "scenes", "favorites"];
  const SCENE_KEYS = () => Object.keys(DEFAULTS).filter((k) => !NOT_IN_SCENE.includes(k));
  const OFF = { reaction: "none", sound: "none", screenFx: "none", clickEffect: "none", particles: "none", caption: false, sticker: "none",
    pet: "none", lockClicks: false };
  const BUILTIN_SCENES = [
    { name: "Clean record", data: { ...OFF, enabled: true, hideSeek: true, hideSpeed: true, hideCaptions: true, hidePage: true, cursor: "system" } },
    { name: "Tutorial", data: { ...OFF, cursor: "ring", cursorSize: 36, cursorOpacity: 90, idleHide: 0, clickEffect: "ripple", cursorColor: "#ffd400" } },
    { name: "Kawaii", data: { ...OFF, cursor: "kitsumi-live", anchor: "ear", cursorSize: 24, particles: "sparkles", clickEffect: "petals", reaction: "stickers",
      sound: "chime", soundVolume: 50, pet: "friend-neko", petMode: "follow" } },
    { name: "Meme mode", data: { ...OFF, cursor: "dot", reaction: "mix", sound: "random", screenFx: "shake", clickEffect: "shockwave", fxOnClick: true,
      lockClicks: true, emojiSet: "mix", emojiStyle: "burst" } },
    { name: "Cozy pet", data: { ...OFF, cursor: "system", pet: "friend-panda", petMode: "roam", petSleep: true } },
  ];
  // Performance levels. cap: particles alive at once; gap: trail spacing multiplier; burst: click-burst size multiplier;
  // shadow: drop shadows on pointers and pets; life: blinking, breathing and "z z z"; fps: pet walking frame rate.
  const PERF = {
    quality: { cap: 64, gap: 1, burst: 1, shadow: true, life: true, fps: 60 },
    balanced: { cap: 48, gap: 1.3, burst: 1, shadow: true, life: true, fps: 60 },
    light: { cap: 20, gap: 2.5, burst: 0.6, shadow: false, life: false, fps: 30 },
  };
  const CURSORS = ["system", "hidden", ...Object.keys(POINTERS)];
  const MOTIONS = ["auto", "none", "face", "hop", "spin", "sway"];
  const PARTICLES = ["none", "sparkles", "petals", "hearts"];
  const CLICKS = ["none", "ripple", "burst", "poof", "petals", "hearts", "confetti", "flowers",
    "shockwave", "stars", "bubbles", "fireworks", "emoji"];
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
    s.perf = oneOf(s.perf, Object.keys(PERF), DEFAULTS.perf);
    s.embedded = s.embedded === true;
    s.liveReact = oneOf(s.liveReact, ["full", "basic", "off"], DEFAULTS.liveReact);
    s.dizzy = oneOf(s.dizzy, ["off", "hard", "normal", "easy"], DEFAULTS.dizzy);
    s.dizzyTime = clamp(s.dizzyTime, 0.5, 8, DEFAULTS.dizzyTime);
    s.flipMode = oneOf(s.flipMode, ["mirror", "none", "tip"], DEFAULTS.flipMode);
    s.hopMode = oneOf(s.hopMode, ["moving", "always", "click", "off"], DEFAULTS.hopMode);
    s.hopStop = clamp(s.hopStop, 0.15, 5, DEFAULTS.hopStop);
    s.hopHeight = clamp(s.hopHeight, 20, 250, DEFAULTS.hopHeight);
    s.hopSpeed = clamp(s.hopSpeed, 50, 200, DEFAULTS.hopSpeed);
    s.anchor = oneOf(s.anchor, ["ear", "center"], DEFAULTS.anchor);
    s.motion = oneOf(s.motion, MOTIONS, DEFAULTS.motion);
    s.particles = oneOf(s.particles, PARTICLES, DEFAULTS.particles);
    // v1.0 stored a boolean "ripple" instead of clickEffect.
    if (raw.clickEffect === undefined && raw.ripple === false) s.clickEffect = "none";
    s.clickEffect = oneOf(s.clickEffect, CLICKS, DEFAULTS.clickEffect);
    s.idleHide = clamp(s.idleHide, 0, 10, DEFAULTS.idleHide);
    delete s.ripple;

    s.reaction = oneOf(s.reaction, ["none", "words", "emoji", "stickers", "mix"], DEFAULTS.reaction);
    s.reactionWords = text(s.reactionWords, 2000, DEFAULTS.reactionWords);
    s.emojiSet = oneOf(s.emojiSet, [...Object.keys(EMOJI_SETS), "custom"], DEFAULTS.emojiSet);
    s.emojiCustom = text(s.emojiCustom, 120, DEFAULTS.emojiCustom);
    s.emojiCount = clamp(s.emojiCount, 3, 24, DEFAULTS.emojiCount);
    s.emojiSize = clamp(s.emojiSize, 50, 250, DEFAULTS.emojiSize);
    s.emojiStyle = oneOf(s.emojiStyle, EMOJI_STYLES, DEFAULTS.emojiStyle);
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
    s.pet = oneOf(s.pet, ["none", ...PET_KEYS], DEFAULTS.pet);
    s.petMode = oneOf(s.petMode, ["roam", "follow", "perch"], DEFAULTS.petMode);
    s.petSize = clamp(s.petSize, 32, 140, DEFAULTS.petSize);
    s.petSleep = s.petSleep !== false;
    s.combos = Array.isArray(s.combos)
      ? s.combos.filter((c) => c && typeof c.name === "string").slice(0, 8).map((c) => ({
        name: c.name.trim().slice(0, 24) || "Combo",
        hotkey: validHotkey(c.hotkey) ? c.hotkey : "",
        steps: text(c.steps, 1200),
      })) : DEFAULTS.combos;
    if (!s.combos.some((c) => c.name === s.comboOnClick)) s.comboOnClick = "none";
    s.scenes = Array.isArray(s.scenes)
      ? s.scenes.filter((x) => x && typeof x.name === "string" && x.data && typeof x.data === "object").slice(0, 8).map((x) => ({
        name: x.name.trim().slice(0, 24) || "Scene",
        data: Object.fromEntries(Object.entries(x.data).filter(([k, v]) => SCENE_KEYS().includes(k) && ["string", "number", "boolean"].includes(typeof v))),
      })) : [];
    s.favorites = Array.isArray(s.favorites)
      ? [...new Set(s.favorites.filter((k) => typeof k === "string" && k in POINTERS && k !== "custom"))].slice(0, 12) : [];
    if (!validHotkey(s.cycleHotkey)) s.cycleHotkey = DEFAULTS.cycleHotkey;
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
  // Flies a particle element with the Web Animations API. Explicit transforms are much cheaper for the
  // browser than CSS keyframes built from var()s (which cost a style recalculation per particle).
  // Values are numbers (px / deg / seconds); resolves when the animation ends.
  function fly(e, { x, y, dx = 0, dy = 0, r = 0, s0 = 1, s1 = 0.2, o0 = 1, d = 0.8, ease = "cubic-bezier(.2,.7,.4,1)" }) {
    e.classList.add("kz-w");
    return e.animate([
      { transform: `translate(${x}px, ${y}px) rotate(0deg) scale(${s0})`, opacity: o0 },
      { transform: `translate(${x + dx}px, ${y + dy}px) rotate(${r}deg) scale(${s1})`, opacity: 0 },
    ], { duration: d * 1000, easing: ease, fill: "forwards" }).finished.catch(() => {});
  }

  // Blinking: an eyes-shut copy of the art sits on top of the <img> and is faded in for a moment every few seconds.
  // Changing an opacity is nearly free, unlike swapping the SVG (re-decode and re-raster of a filtered image) or an
  // animation inside the SVG (repainted all the time). Pass shut = "" to stop blinking and remove the copy.
  const blinks = new WeakMap();
  function blink(img, shut) {
    let s = blinks.get(img);
    if (s) {
      clearTimeout(s.t);
      if (!shut || s.shut !== shut) { s.ov.remove(); blinks.delete(img); s = null; }
    }
    if (!shut || !img.parentNode) return;
    if (!s) {
      const ov = img.cloneNode(false);
      ov.removeAttribute("class");
      ov.className = img.className;
      ov.classList.remove("b");
      ov.src = shut;
      ov.style.cssText = "opacity:0;filter:none;animation:none";
      img.after(ov);
      s = { ov, shut, t: 0 };
      blinks.set(img, s);
    } else if (!s.ov.isConnected) img.after(s.ov);
    const wait = () => { s.t = setTimeout(() => { s.ov.style.opacity = 1; s.t = setTimeout(() => { s.ov.style.opacity = 0; wait(); }, 140); }, 2500 + Math.random() * 3500); };
    wait();
  }

  // The emoji to draw from: a preset, or the user's own (split into whole emoji, max 40).
  function emojiList(s) {
    if (s.emojiSet !== "custom") return EMOJI_SETS[s.emojiSet];
    const seg = globalThis.Intl?.Segmenter ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s.emojiCustom)].map((x) => x.segment) : [...s.emojiCustom];
    const list = seg.map((x) => x.trim()).filter(Boolean).slice(0, 40);
    return list.length ? list : EMOJI_SETS.mix;
  }
  // Combo steps: "<ms> sound <name> | words <text> | emoji <set> | sticker <key> | fx shake|zoom | click <effect>".
  function parseSteps(text) {
    const out = [];
    for (const line of String(text).split("\n")) {
      const m = line.trim().match(/^(\d{1,4})\s+(sound|words|emoji|sticker|fx|click)(?:\s+(.*))?$/i);
      if (!m) continue;
      const kind = m[2].toLowerCase(), arg = (m[3] || "").trim();
      const ok = {
        sound: SOUNDS.includes(arg.toLowerCase()), words: true, emoji: arg.toLowerCase() in EMOJI_SETS || arg.toLowerCase() === "custom",
        sticker: arg.toLowerCase() === "random" || (arg in STICKERS && arg !== "custom"), fx: arg === "shake" || arg === "zoom",
        click: CLICKS.includes(arg.toLowerCase()) && arg.toLowerCase() !== "none",
      }[kind];
      if (ok) out.push({ at: Math.min(5000, Number(m[1])), kind, arg: kind === "words" ? arg.slice(0, 40) : arg.toLowerCase() === arg || kind === "sticker" ? arg : arg.toLowerCase() });
      if (out.length >= 20) break;
    }
    return out;
  }
  const memeFx = (s) => s.reaction !== "none" || s.sound !== "none" || s.screenFx !== "none" || s.comboOnClick !== "none";

  // Layout for a pointer: box size, hot spot, effective motion and facing.
  function pointerLayout(s) {
    const p = POINTERS[s.cursor];
    if (!p) return null;
    // Image pointers can sit on their top-left tip (or ear) while still moving as if centered.
    const tip = p.ear || p.hot || (p.img ? [0.08, 0.08] : null);
    const hot = tip ? (s.anchor === "ear" ? tip : [0.5, 0.5]) : s.cursor === "custom" && s.customHotspot === "tip" ? [0, 0] : p.hot || [0.5, 0.5];
    return {
      kind: "img" in p ? "img" : "css",
      size: Math.round(s.cursorSize * (p.scale || 1)),
      hot,
      pivot: tip ? [0.5, 0.5] : hot, // motion (sway / hop / tilt) turns around this point
      tipped: !!tip,
      motion: s.motion === "auto" ? p.motion || "none" : s.motion,
      faces: p.faces || 1,
      eased: !!p.eased,
      live: !!p.live, // layered art with moods (content.js)
    };
  }

  return {
    POINTERS, STICKERS, REACTION_STICKERS, DEFAULTS, CURSORS, MOTIONS, PARTICLES, CLICKS, SOUNDS,
    parseSteps, BUILTIN_SCENES, SCENE_KEYS, PERF, blink, fly, PET_KEYS, EMOJI_SETS, EMOJI_STYLES, emojiList, normalize, pointerLayout, reactionWords, memeFx, hotkeyOf, validHotkey, validImage,
  };
})();
