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
<div class="ytp-caption-window-container"></div><a href="#" id="lnk" style="position:absolute;left:300px;top:300px;color:#fff">link</a></div><div id="below">below</div><div id="masthead-container">m</div>
<script>document.getElementById("movie_player").addEventListener("click", () => { window.clicks = (window.clicks || 0) + 1; });</script>
</body></html>`;

(async () => {
  // Unpacked extension ids are derived from the folder path (UTF-16 on Windows).
  const id = [...crypto.createHash("sha256").update(process.platform === "win32" ? Buffer.from(EXT, "utf16le") : EXT).digest("hex").slice(0, 32)]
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

    // popup "Try it" fires the effects on the video without a click
    await set({ reaction: "words" }); await settle();
    const tried = await pop.evaluate(async () => {
      for (const tab of await chrome.tabs.query({})) { // tab urls are hidden without the tabs permission
        const res = await chrome.tabs.sendMessage(tab.id, { kz: "test" }).catch(() => null);
        if (res?.ok) return true;
      }
      return false;
    });
    assert.equal(tried, true, "Try it reports success");
    assert.ok(["HELLO KITSUMI", "SECOND"].includes(await q(() => document.querySelector(".kz-word")?.textContent)), "Try it pops the reaction");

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
    // sensitivity: "off" never gets dizzy, "easy" needs far less circling
    await set({ dizzy: "off" }); await settle();
    await p.waitForTimeout(2500);
    await q(() => { window.dz = 0; });
    for (let loop = 0; loop < 4; loop++) {
      for (let i = 0; i <= 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        await p.mouse.move(320 + Math.cos(a) * 80, 180 + Math.sin(a) * 80);
        await p.waitForTimeout(16);
      }
    }
    assert.equal(await q(() => window.dz), 0, "dizzy 'never' ignores circling");
    await set({ dizzy: "easy", dizzyTime: 1 }); await settle();
    await q(() => { window.dz = 0; });
    for (let i = 0; i <= 12; i++) { // a bit less than one loop
      const a = (i / 16) * Math.PI * 2;
      await p.mouse.move(320 + Math.cos(a) * 80, 180 + Math.sin(a) * 80);
      await p.waitForTimeout(16);
    }
    assert.ok(await q(() => window.dz > 0), "dizzy 'easy' reacts to under one loop");
    await set({ dizzy: "normal", dizzyTime: 2 }); await settle();
    // more Live moods and interactions
    const eye = () => q(() => document.querySelector(".kz-live-eye").src.split("/").pop());
    const rest = () => p.waitForTimeout(1900);
    await set({ dizzy: "normal" }); await settle(); await rest();
    await p.mouse.move(200, 250); await p.mouse.move(310, 308, { steps: 4 }); await p.waitForTimeout(800); // (a sudden stop startles her first)
    assert.equal(await eye(), "eye-up.svg", "curious over a link");
    await p.mouse.move(150, 120, { steps: 4 }); await p.waitForTimeout(800);
    assert.equal(await eye(), "eye-normal.svg", "calm again away from it");
    await p.mouse.dblclick(150, 120); await p.waitForTimeout(100);
    assert.equal(await eye(), "eye-heart.svg", "double click: love");
    await rest();
    for (let i = 0; i < 4; i++) await p.mouse.click(150, 120);
    await p.waitForTimeout(100);
    assert.equal(await eye(), "eye-lol.svg", "rapid clicks: giggles");
    await rest();
    await p.mouse.down(); await p.waitForTimeout(800);
    assert.equal(await eye(), "eye-shades.svg", "holding the button: shades");
    await p.mouse.up(); await rest();
    for (let i = 0; i < 10; i++) { await p.mouse.move(i % 2 ? 100 : 400, 120); await p.waitForTimeout(40); }
    await p.waitForTimeout(150);
    assert.equal(await eye(), "eye-pout.svg", "shaking the mouse: annoyed");
    await rest();
    await p.mouse.wheel(0, 120); await p.waitForTimeout(100);
    assert.equal(await q(() => document.querySelector(".kz-live-pupil").style.getPropertyValue("--ly")), "1.8", "scrolling: the eye glances down");
    await set({ liveReact: "off" }); await settle(); await rest();
    for (let i = 0; i < 4; i++) await p.mouse.click(150, 120);
    await p.waitForTimeout(100);
    assert.equal(await eye(), "eye-normal.svg", "reactions off: always calm");
    await set({ liveReact: "basic" }); await settle(); await rest();
    for (let i = 0; i < 4; i++) await p.mouse.click(150, 120);
    await p.waitForTimeout(100);
    assert.match(await eye(), /eye-(wink|happy)\.svg$/, "basic reactions: only the original moods");
    await set({ liveReact: "full" }); await settle();
    await p.mouse.move(120, 100); await p.mouse.move(130, 105); await p.waitForTimeout(5200);
    assert.equal(await q(() => document.querySelector(".kz-live-mouth").src.split("/").pop()), "mouth-o.svg", "a long pause: she yawns");
    await set({ cursor: "system" }); await settle();

    // more click particles
    await set({ cursor: "dot" }); await settle();
    for (const [effect, cls] of [["petals", ".kz-p-petal"], ["hearts", ".kz-p-heart"], ["confetti", ".kz-p-confetti"], ["flowers", ".kz-p-flower"],
      ["stars", ".kz-p-star"], ["bubbles", ".kz-p-bubble"]]) {
      await set({ clickEffect: effect }); await settle();
      await p.mouse.move(300, 180); await p.mouse.move(305, 182); await p.mouse.down(); await p.mouse.up();
      assert.ok(await q((c) => document.querySelectorAll(c).length, cls) >= 8, `${effect} click burst`);
    }
    // next-pointer hotkey
    await set({ cursor: "kitsumi" }); await settle();
    await p.keyboard.press("Alt+Shift+C");
    await until(async () => (await stored("cursor")) === "kitsumi-head", "cycle hotkey moves to the next pointer");
    await set({ cursor: "dot" }); await settle();

    // hop behavior
    const anim = () => q(() => getComputedStyle(document.querySelector(".kz-anim")).animationName);
    await set({ cursor: "kitsumi", clickEffect: "none", motion: "auto", hopMode: "always", hopHeight: 150, hopSpeed: 120 }); await settle();
    assert.equal(await anim(), "kz-hop", "hop mode 'always' hops without moving");
    assert.equal(await q(() => document.querySelector(".kz-cursor").style.getPropertyValue("--kz-hop-h")), "1.5", "hop height is applied");
    await set({ hopMode: "off" }); await settle();
    assert.notEqual(await anim(), "kz-hop", "hop mode 'off' never hops");
    await set({ hopMode: "click" }); await settle();
    await p.mouse.move(300, 180); await p.mouse.move(305, 182); await p.waitForTimeout(300);
    assert.notEqual(await anim(), "kz-hop", "click mode: no hop while moving");
    await p.mouse.down();
    assert.equal(await anim(), "kz-hop", "click mode: hops when clicked");
    await p.mouse.up();
    await set({ hopMode: "moving", hopStop: 1, hopHeight: 100, hopSpeed: 100 }); await settle();
    await p.mouse.move(320, 190); await p.mouse.move(325, 195);
    await p.waitForTimeout(500);
    assert.equal(await anim(), "kz-hop", "keeps hopping for a while after the mouse stops");
    await p.waitForTimeout(900);
    assert.notEqual(await anim(), "kz-hop", "stops hopping after the delay");
    await set({ hopStop: 0.15, cursor: "dot" }); await settle();

    // turning around: the point mirrors to the other side, or never turns
    const hx = () => q(() => Number(document.querySelector(".kz-cursor").style.getPropertyValue("--kz-hx")));
    await set({ cursor: "kitsumi-head", motion: "face", flipMode: "mirror", hopMode: "moving" }); await settle();
    await p.mouse.move(400, 200); await p.mouse.move(300, 200, { steps: 6 }); await p.waitForTimeout(200);
    const left = await hx();
    await p.mouse.move(420, 200, { steps: 8 }); await p.waitForTimeout(300);
    const right = await hx();
    assert.ok(Math.abs(left + right - 1) < 0.001 && left !== right, "mirror mode: the point swaps to the symmetric spot");
    await set({ flipMode: "none" }); await settle();
    await p.mouse.move(300, 200, { steps: 8 }); await p.waitForTimeout(300);
    assert.equal(await q(() => document.querySelector(".kz-flip").style.getPropertyValue("--kz-flip")), "1", "no-turn mode never flips");
    await set({ flipMode: "mirror", motion: "auto", cursor: "dot" }); await settle();

    // performance levels
    await set({ cursor: "friend-neko", perf: "balanced", particles: "none" }); await settle();
    assert.equal(await q(() => document.documentElement.getAttribute("data-kz-perf")), "balanced", "perf level is mirrored on the page");
    assert.equal(await q(() => document.querySelectorAll(".kz-cursor .kz-shape img").length), 2, "friends blink: eyes-shut copy sits over the art");
    await set({ perf: "light" }); await settle();
    assert.equal(await q(() => document.querySelectorAll(".kz-cursor .kz-shape img").length), 1, "light: no blinking");
    assert.equal(await q(() => getComputedStyle(document.querySelector(".kz-img")).filter), "none", "light: no drop shadow");
    await set({ cursor: "dot", particles: "sparkles" }); await settle();
    await p.mouse.move(60, 60); await p.mouse.move(800, 400, { steps: 60 });
    assert.ok(await q(() => document.querySelectorAll(".kz-p").length) <= 20, "light: at most 20 trail particles at once");
    await set({ perf: "quality", cursor: "dot", particles: "sparkles" }); await settle();
    await p.mouse.move(60, 60); await p.mouse.move(800, 400, { steps: 60 });
    assert.ok(await q(() => document.querySelectorAll(".kz-p").length) > 20, "quality: a longer trail");
    await set({ perf: "balanced", particles: "none", cursor: "system" }); await settle();

    // companion pet
    await set({ pet: "friend-neko", petMode: "perch", petSize: 60, cursor: "system" }); await settle();
    assert.equal(await q(() => document.querySelectorAll(".kz-pet").length), 1, "pet appears");
    assert.ok((await q(() => document.querySelector(".kz-pet img").getAttribute("src"))).endsWith("pointers/friend-neko.svg"), "pet wears its art");
    await until(() => q(() => { const r = document.querySelector(".kz-pet").getBoundingClientRect(); return r.right > innerWidth - 40 && r.bottom > innerHeight - 40; }), "pet walks to the corner", 12000);
    const pc = await q(() => { const r = document.querySelector(".kz-pet").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await p.mouse.move(pc[0], pc[1]); await p.mouse.down(); await p.mouse.up();
    assert.ok(await q(() => document.querySelectorAll(".kz-pet-heart").length) >= 4, "clicking the pet shows hearts");
    assert.equal(await q(() => document.querySelector(".kz-pet-body").classList.contains("hop")), true, "pet hops on click");
    await set({ pet: "none" }); await settle();
    assert.equal(await q(() => document.querySelectorAll(".kz-pet").length), 0, "pet leaves when turned off");
    await set({ cursor: "dot" }); await settle();

    // newer click effects, and emoji from the user's own set
    await set({ clickEffect: "shockwave" }); await settle();
    await p.mouse.move(300, 180); await p.mouse.move(305, 182); await p.mouse.down(); await p.mouse.up();
    assert.equal(await q(() => document.querySelectorAll(".kz-shock").length), 2, "shockwave is a double ring");
    await set({ clickEffect: "fireworks" }); await settle();
    await p.mouse.move(300, 180); await p.mouse.move(305, 182); await p.mouse.down(); await p.mouse.up();
    await p.waitForTimeout(300);
    assert.ok(await q(() => document.querySelectorAll(".kz-p-sparkle").length) >= 20, "fireworks fire two bursts");
    await set({ clickEffect: "emoji", emojiSet: "custom", emojiCustom: "🦊🍣", emojiCount: 6, emojiStyle: "ring" }); await settle();
    await p.mouse.move(300, 180); await p.mouse.move(305, 182); await p.mouse.down(); await p.mouse.up();
    assert.deepEqual(await q(() => [...document.querySelectorAll(".kz-p-emoji")].map((e) => e.textContent)),
      ["🦊", "🍣", "🦊", "🍣", "🦊", "🍣"], "emoji click effect uses the custom set");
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
    // popup remembers its scroll position per tab
    await pop.evaluate(() => { document.scrollingElement.scrollTop = 120; });
    await pop.waitForTimeout(400);
    await pop.reload();
    await pop.waitForTimeout(400);
    assert.ok(await pop.evaluate(() => document.scrollingElement.scrollTop) > 50 || await pop.evaluate(() => document.scrollingElement.scrollHeight <= innerHeight), "scroll position restored");

    // sections fold and stay folded
    await pop.click('.tabs button[data-tab="meme"]');
    await pop.click('#tab-meme h2.fold:has-text("Emoji")');
    assert.equal(await pop.isVisible("#emojiSet"), false, "folding hides a section");
    await pop.reload();
    await pop.click('.tabs button[data-tab="meme"]');
    assert.equal(await pop.isVisible("#emojiSet"), false, "folded state is remembered");
    await pop.click('#tab-meme h2.fold:has-text("Emoji")');
    assert.equal(await pop.isVisible("#emojiSet"), true, "unfolding shows it again");
    await pop.click('.tabs button[data-tab="pointer"]');

    // favorites and search
    await pop.hover('.tile[title="Panda"]');
    await pop.click('.tile[title="Panda"] .star');
    await until(async () => (await stored("favorites"))?.includes("friend-panda"), "star saves a favorite");
    assert.equal(await pop.evaluate(() => document.querySelector(".gridlabel").textContent), "Favorites", "favorites group comes first");
    await pop.fill("#pointerSearch", "bunny");
    assert.deepEqual(await pop.evaluate(() => [...document.querySelectorAll("#grid .tile")].map((t) => t.title)), ["Usagi"], "search filters tiles");
    await pop.fill("#pointerSearch", "");
    await pop.click('.tile[title="Panda"] .star');
    await until(async () => (await stored("favorites")).length === 0, "star toggles a favorite off");
    assert.equal(await stored("cursor"), "shuriken", "starring does not change the pointer");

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
    const played = await pop.evaluate(() => [KZSound.NAMES, KZSound.NAMES.map((n) => KZSound.play(n, 5))]);
    assert.ok(played[0].length >= 17, "all sounds registered");
    assert.deepEqual(played[1], played[0], "every sound synthesizes without errors");
    await pop.click("#testSound");

    // combos: built-ins exist, can be edited, bound and chosen for clicks
    await pop.click('.tabs button[data-tab="meme"]');
    assert.equal(await pop.evaluate(() => document.querySelectorAll("#comboPick option").length), 5, "four built-in combos plus New");
    await pop.selectOption("#comboOnClick", "Bonk");
    await until(async () => (await stored("comboOnClick")) === "Bonk", "combo for click saves");
    await pop.selectOption("#comboPick", "new");
    await until(async () => (await stored("combos")).length === 5, "new combo is added");
    await pop.fill("#comboSteps", "0 words HELLO COMBO\n50 emoji party\n100 click stars");
    await until(async () => (await stored("combos"))[4].steps.includes("HELLO COMBO"), "combo steps save");
    await pop.fill("#comboName", "Mine");
    await until(async () => (await stored("combos"))[4].name === "Mine", "combo renames");
    await set({ comboOnClick: "Mine", fxOnClick: true, lockClicks: false, enabled: true, scope: "always", emojiCount: 8, cursor: "dot", reaction: "none", sound: "none", screenFx: "none", clickEffect: "none" }); await settle();
    const before = await q(() => document.querySelectorAll(".kz-p-emoji").length);
    await p.mouse.move(300, 180); await p.mouse.move(305, 182); await p.mouse.down(); await p.mouse.up();
    await p.waitForTimeout(400);
    assert.equal(await q(() => document.querySelector(".kz-word")?.textContent), "HELLO COMBO", "combo shows its words on click");
    assert.ok(await q(() => document.querySelectorAll(".kz-p-emoji").length) - before >= 8, "combo emoji step fires later");
    assert.ok(await q(() => document.querySelectorAll(".kz-p-star").length) >= 8, "combo click step fires later");
    await pop.click("#comboDelete");
    await until(async () => (await stored("combos")).length === 4 && (await stored("comboOnClick")) === "none", "deleting the combo clears the click choice");
    await pop.click('.tabs button[data-tab="general"]');

    // scenes: built-in apply, own setups save and delete
    await pop.click('.tabs button[data-tab="general"]');
    await pop.click('#scenes .chip:has-text("Kawaii")');
    await until(async () => (await stored("cursor")) === "kitsumi-live" && (await stored("pet")) === "friend-neko", "built-in scene applies");
    await pop.fill("#sceneName", "My setup");
    await pop.click("#sceneSave");
    await until(async () => (await stored("scenes"))?.[0]?.name === "My setup", "scene saves");
    await pop.click('#scenes .chip:has-text("Clean record")');
    await until(async () => (await stored("cursor")) === "system", "another scene replaces the settings");
    await pop.click('#scenes .chip:has-text("My setup")');
    await until(async () => (await stored("cursor")) === "kitsumi-live", "saved scene restores the settings");
    await pop.click('#scenes .chip:has-text("My setup") .chip-x');
    await until(async () => (await stored("scenes")).length === 0, "saved scene deletes");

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
