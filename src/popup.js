const api = globalThis.browser ?? globalThis.chrome;
const { POINTERS, STICKERS, DEFAULTS, CURSORS, normalize, pointerLayout, hotkeyOf, validHotkey, validImage } = globalThis.KZ;
const $ = (id) => document.getElementById(id);
const save = (obj) => api.storage.local.set(obj);

// Firefox closes the popup when a file dialog opens, so uploads happen in a tab there.
// The tab is this page opened as popup.html#tab-<name>.
const isFirefox = typeof globalThis.browser?.runtime?.getBrowserInfo === "function";
const inTab = location.hash.startsWith("#tab");
if (inTab) document.body.classList.add("tab");

let S = normalize();
let hintTimer = 0, flashing = false;

// ---------- tabs ----------
const tabs = document.querySelectorAll(".tabs button");
function showTab(name) {
  for (const b of tabs) {
    const on = b.dataset.tab === name;
    b.setAttribute("aria-selected", on);
    $(`tab-${b.dataset.tab}`).hidden = !on;
  }
  try { localStorage.setItem("kz-tab", name); } catch (_) {}
}
for (const b of tabs) b.addEventListener("click", () => { showTab(b.dataset.tab); restoreScroll(); });
let startTab = "general";
try { startTab = localStorage.getItem("kz-tab") || startTab; } catch (_) {}
if (inTab) startTab = location.hash.slice(5) || "pointer";
showTab($(`tab-${startTab}`) ? startTab : "general");

// Remember the scroll position of each tab between popup openings.
const scroller = document.scrollingElement;
const scrollKey = () => `kz-scroll-${document.querySelector('.tabs [aria-selected="true"]')?.dataset.tab}`;
let scrollTimer = 0;
addEventListener("scroll", () => {
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(() => { try { localStorage.setItem(scrollKey(), scroller.scrollTop); } catch (_) {} }, 150);
});
function restoreScroll() {
  let y = 0;
  try { y = Number(localStorage.getItem(scrollKey())) || 0; } catch (_) {}
  scroller.scrollTop = y;
}

// ---------- simple settings: one control per key ----------
for (const key of globalThis.KZ.PET_KEYS) {
  const o = document.createElement("option");
  o.value = key;
  o.textContent = (key.startsWith("friend-") ? "" : "Kitsumi ") + POINTERS[key].label;
  $("pet").appendChild(o);
}
const SIMPLE = ["enabled", "scope", "hideSeek", "hideSpeed", "hideCaptions", "hidePage",
  "cursorColor", "cursorSize", "cursorOpacity", "customHotspot", "anchor", "liveReact", "dizzy", "dizzyTime", "flipMode", "hopMode", "hopStop", "hopHeight", "hopSpeed", "motion", "particles", "clickEffect", "idleHide",
  "perf", "comboOnClick", "pet", "petMode", "petSize", "petSleep", "reaction", "reactionWords", "emojiSet", "emojiCustom", "emojiCount", "emojiSize", "emojiStyle", "sound", "soundVolume", "screenFx", "fxOnClick", "lockClicks",
  "caption", "captionTop", "captionBottom", "stickerPos", "stickerSize", "stickerAnim",
  "stickerShow", "stickerTime", "stickerEvery"];
for (const key of SIMPLE) {
  const el = $(key);
  const type = typeof DEFAULTS[key];
  el.addEventListener("input", () => {
    save({ [key]: type === "boolean" ? el.checked : type === "number" ? Number(el.value) : el.value });
  });
}

// Collapsible sections: each <h2> folds the rows that follow it (state is remembered).
let folded = {};
try { folded = JSON.parse(localStorage.getItem("kz-folded") || "{}"); } catch (_) {}
for (const h of document.querySelectorAll("section[role=tabpanel] h2")) {
  const body = div("fold-body");
  while (h.nextElementSibling && h.nextElementSibling.tagName !== "H2") body.appendChild(h.nextElementSibling);
  h.after(body);
  h.classList.add("fold");
  const id = `${h.closest("section").id}:${h.textContent}`;
  const set = (v) => { h.classList.toggle("collapsed", v); body.hidden = v; };
  set(!!folded[id]);
  h.addEventListener("click", () => {
    const v = !body.hidden;
    set(v);
    folded[id] = v;
    try { localStorage.setItem("kz-folded", JSON.stringify(folded)); } catch (_) {}
  });
}

