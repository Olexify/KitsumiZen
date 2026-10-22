// End-to-end check in Chromium against a mock YouTube player (no real network).
// Usage: npm install && npm test   (set CHROME_PATH to use a specific Chromium)
const { chromium } = require("playwright");
const crypto = require("crypto");
const path = require("path");
const fs = require("fs");
const os = require("os");
const zlib = require("zlib");
const assert = require("assert");

const EXT = path.resolve(__dirname, "..");
const MOCK = `<html><body style="margin:0"><div id="movie_player" class="html5-video-player" style="position:relative;overflow:hidden;width:640px;height:360px">
<div class="html5-video-container"><video></video></div><div class="ytp-chrome-bottom"></div><div class="ytp-ce-element"></div>
<div class="ytp-bezel"></div><div class="ytp-speedmaster-overlay"></div>
<div class="ytp-caption-window-container"></div></div><div id="below">below</div><div id="masthead-container">m</div>
<script>document.getElementById("movie_player").addEventListener("click", () => { window.clicks = (window.clicks || 0) + 1; });</script>
</body></html>`;

(async () => {
  // Unpacked extension ids are derived from the folder path.
  const id = [...crypto.createHash("sha256").update(EXT).digest("hex").slice(0, 32)]
    .map((c) => String.fromCharCode(97 + parseInt(c, 16))).join("");
  const ctx = await chromium.launchPersistentContext(
    fs.mkdtempSync(path.join(os.tmpdir(), "kz-e2e-")),
    { headless: false, executablePath: process.env.CHROME_PATH || undefined,
      args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, "--headless=new"] });
  try {
    await ctx.route(/^https?:/, (r) => r.fulfill({ contentType: "text/html", body: MOCK }));
    const pop = await ctx.newPage();
    await pop.goto(`chrome-extension://${id}/src/popup.html`);
    const set = (o) => pop.evaluate((o) => new Promise((r) => chrome.storage.local.set(o, r)), o);
    const stored = (k) => pop.evaluate((k) => chrome.storage.local.get(k).then((r) => r[k]), k);
    const until = async (fn, what, ms = 4000) => {
      for (const t0 = Date.now(); Date.now() - t0 < ms; await new Promise((r) => setTimeout(r, 50))) if (await fn()) return;
      throw new Error(`timed out waiting for: ${what}`);
    };
    await pop.evaluate(() => chrome.storage.local.clear());
    await set({ enabled: true, cursor: "hidden", hideSeek: true, hideSpeed: true });

    const p = await ctx.newPage();
    const errors = [];
    p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    p.on("pageerror", (e) => errors.push(String(e)));
    await p.goto("https://www.youtube.com/watch?v=x");
    const shown = (s) => p.$eval(s, (e) => getComputedStyle(e).display !== "none");
    const settle = () => p.waitForTimeout(200);

    assert.equal(await shown(".ytp-chrome-bottom"), false, "control bar hidden");
    assert.equal(await shown(".ytp-ce-element"), false, "end card hidden");
    assert.equal(await shown(".ytp-caption-window-container"), true, "captions kept");

    await set({ hideSeek: false }); await settle();
    assert.equal(await shown(".ytp-bezel"), true, "seek popup shows when option off");
    await set({ hideSeek: true, hideSpeed: false }); await settle();
    assert.equal(await shown(".ytp-speedmaster-overlay"), true, "2x shows when option off");
    await set({ hideSpeed: true });

    await p.keyboard.press("Alt+Shift+KeyZ"); await settle();
    assert.equal(await shown(".ytp-chrome-bottom"), true, "hotkey disables");
    await p.keyboard.press("Alt+Shift+KeyZ"); await settle();
    assert.equal(await shown(".ytp-chrome-bottom"), false, "hotkey re-enables");

    for (const style of ["dot", "ring", "crosshair", "glow", "arrow", "trail"]) {
      await set({ cursor: style }); await settle();
      await p.mouse.move(100, 100); await p.mouse.move(300, 200, { steps: 5 });
      await p.mouse.down(); await p.waitForTimeout(80);
      const r = await p.evaluate(() => ({
        on: !!document.querySelector(".kz-cursor") && !document.querySelector(".kz-cursor").classList.contains("kz-off"),
        ripple: !!document.querySelector(".kz-ripple"),
      }));
      await p.mouse.up();
      assert.ok(r.on && r.ripple, `${style}: pointer + ripple render`);
    }
    await p.mouse.move(700, 500); await settle();
    assert.ok(await p.$eval(".kz-cursor", (e) => e.classList.contains("kz-off")), "pointer hides outside player");

    // new options
    await set({ hideCaptions: true }); await settle();
    assert.equal(await shown(".ytp-caption-window-container"), false, "captions hide on request");
    await set({ hideCaptions: false, hidePage: true }); await settle();
    assert.equal(await shown("#below"), false, "rest of page hidden");
    assert.equal(await shown(".html5-video-player"), true, "player itself stays");
    await set({ hidePage: false }); await settle();
    assert.equal(await shown("#below"), true, "page returns when option off");

    await set({ hotkey: "Ctrl+Alt+KeyK" }); await settle();
    await p.keyboard.press("Alt+Shift+KeyZ"); await settle();
    assert.equal(await shown(".ytp-chrome-bottom"), false, "old hotkey ignored");
    await p.keyboard.press("Control+Alt+KeyK"); await settle();
    assert.equal(await shown(".ytp-chrome-bottom"), true, "custom hotkey toggles");
    await p.keyboard.press("Control+Alt+KeyK"); await settle();
    await set({ hotkey: "K" }); await settle(); // invalid -> default
    await p.keyboard.press("Alt+Shift+KeyZ"); await settle();
    assert.equal(await shown(".ytp-chrome-bottom"), true, "invalid hotkey falls back to default");
    await p.keyboard.press("Alt+Shift+KeyZ"); await settle();

    await set({ cursor: "ring", idleHide: 1, cursorOpacity: 50 }); await settle();
    await p.mouse.move(120, 120); await p.mouse.move(200, 150, { steps: 3 });
    assert.equal(await p.$eval(".kz-cursor", (e) => e.classList.contains("kz-idle")), false, "not idle while moving");
    await p.waitForTimeout(1500);
    assert.equal(await p.$eval(".kz-cursor", (e) => e.classList.contains("kz-idle")), true, "fades when idle");
    await p.mouse.move(220, 160);
    assert.equal(await p.$eval(".kz-cursor", (e) => e.classList.contains("kz-idle")), false, "wakes on move");
    assert.equal(await p.evaluate(() => document.documentElement.style.getPropertyValue("--kz-opacity")), "0.5", "opacity applied");
    await set({ idleHide: 0, cursorOpacity: 100 });

    // fullscreen scope: idle outside fullscreen, active inside
    await set({ scope: "fullscreen", cursor: "hidden" }); await settle();
    assert.equal(await shown(".ytp-chrome-bottom"), true, "scope=fullscreen: UI visible when not fullscreen");
    await p.mouse.click(300, 200);
    await p.evaluate(() => document.querySelector(".html5-video-player").requestFullscreen()).catch(() => {});
    await settle();
    if (await p.evaluate(() => !!document.fullscreenElement)) {
      assert.equal(await shown(".ytp-chrome-bottom"), false, "scope=fullscreen: hidden in fullscreen");
    } else console.log("e2e: fullscreen unavailable in this browser, skipped that check");
    await p.evaluate(() => document.exitFullscreen()).catch(() => {});
    await set({ scope: "always" }); await settle();

    await set({ cursor: "system" }); await settle();
    assert.equal(await p.$(".kz-cursor"), null, "no custom pointer in system mode");

    await set({ cursor: "bogus", cursorColor: "red;}", cursorSize: "x" }); await settle();
    assert.equal(await p.evaluate(() => document.documentElement.hasAttribute("data-kz-hidecursor")), false, "bad stored values fall back to the system pointer");

    // ---------- decorative pointers, motion, particles, click effects ----------
    const q = (fn, ...a) => p.evaluate(fn, ...a);
    const wiggle = async (x0, x1, y = 180) => { await p.mouse.move(x0, y); await p.mouse.move(x1, y, { steps: 6 }); };

    await set({ cursor: "kitsumi", clickEffect: "ripple", particles: "none", motion: "auto" }); await settle();
    await wiggle(150, 300);
    await p.waitForFunction(() => document.querySelector(".kz-img")?.complete);
    const k = await q(() => {
      const img = document.querySelector(".kz-img"), box = document.querySelector(".kz-cursor");
      return { src: img.src, w: img.naturalWidth, kind: box.dataset.kind, motion: box.dataset.motion,
        moving: box.classList.contains("kz-moving"), flip: document.querySelector(".kz-flip").style.getPropertyValue("--kz-flip") };
    });
    assert.ok(k.src.endsWith("/pointers/kitsumi.svg") && k.w > 0, "bundled pointer image loads in the page");
    assert.equal(k.kind, "img", "image pointer kind");
    assert.equal(k.motion, "hop", "characters hop by default");
    assert.ok(k.moving, "kz-moving while the mouse moves");
    assert.equal(k.flip, "-1", "left-facing art turns to face right when moving right");
    await wiggle(300, 120);
    assert.equal(await q(() => document.querySelector(".kz-flip").style.getPropertyValue("--kz-flip")), "1", "turns back when moving left");
    assert.equal(await q(() => getComputedStyle(document.querySelector(".kz-anim")).animationName), "kz-hop", "hop animation runs while moving");

    await set({ cursor: "shuriken" }); await settle();
    await wiggle(200, 260);
    assert.equal(await q(() => getComputedStyle(document.querySelector(".kz-anim")).animationName), "kz-spin", "shuriken spins");

    await set({ cursor: "kunai" }); await settle();
    await p.mouse.move(100, 200); await p.mouse.move(400, 200, { steps: 4 });
    assert.match(await q(() => document.querySelector(".kz-tilt").style.transform), /rotate\((?!0deg)/, "kunai sways with velocity");

    await set({ cursor: "ring", motion: "spin" }); await settle();
    assert.equal(await q(() => document.querySelector(".kz-cursor").dataset.motion), "spin", "motion override applies to CSS pointers too");
    await set({ motion: "auto" });

    await set({ cursor: "dot", particles: "sparkles" }); await settle();
    await p.mouse.move(100, 100); await p.mouse.move(500, 300, { steps: 25 });
    assert.ok(await q(() => document.querySelectorAll(".kz-p-sparkle").length) > 3, "sparkle trail spawns");
    await p.waitForTimeout(1300);
    assert.equal(await q(() => document.querySelectorAll(".kz-p").length), 0, "particles clean themselves up");
    for (const [type, cls] of [["petals", ".kz-p-petal"], ["hearts", ".kz-p-heart"]]) {
      await set({ particles: type }); await settle();
      await p.mouse.move(100, 100); await p.mouse.move(400, 250, { steps: 15 });
      assert.ok(await q((c) => document.querySelectorAll(c).length, cls) > 0, `${type} trail spawns`);
    }
    await set({ particles: "none" });
    await p.waitForFunction(() => !document.querySelector(".kz-p"), null, { timeout: 3000 });

    await set({ clickEffect: "burst" }); await settle();
    await p.mouse.move(300, 180); await p.mouse.down(); await p.mouse.up();
    assert.equal(await q(() => document.querySelectorAll(".kz-p-sparkle").length), 10, "sparkle burst on click");
    await set({ clickEffect: "poof" }); await settle();
    await p.mouse.down(); await p.mouse.up();
    assert.equal(await q(() => document.querySelectorAll(".kz-p-poof").length), 7, "smoke poof on click");
    await p.waitForTimeout(900);

    // legacy v1.0 setting: ripple:false means no click effect
    await pop.evaluate(() => chrome.storage.local.remove("clickEffect"));
    await set({ ripple: false });
    await p.reload(); await settle();
    await p.mouse.move(310, 190); await p.mouse.move(320, 200); await p.mouse.down(); await p.mouse.up();
    assert.equal(await q(() => document.querySelectorAll(".kz-ripple, .kz-p").length), 0, "legacy ripple:false migrates to no click effect");

    // custom image
    const png = makePng(8, 8);
    await set({ cursorImage: png, cursor: "custom" }); await settle();
    await wiggle(200, 240);
    await p.waitForFunction(() => document.querySelector(".kz-img")?.complete);
    assert.equal(await q(() => document.querySelector(".kz-img").src), png, "custom image is used");
    assert.ok(await q(() => document.querySelector(".kz-img").naturalWidth) === 8, "custom image renders");
    await set({ cursorImage: "javascript:alert(1)" }); await settle();
    assert.equal(await q(() => document.documentElement.hasAttribute("data-kz-hidecursor")), false, "invalid image rejected, falls back to system");

    // ---------- meme effects ----------
    const player = (fn) => q(fn);
    await set({ cursor: "hidden", reaction: "words", reactionWords: "HELLO KITSUMI\nSECOND", sound: "boom",
      screenFx: "zoom", fxOnClick: true, clickEffect: "ripple" }); await settle();
    await p.mouse.move(320, 180); await p.mouse.move(330, 185);
    await p.mouse.down(); await p.mouse.up();
    assert.ok(["HELLO KITSUMI", "SECOND"].includes(await q(() => document.querySelector(".kz-word")?.textContent)), "meme word pops on click");
    assert.equal(await q(() => document.querySelector(".kz-cursor").dataset.kind), "none", "no pointer drawn while Pointer is Hidden");
    assert.equal(await q(() => document.querySelectorAll(".kz-ripple").length), 0, "pointer click effects need a pointer");
    assert.ok(await player(() => document.getElementById("movie_player").classList.contains("kz-zoom")), "dramatic zoom starts");
    assert.equal(await q(() => getComputedStyle(document.querySelector(".html5-video-container")).animationName), "kz-zoom", "zoom animates the video container");

    await set({ reaction: "emoji", screenFx: "shake" }); await settle();
    await p.mouse.down(); await p.mouse.up();
    assert.equal(await q(() => document.querySelectorAll(".kz-p-emoji").length), 8, "emoji burst");
    assert.ok(await player(() => document.getElementById("movie_player").classList.contains("kz-shake")), "screen shake");

    await set({ reaction: "stickers" }); await settle();
    await p.mouse.down(); await p.mouse.up();
    await p.waitForFunction(() => document.querySelector(".kz-pop")?.complete);
    assert.ok(await q(() => { const i = document.querySelector(".kz-pop"); return i.naturalWidth > 0 && /\/stickers\/.+\.svg$/.test(i.src); }), "Kitsumi pop-up sticker loads");

    await set({ fxOnClick: false, reaction: "words", screenFx: "none" }); await settle();
    await p.waitForFunction(() => !document.querySelector(".kz-word, .kz-pop, .kz-p"), null, { timeout: 3000 });
    await p.mouse.move(700, 500);
    await p.keyboard.press("Alt+Shift+KeyX");
    assert.ok(await q(() => !!document.querySelector(".kz-word")), "meme hotkey fires with the mouse off the player");
    await p.mouse.move(300, 200); await p.mouse.down(); await p.mouse.up();
    assert.equal(await q(() => document.querySelectorAll(".kz-word").length), 1, "click does nothing when Fire on click is off");

    const clicks = () => p.evaluate(() => window.clicks || 0);
    const c0 = await clicks();
    await p.mouse.click(300, 200);
    assert.equal(await clicks(), c0 + 1, "clicks reach the player by default");
    await set({ lockClicks: true }); await settle();
    await p.mouse.click(300, 200);
    assert.equal(await clicks(), c0 + 1, "Clicks don't pause video blocks clicks on the player");
    await set({ lockClicks: false, reaction: "none", sound: "none" }); await settle();
    assert.equal(await p.$(".kz-cursor"), null, "effect layer removed when nothing needs it");

    await set({ caption: true, captionTop: "when kitsumi", captionBottom: "does it for you", sticker: "kitsumi-wave", stickerPos: "tl" }); await settle();
    assert.equal(await q(() => document.querySelector("#movie_player .kz-cap-top").textContent), "when kitsumi", "caption top text");
    assert.equal(await q(() => getComputedStyle(document.querySelector(".kz-cap-bottom")).textTransform), "uppercase", "caption styled as meme text");
    await p.waitForFunction(() => document.querySelector(".kz-sticker")?.complete);
    await p.waitForTimeout(600); // pop-in animation
    const st = await q(() => { const i = document.querySelector(".kz-sticker"), r = i.getBoundingClientRect(); return { w: i.naturalWidth, left: r.left, width: r.width, pos: i.dataset.pos }; });
    assert.ok(st.w > 0 && st.pos === "tl" && st.left < 40 && Math.abs(st.width - 640 * 0.18) < 2, "sticker loads in the top-left at 18% width");
    await set({ enabled: false }); await settle();
    assert.equal(await p.$(".kz-overlay"), null, "overlay hidden when zen is off");
    await set({ enabled: true, caption: false, sticker: "none" }); await settle();
    assert.equal(await p.$(".kz-overlay"), null, "overlay removed when caption and sticker are off");
    assert.deepEqual(errors, [], "no errors in the page console");

    // ---------- pointer area + independence from UI hiding ----------
    await set({ cursor: "dot", pointerArea: "youtube" }); await settle();
    await p.mouse.move(300, 200); await p.mouse.move(700, 500, { steps: 3 });
    const area = await q(() => { const b = document.querySelector(".kz-cursor"); return { page: b.classList.contains("kz-page"), parent: b.parentElement.tagName, off: b.classList.contains("kz-off"), hide: document.documentElement.getAttribute("data-kz-hidecursor") }; });
    assert.deepEqual(area, { page: true, parent: "HTML", off: false, hide: "page" }, "all-of-YouTube pointer follows the mouse off the player");
    await set({ pointerArea: "player" }); await settle();
    await p.mouse.move(300, 200); await p.mouse.move(700, 500, { steps: 3 });
    assert.ok(await q(() => document.querySelector(".kz-cursor").classList.contains("kz-off")), "player-only pointer hides off the player");
    await set({ enabled: false }); await settle();
    await p.mouse.move(300, 200); await p.mouse.move(320, 210);
    assert.equal(await q(() => !document.querySelector(".kz-cursor").classList.contains("kz-off")), true, "pointer swap works with UI hiding off");
    await set({ enabled: true, cursor: "system" }); await settle();

    // ---------- sticker modes ----------
    const stickerShown = () => q(() => { const i = document.querySelector(".kz-sticker"); return !!i && !i.hidden; });
    await set({ sticker: "random", stickerShow: "hotkey", stickerTime: 1 }); await settle();
    assert.equal(await stickerShown(), false, "hotkey mode: hidden until the hotkey");
    await p.keyboard.press("Alt+Shift+KeyS");
    assert.equal(await stickerShown(), true, "sticker hotkey pops it in");
    assert.match(await q(() => document.querySelector(".kz-sticker").src), /\/stickers\/.+\.svg$/, "random picks a built-in sticker");
    await p.waitForTimeout(1300);
    assert.equal(await stickerShown(), false, "pops out after the pop-in time");
    await set({ stickerShow: "always" }); await settle();
    assert.equal(await stickerShown(), true, "always mode shows it");
    await p.keyboard.press("Alt+Shift+KeyS");
    assert.equal(await stickerShown(), false, "always mode: hotkey hides it");
    await p.keyboard.press("Alt+Shift+KeyS");
    assert.equal(await stickerShown(), true, "and shows it again");
    await set({ sticker: "none", stickerShow: "always" }); await settle();

    // ---------- Live Kitsumi ----------
    await set({ cursor: "kitsumi-live", clickEffect: "none" }); await settle();
    await p.mouse.move(150, 180); await p.mouse.move(420, 180, { steps: 8 });
    const lv = await q(() => ({
      layers: [...document.querySelectorAll(".kz-shape > img")].map((i) => i.className.replace("kz-img kz-live-", "")),
      lx: +document.querySelector(".kz-live-pupil").style.getPropertyValue("--lx"),
    }));
    assert.deepEqual(lv.layers, ["base", "eye", "pupil", "mouth", "extra"], "live pointer is layered");
    assert.ok(lv.lx > 0.3, "eye looks the way she moves");
    await p.mouse.down(); await p.mouse.up();
    assert.match(await q(() => document.querySelector(".kz-live-eye").src), /eye-(wink|happy)\.svg$/, "reacts to a click");
    await p.waitForTimeout(800);
    await q(() => { window.dz = 0; new MutationObserver(() => { if (document.querySelector(".kz-cursor.kz-dizzy")) window.dz++; }).observe(document.querySelector(".kz-cursor"), { attributes: true }); });
    for (let loop = 0; loop < 4; loop++) {
      for (let i = 0; i <= 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        await p.mouse.move(320 + Math.cos(a) * 80, 180 + Math.sin(a) * 80);
        await p.waitForTimeout(16);
      }
    }
    assert.ok(await q(() => window.dz > 0), "circling fast makes her dizzy (head spin)");
    await set({ cursor: "system" }); await settle();

    // more click particles
    await set({ cursor: "dot" }); await settle();
    for (const [effect, cls] of [["petals", ".kz-p-petal"], ["hearts", ".kz-p-heart"], ["confetti", ".kz-p-confetti"], ["flowers", ".kz-p-flower"]]) {
      await set({ clickEffect: effect }); await settle();
      await p.mouse.move(300, 180); await p.mouse.move(305, 182); await p.mouse.down(); await p.mouse.up();
      assert.ok(await q((c) => document.querySelectorAll(c).length, cls) >= 8, `${effect} click burst`);
    }
    await set({ cursor: "system", clickEffect: "ripple" }); await settle();

    // every bundled image loads
    const broken = await pop.evaluate(() => Promise.all(
      [...Object.values(KZ.POINTERS), ...Object.values(KZ.STICKERS)].filter((x) => x.img)
        .concat(["base", "pupil", "eye-normal", "eye-dizzy", "mouth-wavy", "extra-sleepy"].map((n) => ({ img: `pointers/live/${n}.svg` }))).map((x) =>
        new Promise((r) => { const i = new Image(); i.onload = () => r(i.naturalWidth ? null : x.img); i.onerror = () => r(x.img); i.src = `../${x.img}`; })))
      .then((l) => l.filter(Boolean)));
    assert.deepEqual(broken, [], "all bundled pointer and sticker images load");

    // ---------- popup UI ----------
    await pop.reload();
    await pop.click('.tabs button[data-tab="pointer"]');
    await pop.click('.tile[title="Shuriken"]');
    await until(async () => (await stored("cursor")) === "shuriken", "picker saves the choice");
    assert.equal(await pop.getAttribute('.tile[title="Shuriken"]', "aria-checked"), "true", "picked tile is marked");
    await pop.setInputFiles("#file", { name: "me.png", mimeType: "image/png", buffer: Buffer.from(makePng(600, 300).split(",")[1], "base64") });
    await until(async () => (await stored("cursorImage")).startsWith("data:image/png"), "uploaded image saved");
    assert.equal(await stored("cursor"), "custom", "upload selects the custom pointer");
    const up = await stored("cursorImage");
    const dims = await pop.evaluate((u) => new Promise((r) => { const i = new Image(); i.onload = () => r([i.width, i.height]); i.src = u; }), up);
    assert.deepEqual(dims, [256, 128], "uploaded image is scaled down to 256px");
    await pop.selectOption("#particles", "petals");
    await until(async () => (await stored("particles")) === "petals", "trail select saves");

    await pop.click('.tabs button[data-tab="meme"]');
    await pop.selectOption("#reaction", "mix");
    assert.equal(await pop.isVisible("#reactionWords"), true, "word list shown for word reactions");
    await pop.fill("#reactionWords", "TRY KITSUMI\nSO GOOD");
    await until(async () => (await stored("reactionWords")) === "TRY KITSUMI\nSO GOOD", "word list saves");
    await pop.click('#stickerGrid .tile[title="POW!"]');
    await until(async () => (await stored("sticker")) === "pow", "sticker picker saves");
    await pop.fill("#captionTop", "top text");
    await until(async () => (await stored("captionTop")) === "top text", "caption saves");
    assert.deepEqual(await pop.evaluate(() => KZSound.NAMES.map((n) => KZSound.play(n, 5))),
      ["pop", "bonk", "boing", "boom", "airhorn", "whoosh", "chime"], "every sound synthesizes without errors");
    await pop.click("#testSound");

    console.log("e2e: all checks passed");
  } finally {
    await ctx.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });

// Solid-color RGBA PNG as a data: URL (no image library needed).
function makePng(w, h) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 4, Buffer.from([255, 140, 60, 255]))]);
  const raw = Buffer.concat(Array(h).fill(row));
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
  return "data:image/png;base64," + png.toString("base64");
}
