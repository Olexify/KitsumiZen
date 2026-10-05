const api = globalThis.browser ?? globalThis.chrome;
const { POINTERS, DEFAULTS, CURSORS, normalize, pointerLayout, hotkeyOf, validHotkey, validImage } = globalThis.KZ;
const $ = (id) => document.getElementById(id);
const save = (obj) => api.storage.local.set(obj);

// Firefox closes the popup when a file dialog opens, so uploads happen in a tab there.
const isFirefox = typeof globalThis.browser?.runtime?.getBrowserInfo === "function";
const inTab = location.hash === "#tab";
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
showTab(inTab ? "pointer" : startTab);

// ---------- simple settings: one control per key ----------
const SIMPLE = ["enabled", "scope", "hideSeek", "hideSpeed", "hideCaptions", "hidePage",
  "cursorColor", "cursorSize", "cursorOpacity", "customHotspot", "motion", "particles", "clickEffect", "idleHide"];
for (const key of SIMPLE) {
  const el = $(key);
  const type = typeof DEFAULTS[key];
  el.addEventListener("input", () => {
    save({ [key]: type === "boolean" ? el.checked : type === "number" ? Number(el.value) : el.value });
  });
}

// ---------- pointer picker ----------
const grid = $("grid");
const tiles = new Map();

function div(cls, parent) {
  const d = document.createElement("div");
  d.className = cls;
  parent?.appendChild(d);
  return d;
}

// A miniature of the real pointer, built from the same classes as the content script.
function preview(stage, key) {
  const box = div("kz-cursor", stage);
  const shape = div("kz-shape", div("kz-anim", div("kz-tilt", div("kz-flip", div("kz-ptr", box)))));
  const img = document.createElement("img");
  img.className = "kz-img";
  img.alt = "";
  shape.appendChild(img);
  return { box, img };
}

for (const key of CURSORS) {
  const tile = document.createElement("button");
  tile.type = "button";
  tile.className = "tile";
  tile.setAttribute("role", "radio");
  const label = POINTERS[key]?.label ?? (key === "hidden" ? "Hidden" : "System");
  tile.title = label;
  const stage = div("stage", tile);
  let view = null;
  if (key === "hidden" || key === "system") {
    div("icon", stage).textContent = key === "hidden" ? "⊘" : "➚";
  } else {
    view = preview(stage, key);
    if (key === "custom") div("icon", stage).textContent = "+";
  }
  div("cap", tile).textContent = label;
  tile.addEventListener("click", () => {
    if (key === "custom" && !S.cursorImage) return startUpload();
    save({ cursor: key });
  });
  tile.addEventListener("mouseenter", () => view?.box.classList.add("kz-moving"));
  tile.addEventListener("mouseleave", () => view?.box.classList.remove("kz-moving"));
  tiles.set(key, { tile, view, stage });
  grid.appendChild(tile);
}

function renderTiles() {
  grid.style.setProperty("--kz-color", S.cursorColor);
  grid.style.setProperty("--kz-size", "20px");
  for (const [key, { tile, view, stage }] of tiles) {
    tile.setAttribute("aria-checked", S.cursor === key);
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

// ---------- custom image ----------
const MAX_DIM = 256;

function readAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error("Could not read that file."));
    r.readAsDataURL(file);
  });
}

// Animated GIFs and SVGs are kept as-is; other images are scaled down to keep storage small.
async function toDataURL(file) {
  if (!/^image\/(png|jpeg|gif|webp|svg\+xml)$/.test(file.type)) throw new Error("Use a PNG, JPEG, GIF, WebP or SVG image.");
  if (file.type === "image/gif" || file.type === "image/svg+xml") {
    if (file.size > 2_000_000) throw new Error("GIF / SVG images must be under 2 MB.");
    return readAsDataURL(file);
  }
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, MAX_DIM / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * k));
  c.height = Math.max(1, Math.round(bmp.height * k));
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}

function startUpload() {
  if (isFirefox && !inTab) {
    api.tabs.create({ url: api.runtime.getURL("src/popup.html#tab") });
    window.close();
    return;
  }
  $("file").click();
}
$("upload").addEventListener("click", startUpload);
$("removeImage").addEventListener("click", () =>
  save({ cursorImage: "", cursor: S.cursor === "custom" ? DEFAULTS.cursor : S.cursor }));
$("file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    const url = await toDataURL(file);
    if (!validImage(url)) throw new Error("That image is too large. Try a smaller one.");
    await save({ cursorImage: url, cursor: "custom" });
    flash(inTab ? "Image saved. You can close this tab." : "Image saved.");
  } catch (err) {
    flash(err.message || String(err));
  }
});

// ---------- hotkey recorder: click the field, press a combo with Ctrl/Alt/Cmd ----------
const pretty = (h) => h.replace(/Key([A-Z])$/, "$1").replace(/Digit(\d)$/, "$1");
const hk = $("hotkey");
hk.addEventListener("keydown", (e) => {
  if (e.key === "Tab") return;
  e.preventDefault();
  const h = hotkeyOf(e);
  if (!h || !validHotkey(h)) return flash("Include Ctrl, Alt or Cmd, plus a letter, digit or F-key.");
  save({ hotkey: h });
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
  hk.value = pretty(S.hotkey);
  $("removeImage").hidden = !S.cursorImage;
  $("hotspotRow").hidden = S.cursor !== "custom";
  renderTiles();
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