// filled part of the thin sliders
const fill = (el) => el.style.setProperty("--p", `${(el.value - el.min) / (el.max - el.min) * 100}%`);
document.querySelectorAll('input[type="range"]').forEach((el) => el.addEventListener("input", () => fill(el)));

function div(cls, parent) {
  const d = document.createElement("div");
  d.className = cls;
  parent?.appendChild(d);
  return d;
}

function tile(grid, label, onPick) {
  const t = document.createElement("button");
  t.type = "button";
  t.className = "tile";
  t.title = label;
  t.setAttribute("role", "radio");
  const stage = div("stage", t);
  div("cap", t).textContent = label;
  t.addEventListener("click", onPick);
  grid.appendChild(t);
  return { tile: t, stage };
}

// ---------- combos: named chains of effects ----------
let editIdx = 0;
const saveCombos = (combos, extra = {}) => save({ combos, ...extra });
const patchCombo = (patch, extra) => saveCombos(S.combos.map((c, i) => (i === editIdx ? { ...c, ...patch } : c)), extra);
function renderCombos() {
  editIdx = Math.min(editIdx, S.combos.length - 1);
  const fillSelect = (sel, items, keep) => {
    sel.replaceChildren(...items.map(([value, label]) => Object.assign(document.createElement("option"), { value, textContent: label })));
    if (keep !== undefined) sel.value = keep;
  };
  fillSelect($("comboOnClick"), [["none", "None"], ...S.combos.map((c) => [c.name, c.name])], S.comboOnClick);
  fillSelect($("comboPick"), [...S.combos.map((c, i) => [String(i), c.name]), ...(S.combos.length < 8 ? [["new", "+ New combo"]] : [])], String(editIdx));
  const c = S.combos[editIdx];
  $("comboEditor").hidden = !c;
  if (!c) return;
  if (document.activeElement !== $("comboName")) $("comboName").value = c.name;
  if (document.activeElement !== $("comboSteps")) $("comboSteps").value = c.steps;
  $("comboHotkey").value = c.hotkey ? pretty(c.hotkey) : "none";
}
$("comboPick").addEventListener("change", (e) => {
  if (e.target.value === "new") {
    editIdx = S.combos.length;
    saveCombos([...S.combos, { name: `Combo ${S.combos.length + 1}`, hotkey: "", steps: "0 sound pop\n0 emoji mix" }]);
  } else { editIdx = Number(e.target.value); renderCombos(); }
});
$("comboName").addEventListener("input", (e) => {
  const old = S.combos[editIdx].name;
  const name = e.target.value.trim().slice(0, 24) || "Combo";
  if (S.combos.some((c, i) => i !== editIdx && c.name === name)) return; // names must stay unique
  patchCombo({ name }, S.comboOnClick === old ? { comboOnClick: name } : {});
});
$("comboSteps").addEventListener("input", (e) => patchCombo({ steps: e.target.value }));
$("comboDelete").addEventListener("click", () => {
  const old = S.combos[editIdx]?.name;
  saveCombos(S.combos.filter((_, i) => i !== editIdx), S.comboOnClick === old ? { comboOnClick: "none" } : {});
});
$("comboTry").addEventListener("click", async () => {
  try {
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    const res = await api.tabs.sendMessage(tab.id, { kz: "combo", name: S.combos[editIdx].name });
    if (!res?.ok) flash("Turn KitsumiZen on and play a video first.");
  } catch (_) { flash("Open a YouTube video tab first."); }
});
$("comboHotkey").addEventListener("keydown", (e) => {
  if (e.key === "Tab") return;
  e.preventDefault();
  if (e.key === "Backspace" || e.key === "Delete") return patchCombo({ hotkey: "" });
  const h = hotkeyOf(e);
  if (!h || !validHotkey(h)) return flash("Include Ctrl, Alt or Cmd, plus a letter, digit or F-key.");
  if (HOTKEYS.some((k) => S[k] === h) || S.combos.some((c, i) => i !== editIdx && c.hotkey === h)) return flash("That combo is already used by another hotkey.");
  patchCombo({ hotkey: h });
});

