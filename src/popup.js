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
for (const b of tabs) b.addEventListener("click", () => showTab(b.dataset.tab));
let startTab = "general";
try { startTab = localStorage.getItem("kz-tab") || startTab; } catch (_) {}
if (inTab) startTab = location.hash.slice(5) || "pointer";
showTab($(`tab-${startTab}`) ? startTab : "general");

// ---------- simple settings: one control per key ----------
const SIMPLE = ["enabled", "scope", "hideSeek", "hideSpeed", "hideCaptions", "hidePage",
  "cursorColor", "cursorSize", "cursorOpacity", "customHotspot", "motion", "particles", "clickEffect", "idleHide",
  "reaction", "reactionWords", "sound", "soundVolume", "screenFx", "fxOnClick", "lockClicks",
  "caption", "captionTop", "captionBottom", "stickerPos", "stickerSize", "stickerAnim",
  "stickerShow", "stickerTime", "stickerEvery"];
for (const key of SIMPLE) {
  const el = $(key);
  const type = typeof DEFAULTS[key];
  el.addEventListener("input", () => {
    save({ [key]: type === "boolean" ? el.checked : type === "number" ? Number(el.value) : el.value });
  });
}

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
  t.addEventListener("mouseenter", () => view?.box.classList.add("kz-moving"));
  t.addEventListener("mouseleave", () => view?.box.classList.remove("kz-moving"));
  tiles.set(key, { tile: t, view, stage });
}

function renderTiles() {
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

$("testSound").addEventListener("click", () =>
  globalThis.KZSound.play(S.sound === "none" ? "random" : S.sound, S.soundVolume || 60));

// ---------- hotkey recorders: click the field, press a combo with Ctrl/Alt/Cmd ----------
const pretty = (h) => h.replace(/Key([A-Z])$/, "$1").replace(/Digit(\d)$/, "$1");
const HOTKEYS = ["hotkey", "fxHotkey", "stickerHotkey"];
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
  js: ["src/defaults.js", "src/sounds.js", "src/meme.js", "src/content.js"],
  css: ["src/pointer.css"],
  runAt: "document_start",
  allFrames: true,
};
async function registerEverywhere() {
  const have = await api.scripting.getRegisteredContentScripts({ ids: [EVERYWHERE.id] });
  if (!have.length) await api.scripting.registerContentScripts([EVERYWHERE]);
}
async function unregisterEverywhere() {
  try { await api.scripting.unregisterContentScripts({ ids: [EVERYWHERE.id] }); } catch (_) { /* not registered */ }
}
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
  for (const key of SIMPLE) {
    const el = $(key);
    if (typeof DEFAULTS[key] === "boolean") el.checked = S[key];
    else if (document.activeElement !== el) el.value = S[key];
  }
  $("hotkey").value = pretty(S.hotkey);
  $("fxHotkey").value = pretty(S.fxHotkey);
  $("stickerHotkey").value = pretty(S.stickerHotkey);
  $("pointerArea").value = S.pointerArea;
  $("stickerTimeRow").hidden = S.stickerShow !== "hotkey";
  $("stickerEveryRow").hidden = !(S.sticker === "random" && S.stickerShow === "always");
  $("removeImage").hidden = !S.cursorImage;
  $("hotspotRow").hidden = S.cursor !== "custom";
  $("removeSticker").hidden = !S.stickerImage;
  $("wordsRow").hidden = S.reaction !== "words" && S.reaction !== "mix";
  renderTiles();
  renderStickers();
  if (!flashing) showShortcut();
}

Promise.resolve()
  .then(() => api.storage.local.get(null))
  .then((raw) => { S = normalize(raw); render(); });
api.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  const next = { ...S };
  for (const k in changes) if (k in DEFAULTS) next[k] = changes[k].newValue;
  S = normalize(next);
  render();
});
render();
