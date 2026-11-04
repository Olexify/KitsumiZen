# KitsumiZen

A small browser extension for **Chrome** and **Firefox** that hides the YouTube player UI and leaves only the video.
Use it for screen recording, presentations, screenshots, or distraction-free viewing. When you want the opposite,
it can also add fun: decorative pointers, meme reactions, sound effects, captions and stickers for recordings and ads.

Separate from the main Kitsumi language-learning extension.

It does **not** replace or redesign the player. It injects CSS that hides the visual chrome and draws its own
layers on top, so YouTube's player, keyboard shortcuts (space, `k`, `f`, arrows, `c`, …) and SPA navigation keep working.

## What gets hidden

Control bar, progress bar, title bar, top/bottom gradients, tooltips and menus, pause overlay, cards and end-screen
suggestions, watermark, play/seek flash icons, loading spinner, annotations, and the mouse cursor over the player.
Captions are left alone unless you hide them.

## Use

- Click the toolbar icon and flip the switch, or
- press **Alt+Shift+Z** on YouTube (change it in the popup: click the Hotkey field and press a combo with Ctrl, Alt or Cmd).

Settings are remembered. Default is on with the pointer hidden and no effects.

### General tab

- **Apply**: always, or only while the player is fullscreen.
- **Hide**: seek / volume popups (the "+5 seconds" flash), the hold-to-speed "2x" indicator, captions, and the rest of
  the page (header, sidebar, comments; best effort, since the layout is YouTube's own).

Under **Scenes** on the General tab, one click applies a whole setup: Clean record, Tutorial, Kawaii, Meme mode or
Cozy pet. **Save current** stores your own named setups (up to 8; hotkeys and uploaded images are not part of a scene).

### Pointer tab

Pick a pointer from the live-preview grid:

- **Simple**: System (default), Hidden, Dot, Ring, Crosshair, Glow, Arrow, Comet.
- **Live Kitsumi**: an interactive Kitsumi whose eye follows your movement and whose mood reacts to how you use the
  mouse: excited when you move fast, startled when you stop suddenly, a dizzy head spin if you circle (you choose how
  easily), annoyed and then crying if you shake the mouse, a wink or laugh when you click, love eyes on a double click,
  giggles when you click rapidly, shades when you hold the button, a curious look over links and buttons, her eye
  glancing up and down as you scroll, a hello after you have been away, and a yawn before she dozes off when idle.
  "Live Kitsumi reactions" can limit her to the basic moods or just the eye.
- **Decorative** (original art): Kitsumi, Face, Wink, Smitten, Sleepy, Cool, LOL, Shocked, Crying, Pout, Shinobi, Party, and friends Neko, Usagi, Tanuki, Panda, Piyo, Kero, Obake, Paw, Foxfire, Fan, Fox tail, Kanzashi,
  Sakura, Pony racer, Ninja fox, Shuriken, Kunai, Ramen, Carrot, Horseshoe. The friends blink every few seconds.
- **Your image**: upload a PNG, JPEG, GIF (animation kept), WebP or SVG. Choose a center or top-left hot spot.

Hover a tile and click its ★ to pin it to a Favorites row at the top; the search box filters by name or keyword
("cat", "ninja", "frog"…).

**Next pointer hotkey** (default **Alt+Shift+C**) switches to the next pointer in the list while you are on YouTube.

**Show pointer on**: the YouTube player only, all of YouTube, or every website (asks for access to all sites when
you pick it). The pointer works whether or not the player UI is hidden; pick System to turn it off.

Then tune color, size, opacity, fade-when-idle, and:

- **Motion**: Auto (each pointer's own), face direction, hop & face (characters run and turn around), spin, sway.
- **Turning around** (pointers that face the way you move): by default the mouse point swaps to the mirrored spot (the
  other ear) when the character turns, so it never drifts; or never turn around, or turn around the point itself.
- **Hopping** (pointers that hop): jump while the mouse moves, all the time, only on click, or never; choose whether
  they keep hopping for a moment after the mouse stops, plus hop height and speed.
- **Trail**: sparkles, sakura petals or hearts.
- **Mouse point** (image pointers): the real mouse point and particles sit at the pointer's top-left tip (Kitsumi: her ear
  tip) or at its center. Characters always move, sway and hop as if centered.
- **Click effect**: ripple, sparkle burst, smoke poof, sakura petals, hearts, confetti, golden flowers, shockwave,
  stars, bubbles, fireworks or emoji.

Pointers are drawn inside the player, so they show in fullscreen and in screen recordings.

**Performance** (General tab): "Effects quality" is Smooth and pretty, Balanced (default) or Light. Light uses fewer
particles, no drop shadows, no blinking or breathing and a calmer pet, to save battery. Pointers on other websites run
in the top frame only unless you tick "Also in embedded frames".

### Pet tab

A **companion pet** (any friend, or a Kitsumi head) lives on the page: it roams the screen, follows the mouse or sits
in a corner, naps when idle, hops when you click and sends hearts when you click right on it. It never blocks clicks.
Choose its behavior, size and whether it sleeps.

### Meme tab

Effects fire on click on the video and/or with the **meme hotkey** (default **Alt+Shift+X**, fires at the mouse,
or at the center of the player if the mouse is elsewhere).

- **Try it**: fires the current effects once at the center of the video in your active YouTube tab, so you can
  preview a setup without clicking.
- **Combos**: named chains of effects, one step per line as `delay-ms action what`, for example
  `0 sound rimshot`, `120 words SKILL ISSUE`, `0 fx shake`, `150 emoji party`, `300 sticker random`, `0 click confetti`.
  Four are built in (Epic fail, Hype, Cute, Bonk); edit them, add your own (up to 8), give each its own hotkey, or
  pick one to run on every click / meme hotkey instead of the plain effects below.
- **Reaction**: meme words ("BONK!", "+1000 AURA", "NANI?!"… or your own list, one per line), emoji burst,
  a sticker popping up at the cursor, or a random mix.
- **Sound**: pop, bonk, boing, boom, air horn, ninja whoosh, sparkle chime, coin, laser, record scratch, sad trombone, rimshot, meow, shop bell, power-up, bubbles, ta-da or random, with volume and a ▶ preview.
- **Emoji**: pick a set (classic memes, party, love, animals, food, spooky, faces, space, nature) or type your own,
  plus style (burst, fountain, float up, rain, ring), amount and size.
- **Screen effect**: shake, or a dramatic zoom into the spot you clicked.
- **Clicks don't pause video**: stops clicks on the video from reaching YouTube so you can click effects while recording
  (use `k` or space to play / pause).
- **Caption**: classic top / bottom meme text over the video.
- **Sticker**: a corner sticker (bob, wiggle, pulse or spin): built-in Kitsumi stickers (Hi!, Love, LOL, Shock,
  Cool, Wink, Peace, Pout, Cry, Hmm?, Sleepy) and her friends (Neko, Usagi, Tanuki, Panda, Piyo, Kero, Obake), POW! / WOW! / SUGOI! / KAWAII! bursts, your own upload (e.g. a logo for an ad), or **Random**.
  - **Show: Always**: stays on screen; the **sticker hotkey** (default **Alt+Shift+S**) hides / shows it, and Random
    switches to a new sticker every few seconds.
  - **Show: On hotkey**: hidden until you press the sticker hotkey, then pops in for a few seconds (Random picks a new
    one each time).

Sounds are played in the YouTube tab, so tab-audio screen recorders capture them.

## Art, sounds and other people's characters

All bundled pointers and stickers in `pointers/` and `stickers/` are original artwork made for this project, and every
sound is synthesized live with the Web Audio API (no audio files or samples). They are covered by the license below: all rights reserved, no redistribution.

Uploaded images stay in your browser's extension storage and are never sent anywhere. If you upload characters from
games, anime or other brands, you are responsible for having the rights to use them, especially in ads or other
commercial videos, where using someone else's characters is typically not allowed without a license.

## Install

Chrome / Edge / Brave:
1. Download or clone this repo.
2. Open `chrome://extensions`, enable **Developer mode**.
3. **Load unpacked** and select this folder.

Firefox (115+):
1. Open `about:debugging#/runtime/this-firefox`.
2. **Load Temporary Add-on…** and pick `manifest.json`.

To package for the stores: `python3 scripts/build.py` (or `npm run build`) writes `dist/kitsumizen-chrome.zip` and `dist/kitsumizen-firefox.zip`; they differ only in the manifest.

## How it works

- `src/content.js` sets a `data-kitsumizen` attribute on `<html>` at `document_start`; `src/zen.css` hides player
  elements only under that attribute. Pure CSS keyed on the root element survives YouTube's dynamic navigation and
  player re-renders with no observers.
- The pointer and effects are a layer appended inside the player (`src/pointer.css`, `src/meme.css`, `src/meme.js`);
  screen effects animate YouTube's own video container rather than replacing it.
- `src/sounds.js` synthesizes the sound effects; `src/defaults.js` holds the pointer / sticker registry, defaults and
  validation of everything read from storage.

No data is collected and no network requests are made. If YouTube renames a class, add the new selector to `src/zen.css`.

## Artwork source

Kitsumi's pointers, stickers, the Live Kitsumi layers and the app icon are generated from shared parts by
`python3 scripts/art/kitsumi.py`; `node scripts/art/render-icons.js` renders the PNG icons.

## Development

`npm install && npm test` runs an end-to-end check in Chromium against a mock player page (no network).
Set `CHROME_PATH` if Playwright can't find a browser.

To add a pointer, drop an SVG in `pointers/` and register it in `POINTERS` in `src/defaults.js`; stickers work the
same way with `stickers/` and `STICKERS`.

## License

Source-available, **all rights reserved**. You can read the code and use the extension (including in your videos), but
you may not redistribute it, republish it in any store, or build derivative works without written permission. See
[LICENSE](LICENSE) for the full terms.