// ---------- scenes: built-in and saved setups ----------
function renderScenes() {
  const box = $("scenes");
  box.replaceChildren();
  const add = (scene, saved, index) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.textContent = scene.name;
    b.title = saved ? "Apply this saved setup" : "Apply this scene";
    b.addEventListener("click", () => save({ ...scene.data }));
    if (saved) {
      const x = document.createElement("span");
      x.className = "chip-x";
      x.textContent = "×";
      x.title = "Delete";
      x.addEventListener("click", (e) => { e.stopPropagation(); save({ scenes: S.scenes.filter((_, i) => i !== index) }); });
      b.appendChild(x);
    }
    box.appendChild(b);
  };
  globalThis.KZ.BUILTIN_SCENES.forEach((s) => add(s, false));
  S.scenes.forEach((s, i) => add(s, true, i));
  $("saveScene").hidden = S.scenes.length >= 8;
}
$("sceneSave").addEventListener("click", () => {
  const name = $("sceneName").value.trim();
  if (!name) return flash("Give your setup a name first.");
  const data = Object.fromEntries(globalThis.KZ.SCENE_KEYS().map((k) => [k, S[k]]));
  save({ scenes: [...S.scenes, { name, data }].slice(0, 8) });
  $("sceneName").value = "";
  flash(`Saved "${name}". Click it any time to bring it back.`);
});

// ---------- pointer picker ----------
const grid = $("grid");
const tiles = new Map();

// A miniature of the real pointer, built from the same classes as the content script.
function preview(stage) {
  const box = div("kz-cursor", stage);
  const shape = div("kz-shape", div("kz-anim", div("kz-tilt", div("kz-flip", div("kz-ptr", box)))));
  const img = document.createElement("img");
  img.className = "kz-img";
  img.alt = "";
  shape.appendChild(img);
  return { box, img };
}

// Pointers are shown in groups, each with a small heading.
const groupOf = (key) => key === "custom" ? "More" : key.startsWith("kitsumi") ? "Kitsumi" : key.startsWith("friend-") ? "Friends"
  : POINTERS[key]?.img ? "More" : "Basic";
const GROUPS = ["Favorites", "Basic", "Kitsumi", "Friends", "More"];
const canStar = (key) => key !== "system" && key !== "hidden" && key !== "custom";
const groupFor = (key) => (S.favorites.includes(key) ? "Favorites" : groupOf(key));
for (const key of CURSORS) {
  const label = POINTERS[key]?.label ?? (key === "hidden" ? "Hidden" : "System");
  const { tile: t, stage } = tile(grid, label, () => {
    if (key === "custom" && !S.cursorImage) return startUpload("cursor");
    save({ cursor: key });
  });
  let view = null;
  if (key === "hidden" || key === "system") {
    div("icon", stage).textContent = key === "hidden" ? "⊘" : "➚";
  } else {
    view = preview(stage);
    if (key === "custom") div("icon", stage).textContent = "+";
  }
  let star = null;
  if (canStar(key)) {
    star = document.createElement("span");
    star.className = "star";
    star.textContent = "★";
    star.addEventListener("click", (e) => {
      e.stopPropagation();
      const on = S.favorites.includes(key);
      save({ favorites: on ? S.favorites.filter((k) => k !== key) : [...S.favorites, key].slice(-12) });
    });
    stage.appendChild(star);
  }
  t.addEventListener("mouseenter", () => view?.box.classList.add("kz-moving"));
  t.addEventListener("mouseleave", () => view?.box.classList.remove("kz-moving"));
  tiles.set(key, { tile: t, view, stage, star, label });
}

