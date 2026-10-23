#!/usr/bin/env python3
"""Generates Kitsumi's friends: original chibi animal heads (pointers) and happy stickers.

Cat, Bunny, Tanuki, Panda, Chick - simple shapes, one outline colour, same 64x64 box as Kitsumi.

Run from the repo root:  python3 scripts/art/friends.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from kitsumi import write  # noqa: E402

SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">\n'
EYE = "#3a2230"


def eyes(kind, color=EYE, cx=(23.5, 40.5), y=36):
    out = ""
    for x in cx:
        if kind == "happy":  # closed ^ ^
            out += f'  <path d="M{x - 3.2} {y + 1} Q{x} {y - 4} {x + 3.2} {y + 1}" fill="none" stroke="{EYE}" stroke-width="1.9" stroke-linecap="round"/>\n'
        else:
            out += (f'  <ellipse cx="{x}" cy="{y}" rx="3" ry="4.1" fill="{color}"/>\n'
                    f'  <circle cx="{x - 1}" cy="{y - 1.6}" r="1.25" fill="#fff"/>\n'
                    f'  <circle cx="{x + 1.2}" cy="{y + 1.6}" r=".6" fill="#fff"/>\n')
    return out


def mouth(kind, y=44):
    if kind == "happy":
        return (f'  <path d="M28 {y - 1} Q32 {y + 6} 36 {y - 1} Z" fill="#c2394b" stroke="{EYE}" stroke-width="1" stroke-linejoin="round"/>\n'
                f'  <path d="M30 {y + 2.4} Q32 {y + 1.6} 34 {y + 2.4}" fill="none" stroke="#ff8fa3" stroke-width="1.4" stroke-linecap="round"/>\n')
    return f'  <path d="M28.6 {y} Q30.3 {y + 2.4} 32 {y} Q33.7 {y + 2.4} 35.4 {y}" fill="none" stroke="{EYE}" stroke-width="1.3" stroke-linecap="round"/>\n'


BLUSH = ('  <ellipse cx="17.5" cy="42" rx="3.4" ry="2" fill="#ff8fa3" opacity=".65"/>\n'
         '  <ellipse cx="46.5" cy="42" rx="3.4" ry="2" fill="#ff8fa3" opacity=".65"/>\n')
NOSE = '  <ellipse cx="32" cy="40.2" rx="1.7" ry="1.2" fill="#ff7f9a" stroke="#8a3a50" stroke-width=".6"/>\n'
FACE = lambda fill: f'  <ellipse cx="32" cy="37" rx="22" ry="19" fill="{fill}"/>\n'  # noqa: E731
OUT = 'stroke="#6b4a52" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"'


BLINK = ("  <style>.blink { transform-box: fill-box; transform-origin: center; animation: b 4.2s infinite; }"
         " @keyframes b { 0%, 93%, 100% { transform: scaleY(1); } 96% { transform: scaleY(.08); } }</style>\n")


def wrap(comment, back, face, front, expr, eye=EYE, eye_happy=None):
    e = eyes(expr, eye_happy if expr == "happy" and eye_happy else eye)
    if expr == "normal":  # pointers blink every few seconds (CSS animation runs inside <img> SVGs)
        e = f'  <g class="blink">\n{e}  </g>\n'
    return (SVG + f"  <!-- {comment} (original KitsumiZen art) -->\n" + (BLINK if expr == "normal" else "")
            + f'  <g {OUT}>\n{back}{face}  </g>\n' + BLUSH + e + mouth(expr)
            + f'  <g {OUT}>\n{front}  </g>\n</svg>\n')


def cat(expr):
    fur, dark = "#ffe0b8", "#f0a45f"
    back = (f'  <path d="M12 26 L10 5 Q10 3 12.5 4.4 L27 14 Z" fill="{fur}"/>\n'
            f'  <path d="M52 26 L54 5 Q54 3 51.5 4.4 L37 14 Z" fill="{fur}"/>\n'
            '  <path d="M13.5 22 L12.8 9 L22 15.4 Z M50.5 22 L51.2 9 L42 15.4 Z" fill="#ffb3c4" stroke="none"/>\n')
    front = (f'  <path d="M32 19 L32 24 M26.5 20 L27.6 24.4 M37.5 20 L36.4 24.4" fill="none" stroke="{dark}" stroke-width="1.8"/>\n'
             + NOSE
             + '  <path d="M14 39 L5 37.6 M14 42 L5.6 43.4 M50 39 L59 37.6 M50 42 L58.4 43.4" fill="none" stroke="#9b7a80" stroke-width=".9"/>\n'
             # bell collar
             + '  <path d="M20 53 Q32 59 44 53 L43.4 56 Q32 62 20.6 56 Z" fill="#d6283a"/>\n'
             + '  <circle cx="32" cy="58.4" r="3" fill="#f2c14e" stroke="#a8741a" stroke-width=".9"/>\n'
             + '  <path d="M29.6 58.4 H34.4 M32 59.2 V61" stroke="#a8741a" stroke-width=".7" fill="none"/>\n')
    return wrap("Neko: cream cat with a bell collar", back, FACE(fur), front, expr)


def bunny(expr):
    back = ''.join(
        f'  <g transform="rotate({r} {x} 22)">\n'
        f'    <ellipse cx="{x}" cy="12" rx="6.2" ry="14.5" fill="#fffafc"/>\n'
        f'    <ellipse cx="{x}" cy="13" rx="3" ry="10" fill="#ffc2d2" stroke="none"/>\n  </g>\n'
        for x, r in ((21, -10), (43, 10)))
    front = (NOSE
             + '  <path d="M32 41.4 V43" stroke="#8a3a50" stroke-width=".8" fill="none"/>\n'
             # ribbon bow on the left ear
             + '  <path d="M16 21 L9 17 L9.5 26 Z M16 21 L23 17 L22.5 26 Z" fill="#ff5c8a"/>\n'
             + '  <circle cx="16" cy="21" r="2.2" fill="#ff8fb1"/>\n')
    return wrap("Usagi: white bunny with a pink bow", back, FACE("#fffafc"), front, expr)


def tanuki(expr):
    back = ('  <circle cx="13" cy="21" r="7.5" fill="#a87b55"/>\n  <circle cx="51" cy="21" r="7.5" fill="#a87b55"/>\n'
            '  <circle cx="13" cy="21" r="3.6" fill="#5a3b2a" stroke="none"/>\n  <circle cx="51" cy="21" r="3.6" fill="#5a3b2a" stroke="none"/>\n')
    patches = ('  <ellipse cx="23.5" cy="36" rx="7.6" ry="8.4" fill="#5a3b2a" stroke="none" transform="rotate(-18 23.5 36)"/>\n'
               '  <ellipse cx="40.5" cy="36" rx="7.6" ry="8.4" fill="#5a3b2a" stroke="none" transform="rotate(18 40.5 36)"/>\n')
    front = ('  <ellipse cx="32" cy="46" rx="11" ry="8" fill="#f3dfc4" stroke="none"/>\n' + NOSE.replace("#ff7f9a", "#3a2230")
             # leaf on the head
             + '  <path d="M32 21 C22 20 22 7 34 4 C42 9 41 19 32 21 Z" fill="#6fbf5a"/>\n'
             + '  <path d="M32 20 C33 14 34 9 34 5" fill="none" stroke="#3f8a35" stroke-width=".9"/>\n')
    return wrap("Tanuki: raccoon-dog with a leaf", back, FACE("#b98a62") + patches, front, expr, eye="#24140e", eye_happy="#fff4e6")


def panda(expr):
    back = ('  <circle cx="13" cy="19" r="7.5" fill="#2b2530"/>\n  <circle cx="51" cy="19" r="7.5" fill="#2b2530"/>\n')
    patches = ('  <ellipse cx="23.5" cy="36" rx="7" ry="8.6" fill="#2b2530" stroke="none" transform="rotate(-22 23.5 36)"/>\n'
               '  <ellipse cx="40.5" cy="36" rx="7" ry="8.6" fill="#2b2530" stroke="none" transform="rotate(22 40.5 36)"/>\n')
    front = '  <ellipse cx="32" cy="40.4" rx="2.3" ry="1.6" fill="#2b2530" stroke="none"/>\n'
    return wrap("Panda: round panda head", back, FACE("#fffdfb") + patches, front, expr, eye="#3d3446", eye_happy="#fff")


def chick(expr):
    back = ('  <path d="M32 18 C28 11 24 9 22 5 C27 5 31 8 32 14 C33 8 37 5 42 5 C40 9 36 11 32 18 Z" fill="#ffd44d"/>\n')
    front = ('  <path d="M27.6 39 Q32 35.6 36.4 39 Q32 44.4 27.6 39 Z" fill="#ff9a3d"/>\n'
             '  <path d="M4 40 Q10 33 13 40 Q10 45 4 40 Z M60 40 Q54 33 51 40 Q54 45 60 40 Z" fill="#ffc531"/>\n')
    return wrap("Piyo: round yellow chick", back, FACE("#ffe56a"), front, expr)


def frog(expr):
    back = """  <circle cx="19" cy="22" r="8.5" fill="#8fd16a"/>
  <circle cx="45" cy="22" r="8.5" fill="#8fd16a"/>
