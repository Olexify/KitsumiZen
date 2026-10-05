# KitsumiZen

A small browser extension for **Chrome** and **Firefox** that hides the YouTube player UI and leaves only the video.
Use it for screen recording, presentations, screenshots, or distraction-free viewing. When you want the opposite,
it can also add fun: decorative pointers, meme reactions, sound effects, captions and stickers for recordings and ads.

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

### Pointer tab

Pick a pointer from the live-preview grid:

- **Simple**: Hidden (default), System, Dot, Ring, Crosshair, Glow, Arrow, Comet.
- **Decorative** (original art): Kitsumi, Pony racer, Ninja fox, Shuriken, Kunai, Ramen, Carrot, Horseshoe.
- **Your image**: upload a PNG, JPEG, GIF (animation kept), WebP or SVG. Choose a center or top-left hot spot.

Then tune color, size, opacity, fade-when-idle, and:

- **Motion**: Auto (each pointer's own), face direction, hop & face (characters run and turn around), spin, sway.
- **Trail**: sparkles, sakura petals or hearts.
- **Click effect**: ripple, sparkle burst or smoke poof.

Pointers are drawn inside the player, so they show in fullscreen and in screen recordings.

### Meme tab

Effects fire on click on the video and/or with the **meme hotkey** (default **Alt+Shift+X**, fires at the mouse,
or at the center of the player if the mouse is elsewhere).

- **Reaction**: meme words ("BONK!", "+1000 AURA", "NANI?!"… or your own list, one per line), emoji burst,
  Kitsumi pop-up stickers, or a random mix.
- **Sound**: pop, bonk, boing, boom, air horn, ninja whoosh, sparkle chime or random, with volume and a ▶ preview.
- **Screen effect**: shake, or a dramatic zoom into the spot you clicked.
- **Clicks don't pause video**: stops clicks on the video from reaching YouTube so you can click effects while recording
  (use `k` or space to play / pause).
- **Caption**: classic top / bottom meme text over the video.
- **Sticker**: pin a sticker in a corner (bob, wiggle, pulse or spin). Built-in Kitsumi stickers (Hi!, Love, LOL,
  Shock, Cool) and POW! / WOW! bursts, or upload your own, e.g. a logo for an ad.

Sounds are played in the YouTube tab, so tab-audio screen recorders capture them.

## Art, sounds and other people's characters

All bundled pointers and stickers in `pointers/` and `stickers/` are original artwork made for this project, and every
sound is synthesized live with the Web Audio API (no audio files or samples). They are MIT licensed with the code.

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

To package a zip: `./scripts/build.sh` (outputs `dist/kitsumizen.zip`).

## How it works

- `src/content.js` sets a `data-kitsumizen` attribute on `<html>` at `document_start`; `src/zen.css` hides player
  elements only under that attribute. Pure CSS keyed on the root element survives YouTube's dynamic navigation and
  player re-renders with no observers.
- The pointer and effects are a layer appended inside the player (`src/pointer.css`, `src/meme.css`, `src/meme.js`);
  screen effects animate YouTube's own video container rather than replacing it.
- `src/sounds.js` synthesizes the sound effects; `src/defaults.js` holds the pointer / sticker registry, defaults and
  validation of everything read from storage.

No data is collected and no network requests are made. If YouTube renames a class, add the new selector to `src/zen.css`.

## Development

`npm install && npm test` runs an end-to-end check in Chromium against a mock player page (no network).
Set `CHROME_PATH` if Playwright can't find a browser.

To add a pointer, drop an SVG in `pointers/` and register it in `POINTERS` in `src/defaults.js`; stickers work the
same way with `stickers/` and `STICKERS`.

## License

MIT