// Favorites first, then the groups; the search box hides non-matching tiles.
const WORDS = { "friend-neko": "cat kitten", "friend-usagi": "bunny rabbit", "friend-tanuki": "raccoon dog", "friend-kero": "frog",
  "friend-obake": "ghost", "friend-piyo": "chick bird", "friend-panda": "bear", kunai: "ninja", shuriken: "ninja star",
  ninjafox: "fox ninja", pony: "horse girl", "kitsumi-tail": "fox", foxfire: "fox", ramen: "food noodles", carrot: "food" };
let layoutSig = "";
function layout() {
  const q = $("pointerSearch").value.trim().toLowerCase();
  const sig = `${S.favorites}|${q}`;
  if (sig === layoutSig) return;
  layoutSig = sig;
  const keys = [...tiles.keys()].sort((a, b) => GROUPS.indexOf(groupFor(a)) - GROUPS.indexOf(groupFor(b)));
  const nodes = [];
  let last = "";
  for (const key of keys) {
    const { tile: t, star, label } = tiles.get(key);
    if (star) star.classList.toggle("on", S.favorites.includes(key));
    if (q && !`${label} ${key} ${WORDS[key] || ""}`.toLowerCase().includes(q)) continue;
    if (groupFor(key) !== last) {
      last = groupFor(key);
      const h = div("gridlabel");
      h.textContent = last;
      nodes.push(h);
    }
    nodes.push(t);
  }
  grid.replaceChildren(...nodes);
}
$("pointerSearch").addEventListener("input", layout);

function renderTiles() {
  layout();
  grid.style.setProperty("--kz-color", S.cursorColor);
  grid.style.setProperty("--kz-size", "20px");
  for (const [key, { tile: t, view, stage }] of tiles) {
    t.setAttribute("aria-checked", S.cursor === key);
    if (!view) continue;
    const L = pointerLayout({ ...S, cursor: key });
    const { box, img } = view;
    box.dataset.style = key;
    box.dataset.kind = L.kind;
    box.dataset.motion = L.motion;
    box.style.setProperty("--kz-psize", L.kind === "img" ? "40px" : "20px");
    const src = key === "custom" ? S.cursorImage : POINTERS[key].img ? `../${POINTERS[key].img}` : "";
    img.hidden = !src;
    if (src && img.getAttribute("src") !== src) img.src = src;
    if (key === "custom") stage.querySelector(".icon").hidden = !!S.cursorImage;
  }
}

// ---------- sticker picker ----------
const stickerGrid = $("stickerGrid");
const stickerTiles = new Map();
for (const key of ["none", "random", ...Object.keys(STICKERS)]) {
  const label = key === "none" ? "None" : key === "random" ? "Random" : STICKERS[key].label;
  const { tile: t, stage } = tile(stickerGrid, label, () => {
    if (key === "custom" && !S.stickerImage) return startUpload("sticker");
    save({ sticker: key });
  });
  if (key === "none" || key === "random") div("icon", stage).textContent = key === "none" ? "⊘" : "🎲";
  const img = document.createElement("img");
  img.className = "sticker";
  img.alt = "";
  if (STICKERS[key]?.img) img.src = `../${STICKERS[key].img}`;
  if (STICKERS[key]) stage.appendChild(img);
  if (key === "custom") div("icon", stage).textContent = "+";
  stickerTiles.set(key, { tile: t, img, stage });
}

function renderStickers() {
  for (const [key, { tile: t, img, stage }] of stickerTiles) {
    t.setAttribute("aria-checked", S.sticker === key);
    if (key !== "custom") continue;
    img.hidden = !S.stickerImage;
    if (S.stickerImage && img.getAttribute("src") !== S.stickerImage) img.src = S.stickerImage;
    stage.querySelector(".icon").hidden = !!S.stickerImage;
  }
}

// ---------- uploads (custom pointer and custom sticker) ----------
const UPLOADS = {
  cursor: { input: "file", maxDim: 256, tab: "pointer", save: (url) => ({ cursorImage: url, cursor: "custom" }) },
  sticker: { input: "stickerFile", maxDim: 512, tab: "meme", save: (url) => ({ stickerImage: url, sticker: "custom" }) },
};

function readAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error("Could not read that file."));
    r.readAsDataURL(file);
  });
}

// Animated GIFs and SVGs are kept as-is; other images are scaled down to keep storage small.
async function toDataURL(file, maxDim) {
  if (!/^image\/(png|jpeg|gif|webp|svg\+xml)$/.test(file.type)) throw new Error("Use a PNG, JPEG, GIF, WebP or SVG image.");
  if (file.type === "image/gif" || file.type === "image/svg+xml") {
    if (file.size > 2_000_000) throw new Error("GIF / SVG images must be under 2 MB.");
    return readAsDataURL(file);
  }
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * k));
  c.height = Math.max(1, Math.round(bmp.height * k));
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}

function startUpload(kind) {
  const u = UPLOADS[kind];
  if (isFirefox && !inTab) {
    api.tabs.create({ url: api.runtime.getURL(`src/popup.html#tab-${u.tab}`) });
    window.close();
    return;
  }
  $(u.input).click();
}

for (const [kind, u] of Object.entries(UPLOADS)) {
  $(u.input).addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      const url = await toDataURL(file, u.maxDim);
      if (!validImage(url)) throw new Error("That image is too large. Try a smaller one.");
      await save(u.save(url));
      flash(inTab ? "Image saved. You can close this tab." : "Image saved.");
    } catch (err) {
      flash(err.message || String(err));
    }
  });
}
$("upload").addEventListener("click", () => startUpload("cursor"));
$("uploadSticker").addEventListener("click", () => startUpload("sticker"));
$("removeImage").addEventListener("click", () =>
  save({ cursorImage: "", cursor: S.cursor === "custom" ? DEFAULTS.cursor : S.cursor }));
$("removeSticker").addEventListener("click", () =>
  save({ stickerImage: "", sticker: S.sticker === "custom" ? "none" : S.sticker }));

$("tryIt").addEventListener("click", async () => {
  try {
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    const res = await api.tabs.sendMessage(tab.id, { kz: "test" });
    if (!res?.ok) flash("Turn KitsumiZen on, play a video and pick a reaction, sound or screen effect.");
  } catch (_) {
    flash("Open a YouTube video tab first.");
  }
});
$("testSound").addEventListener("click", () =>
  globalThis.KZSound.play(S.sound === "none" ? "random" : S.sound, S.soundVolume || 60));

// ---------- hotkey recorders: click the field, press a combo with Ctrl/Alt/Cmd ----------
const pretty = (h) => h.replace(/Key([A-Z])$/, "$1").replace(/Digit(\d)$/, "$1");
const HOTKEYS = ["hotkey", "fxHotkey", "cycleHotkey", "stickerHotkey"];
for (const key of HOTKEYS) {
  $(key).addEventListener("keydown", (e) => {
    if (e.key === "Tab") return;
    e.preventDefault();
    const h = hotkeyOf(e);
    if (!h || !validHotkey(h)) return flash("Include Ctrl, Alt or Cmd, plus a letter, digit or F-key.");
    if (HOTKEYS.some((k) => k !== key && S[k] === h)) return flash("That combo is already used by another hotkey.");
    save({ [key]: h });
  });
}