"""
    front = """  <path d="M20 45 Q32 53 44 45" fill="none" stroke="#3f7a35" stroke-width="1.4"/>
  <circle cx="28.4" cy="40.4" r=".8" fill="#3f7a35" stroke="none"/>
  <circle cx="35.6" cy="40.4" r=".8" fill="#3f7a35" stroke="none"/>
"""
    return wrap("Kero: green frog", back, FACE("#8fd16a"), front, expr, eye="#1f3b1a").replace(mouth(expr), "")


def ghost(expr):
    body = """  <path d="M10 38 C10 18 20 12 32 12 C44 12 54 18 54 38 L54 54 Q49 49 45 54 Q40 59 36 54 Q32 49 28 54 Q24 59 19 54 Q14 49 10 54 Z" fill="#f4f6ff"/>
"""
    return wrap("Obake: friendly little ghost", "", body, "", expr, eye="#2b2b45")


FRIENDS = {"neko": cat, "usagi": bunny, "tanuki": tanuki, "panda": panda, "piyo": chick, "kero": frog, "obake": ghost}

if __name__ == "__main__":
    for name, fn in FRIENDS.items():
        write(f"pointers/friend-{name}.svg", fn("normal"))
        write(f"stickers/friend-{name}.svg", fn("happy"))
    print("wrote friends art")