// ---------- pointer area: "every website" needs the optional all-sites permission ----------
const EVERYWHERE = {
  id: "kz-everywhere",
  matches: ["<all_urls>"],
  excludeMatches: ["*://*.youtube.com/*", "*://*.youtube-nocookie.com/*"],
  js: ["src/defaults.js", "src/sounds.js", "src/meme.js", "src/pet.js", "src/content.js"],
  css: ["src/pointer.css", "src/pet.css"],
  runAt: "document_idle",
  allFrames: false,
};
async function registerEverywhere(frames = S.embedded) {
  const have = await api.scripting.getRegisteredContentScripts({ ids: [EVERYWHERE.id] });
  if (have.length && have[0].allFrames === frames) return;
  if (have.length) await api.scripting.unregisterContentScripts({ ids: [EVERYWHERE.id] });
  await api.scripting.registerContentScripts([{ ...EVERYWHERE, allFrames: frames }]);
}
async function unregisterEverywhere() {
  try { await api.scripting.unregisterContentScripts({ ids: [EVERYWHERE.id] }); } catch (_) { /* not registered */ }
}
$("embedded").addEventListener("change", () => {
  if (S.pointerArea === "everywhere") registerEverywhere($("embedded").checked).then(() => flash("Reload open tabs to apply."));
});
$("pointerArea").addEventListener("change", (e) => {
  const area = e.target.value;
  if (area !== "everywhere") {
    unregisterEverywhere().finally(() => save({ pointerArea: area }));
    return;
  }
  // permissions.request must run directly in the user's gesture, before any await.
  api.permissions.request({ origins: ["<all_urls>"] })
    .then(async (ok) => {
      if (!ok) throw new Error("Allow access to all sites to show the pointer everywhere.");
      await registerEverywhere();
      await save({ pointerArea: area });
      flash("Pointer on every website. Reload open tabs to see it.");
    })
    .catch((err) => { flash(err.message || String(err)); render(); });
});

// ---------- render ----------
function showShortcut() {
  const hint = $("hint");
  hint.textContent = "Shortcut on YouTube: ";
  pretty(S.hotkey).split("+").forEach((part, i) => {
    if (i) hint.append("+");
    const k = document.createElement("kbd");
    k.textContent = part;
    hint.append(k);
  });
}
function flash(msg) {
  clearTimeout(hintTimer);
  flashing = true;
  $("hint").textContent = msg;
  hintTimer = setTimeout(() => { flashing = false; showShortcut(); }, 3500);
}

function render() {
  renderCombos();
  for (const key of SIMPLE) {
    const el = $(key);
    if (typeof DEFAULTS[key] === "boolean") el.checked = S[key];
    else if (document.activeElement !== el) el.value = S[key];
    if (el.type === "range") fill(el);
  }
  $("hotkey").value = pretty(S.hotkey);
  $("fxHotkey").value = pretty(S.fxHotkey);
  $("cycleHotkey").value = pretty(S.cycleHotkey);
  $("stickerHotkey").value = pretty(S.stickerHotkey);
  $("pointerArea").value = S.pointerArea;
  $("stickerTimeRow").hidden = S.stickerShow !== "hotkey";
  $("stickerEveryRow").hidden = !(S.sticker === "random" && S.stickerShow === "always");
  $("removeImage").hidden = !S.cursorImage;
  $("hotspotRow").hidden = S.cursor !== "custom";
  $("liveRow").hidden = !pointerLayout(S)?.live;
  $("dizzyRow").hidden = !pointerLayout(S)?.live;
  $("dizzyTimeRow").hidden = !pointerLayout(S)?.live || S.dizzy === "off";
  const turns = ["hop", "face"].includes(pointerLayout(S)?.motion);
  $("flipRow").hidden = !turns;
  const hops = pointerLayout(S)?.motion === "hop";
  $("hopRows").hidden = !hops;
  $("hopStopRow").hidden = S.hopMode !== "moving";
  $("hopHeightRow").hidden = $("hopSpeedRow").hidden = S.hopMode === "off";
  $("anchorRow").hidden = !pointerLayout(S)?.tipped;
  $("removeSticker").hidden = !S.stickerImage;
  $("emojiCustomRow").hidden = S.emojiSet !== "custom";
  $("wordsRow").hidden = S.reaction !== "words" && S.reaction !== "mix";
  renderScenes();
  renderTiles();
  renderStickers();
  if (!flashing) showShortcut();
}

Promise.resolve()
  .then(() => api.storage.local.get(null))
  .then((raw) => { S = normalize(raw); render(); restoreScroll(); });
api.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  const next = { ...S };
  for (const k in changes) if (k in DEFAULTS) next[k] = changes[k].newValue;
  S = normalize(next);
  render();
});
render();
