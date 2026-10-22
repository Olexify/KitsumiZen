#!/usr/bin/env python3
"""Generates the Kitsumi artwork (pointers, stickers, icon) from shared parts.

Kitsumi: long wavy pink hair with a swoop over one eye, amber eye, pink-orange fox
ears with white fluff, gold flower hair ornament with tassel, floral pink kimono
with red gold-trimmed collar, red obi with gold cord and knot, orange tail with a
cream tip, geta sandals.

Run from the repo root:  python3 scripts/art/kitsumi.py
Then render PNG icons:   node scripts/art/render-icons.js
"""
import math
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))

INK = "#9c3d52"      # outline
HAIR_HI = "#ffd3dd"
GOLD, GOLD_INK = "#f2c14e", "#a8741a"
RED = "#d6283a"


def f(v):
    return f"{v:.1f}".rstrip("0").rstrip(".")


def wavy(points, amp, closed=True, center=None):
    """Path through points with every segment bulging outward (curly hair / fur)."""
    if center is None:
        center = (sum(p[0] for p in points) / len(points), sum(p[1] for p in points) / len(points))
    pts = points + ([points[0]] if closed else [])
    d = f"M{f(pts[0][0])} {f(pts[0][1])}"
    for a, b in zip(pts, pts[1:]):
        mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        dx, dy = b[0] - a[0], b[1] - a[1]
        ln = math.hypot(dx, dy) or 1
        nx, ny = dy / ln, -dx / ln
        if (mx + nx - center[0]) ** 2 + (my + ny - center[1]) ** 2 < (mx - center[0]) ** 2 + (my - center[1]) ** 2:
            nx, ny = -nx, -ny
        d += f" Q{f(mx + nx * amp)} {f(my + ny * amp)} {f(b[0])} {f(b[1])}"
    return d + (" Z" if closed else "")


def mirror(points):
    return [(60 - x, y) for x, y in points]


DEFS = f"""  <defs>
    <linearGradient id="kh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffa3b6"/><stop offset="1" stop-color="#ee6f8c"/></linearGradient>
    <linearGradient id="ke" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffab8f"/><stop offset="1" stop-color="#f27d78"/></linearGradient>
    <linearGradient id="kt" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#f2762c"/><stop offset="1" stop-color="#ffab5c"/></linearGradient>
    <linearGradient id="ki" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8461a"/><stop offset="1" stop-color="#ffb35a"/></linearGradient>
    <linearGradient id="kk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0f3"/><stop offset="1" stop-color="#ffd6df"/></linearGradient>
  </defs>
"""

# ---------- parts (64x64, head centered near x=30) ----------
EARS = f"""    <path d="M16 18 L12.5 2.5 L27 12 Z" fill="url(#ke)"/>
    <path d="{wavy([(17.4, 15.4), (15.2, 6.4), (23.4, 11.8)], 0.9)}" fill="#fffaf6" stroke="none"/>
    <path d="M44 18 L47.5 2.5 L33 12 Z" fill="url(#ke)"/>
    <path d="{wavy([(42.6, 15.4), (44.8, 6.4), (36.6, 11.8)], 0.9)}" fill="#fffaf6" stroke="none"/>
"""

BACK_LONG = [(30, 7.5), (40, 8.5), (46.5, 15), (48.5, 24), (50.5, 30), (51, 36), (52.6, 42), (52, 48), (53, 54),
             (47.5, 57.5), (40, 57), (20, 57), (12.5, 57.5), (7, 54), (8, 48), (7.4, 42), (9, 36), (9.5, 30),
             (11.5, 24), (13.5, 15), (20, 8.5)]
BACK_SHORT = [(30, 7.5), (40, 8.5), (46.5, 15), (48.5, 24), (50, 30), (50, 36), (49, 41), (43, 43), (17, 43),
              (11, 41), (10, 36), (10, 30), (11.5, 24), (13.5, 15), (20, 8.5)]
LOCK = [(16.6, 23.5), (14.4, 29.5), (15, 35.5), (13, 41), (14.2, 47), (17.4, 45.4), (17.2, 39.5), (19.2, 33.5), (19.8, 27)]
LOCK_SHORT = [(16.6, 23.5), (14.6, 29.5), (15, 35), (14, 40.4), (17.6, 40), (18.6, 34), (19.8, 27)]


def back_hair(long=True):
    return f'    <path d="{wavy(BACK_LONG if long else BACK_SHORT, 2.1, center=(30, 30))}" fill="url(#kh)"/>\n'


def front_hair(long=True):
    lock = LOCK if long else LOCK_SHORT
    return (f'    <path d="{wavy(lock, 1.2)}" fill="url(#kh)"/>\n'
            f'    <path d="{wavy(mirror(lock), 1.2)}" fill="url(#kh)"/>\n'
            # forehead bangs
            '    <path d="M16.5 26 C16 17 22 12.5 30 12.5 C38 12.5 44 17 43.5 26 L40.6 21.4 L38.2 25 L35.4 20.4 '
            'L32.6 24.2 L31 19.6 Z" fill="url(#kh)" stroke="none"/>\n'
            # signature swoop covering one eye
            '    <path d="M32.5 13.5 C25 14.5 18.8 20 17.4 28 C16.8 33 18.4 37.4 21.2 39.6 C22 35.6 25 33.2 '
            '28.8 32.6 C29.8 26.8 30.8 20.6 34 16 Z" fill="url(#kh)"/>\n'
            f'    <path d="M30.6 15.6 C25.6 18 21.6 23 20.4 30 M28.6 19.6 C25.4 23 23.6 27.4 23.2 33" fill="none" '
            f'stroke="#f58aa2" stroke-width=".9"/>\n'
            f'    <path d="M22.5 14.8 Q30 11.6 38.5 15.2" fill="none" stroke="{HAIR_HI}" stroke-width="1.5"/>\n')


FACE = '    <ellipse cx="30" cy="29" rx="12.5" ry="11.5" fill="#ffece3"/>\n'

ORNAMENT = (''.join(f'    <circle cx="{f(17.8 + 1.8 * math.cos(a))}" cy="{f(15.4 + 1.8 * math.sin(a))}" r="1.3" '
                    f'fill="{GOLD}" stroke="{GOLD_INK}" stroke-width=".5"/>\n'
                    for a in [i * 2 * math.pi / 6 - math.pi / 2 for i in range(6)])
            + f'    <circle cx="17.8" cy="15.4" r="1.05" fill="#fffdf8" stroke="{GOLD_INK}" stroke-width=".4"/>\n'
            + f'    <path d="M17.8 17.6 L17.4 20.6" stroke="{GOLD_INK}" stroke-width=".7" fill="none"/>\n'
            + f'    <path d="M16.1 21 Q17.4 20 18.7 21 L18.5 26 Q17.4 26.8 16.3 26 Z" fill="{GOLD}" stroke="{GOLD_INK}" stroke-width=".5"/>\n'
            + f'    <path d="M16.9 21.6 V25.6 M17.9 21.6 V25.8" stroke="{GOLD_INK}" stroke-width=".35"/>\n')

# visible eye (viewer's right); the other is under the hair swoop
EYES = {
    "normal": f"""  <ellipse cx="35.6" cy="30.6" rx="3.2" ry="4" fill="#5a1e12"/>
  <ellipse cx="35.6" cy="31.5" rx="2.4" ry="2.9" fill="url(#ki)"/>
  <ellipse cx="35.7" cy="31.1" rx="1" ry="1.4" fill="#4a160c"/>
  <circle cx="34.4" cy="29.2" r="1.3" fill="#fff"/>
  <circle cx="36.7" cy="33" r=".6" fill="#fff"/>
  <path d="M32 28.1 Q35.6 25.3 39.3 27.6 L40.3 26.7" fill="none" stroke="#5a1e12" stroke-width="1.5" stroke-linecap="round"/>
""",
    "happy": '  <path d="M32.6 31.6 Q35.6 27.4 38.6 31.6" fill="none" stroke="#5a1e12" stroke-width="1.8" stroke-linecap="round"/>\n',
    "shock": """  <defs><linearGradient id="gloom" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b7fe0" stop-opacity=".55"/><stop offset="1" stop-color="#5b7fe0" stop-opacity="0"/></linearGradient>
    <clipPath id="facec"><ellipse cx="30" cy="29" rx="12.5" ry="11.5"/></clipPath></defs>
  <rect x="17" y="16" width="26" height="15" fill="url(#gloom)" clip-path="url(#facec)"/>
  <path d="M33.2 21.6 V25.4 M35.6 21 V25 M38 21.6 V25.4" stroke="#5b7fe0" stroke-width=".8" stroke-linecap="round" opacity=".8"/>
  <ellipse cx="35.6" cy="30.6" rx="3.6" ry="4.3" fill="#fff" stroke="#5a1e12" stroke-width="1.1"/>
  <circle cx="35.6" cy="31" r="1.75" fill="url(#ki)" stroke="#7a2a12" stroke-width=".5"/>
  <circle cx="35.6" cy="31" r=".75" fill="#3a0f08"/>
  <circle cx="34.9" cy="30.2" r=".55" fill="#fff"/>
  <path d="M31.8 27.4 Q35.6 24.6 39.6 27 L40.6 26.1 M32.4 34.4 Q35.6 36.4 38.8 34.4" fill="none" stroke="#5a1e12" stroke-width="1.1" stroke-linecap="round"/>
""",

    "heart": f"""  <path d="M35.6 34.8 C31 31.5 30.8 27.6 33.3 27.2 C34.5 27 35.3 27.8 35.6 28.8 C35.9 27.8 36.7 27 37.9 27.2 C40.4 27.6 40.2 31.5 35.6 34.8 Z" fill="#ff3f7a" stroke="#8a1538" stroke-width=".8" stroke-linejoin="round"/>
  <circle cx="33.7" cy="29" r=".8" fill="#fff"/>
""",
    "lol": """  <path d="M38.8 28.8 L33.6 30.8 L38.8 32.8" fill="none" stroke="#5a1e12" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M39.6 32.6 C42 35.5 42.6 38.5 41.4 41" fill="none" stroke="#5ec8ff" stroke-width="2.2" stroke-linecap="round" opacity=".9"/>
""",
    "wink": '  <path d="M32.4 30.6 Q35.6 32.6 38.8 30.2" fill="none" stroke="#5a1e12" stroke-width="1.7" stroke-linecap="round"/>\n',
    "shades": """  <g fill="#111">
    <rect x="17.5" y="26.6" width="25" height="2"/>
    <rect x="19" y="28.4" width="9.5" height="3.6"/><rect x="20" y="32" width="7.5" height="1.6"/><rect x="21.2" y="33.6" width="5" height="1.3"/>
    <rect x="31.5" y="28.4" width="9.5" height="3.6"/><rect x="32.5" y="32" width="7.5" height="1.6"/><rect x="33.7" y="33.6" width="5" height="1.3"/>
  </g>
  <g fill="#fff"><rect x="20.4" y="29.2" width="1.6" height="1.2"/><rect x="22" y="30.4" width="1.6" height="1.2"/><rect x="32.9" y="29.2" width="1.6" height="1.2"/><rect x="34.5" y="30.4" width="1.6" height="1.2"/></g>
""",
}

MOUTHS = {
    "smile": f'  <path d="M28.4 36.4 Q30.6 38.2 32.8 36.2" fill="none" stroke="{INK}" stroke-width="1.1" stroke-linecap="round"/>\n',
    "open": f"""  <path d="M28 35.6 Q30.6 40.2 33.2 35.6 Z" fill="#c2394b" stroke="{INK}" stroke-width=".9" stroke-linejoin="round"/>
  <path d="M29.3 37.6 Q30.6 38.6 31.9 37.6 Q30.6 36.8 29.3 37.6 Z" fill="#ff8a9a"/>
""",
    "o": f"""  <path d="M28.5 36.2 Q30.6 34.6 32.7 36.2 Q33.4 39.4 30.6 39.9 Q27.8 39.4 28.5 36.2 Z" fill="#7a2232" stroke="{INK}" stroke-width=".9" stroke-linejoin="round"/>
  <path d="M29.2 39 Q30.6 37.8 32 39 Q30.6 39.9 29.2 39 Z" fill="#ff8a9a"/>
""",
    "smirk": f'  <path d="M28.4 37 Q31.2 38.4 33.2 36" fill="none" stroke="{INK}" stroke-width="1.1" stroke-linecap="round"/>\n',
    "laugh": f"""  <path d="M26.2 35 Q30.6 43 35 35 Z" fill="#c2394b" stroke="{INK}" stroke-width=".9" stroke-linejoin="round"/>
  <path d="M27 35.4 L34.2 35.4 L33.6 36.6 L27.6 36.6 Z" fill="#fff"/>
  <path d="M28.4 39.4 Q30.6 41.4 32.8 39.4 Q30.6 38.2 28.4 39.4 Z" fill="#ff8a9a"/>
""",
}

BLUSH = """  <ellipse cx="39.8" cy="35.4" rx="2.4" ry="1.3" fill="#ff8fa3" opacity=".7"/>
  <ellipse cx="22.6" cy="37.4" rx="2" ry="1.1" fill="#ff8fa3" opacity=".55"/>
"""

TAIL_PTS = [(39, 55), (45, 57.2), (52, 55.4), (57, 49.4), (59.6, 41), (58.4, 33), (54.6, 27.2),
            (51, 30), (52.2, 37), (50.4, 44), (45.4, 49.2), (39.6, 50.4)]


def tail():
    d = wavy(TAIL_PTS, 1.3)
    return (f'    <clipPath id="ktc"><path d="{d}"/></clipPath>\n'
            f'    <path d="{d}" fill="url(#kt)"/>\n'
            f'    <circle cx="55.8" cy="29.4" r="8.2" fill="#fff4e8" stroke="none" clip-path="url(#ktc)"/>\n'
            f'    <path d="{d}" fill="none" stroke="#a8501e"/>\n'
            '    <path d="M45 52 Q51 50 54 44 M47.6 47.4 Q52 44 53.4 38" fill="none" stroke="#ffc58e" stroke-width=".8"/>\n')


def flower(x, y, r, color, center="#f2c14e"):
    petals = ''.join(f'<circle cx="{f(x + r * math.cos(a))}" cy="{f(y + r * math.sin(a))}" r="{f(r * 0.85)}"/>'
                     for a in [i * 2 * math.pi / 5 - math.pi / 2 for i in range(5)])
    return f'<g fill="{color}">{petals}</g><circle cx="{f(x)}" cy="{f(y)}" r="{f(r * 0.55)}" fill="{center}"/>'


def body(wave=False):
    pattern = ''.join(flower(x, y, r, c) for x, y, r, c in [
        (23.6, 45.6, .9, "#e8344e"), (36.2, 46.4, .8, "#fff"), (21.6, 55.4, .9, "#fff"),
        (37.8, 55.2, .9, "#e8344e"), (26.4, 56.8, .75, "#e8344e"), (33.6, 57.2, .7, "#fff")])
    sleeve_l = "M21 43.5 C17 44 15 47 15.2 51 L15.6 55.5 Q18.5 57 22 55.5 L22.6 46 Z"
    sleeve_r = "M39 43.5 C43 44 45 47 44.8 51 L44.4 55.5 Q41.5 57 38 55.5 L37.4 46 Z"
    out = (f'    <clipPath id="kb"><path d="M21 43 Q30 39.5 39 43 L42.5 58 Q30 60.5 17.5 58 Z"/></clipPath>\n'
           '    <path d="M21 43 Q30 39.5 39 43 L42.5 58 Q30 60.5 17.5 58 Z" fill="url(#kk)"/>\n'
           f'    <g clip-path="url(#kb)" stroke="none">{pattern}</g>\n'
           '    <path d="M26.6 41.6 L30 46.4 L33.4 41.6 Z" fill="#fff" stroke="none"/>\n'
           f'    <path d="M25 42 L30 48.6 L35 42" fill="none" stroke="{RED}" stroke-width="2.4"/>\n'
           f'    <path d="M25.6 42 L30 47.8 L34.4 42" fill="none" stroke="{GOLD}" stroke-width=".6"/>\n'
           f'    <path d="M19.6 48.6 Q30 51 40.4 48.6 L41.1 52.4 Q30 55 18.9 52.4 Z" fill="#c81e35"/>\n'
           f'    <path d="M19.4 50.6 Q30 53.1 40.7 50.6" fill="none" stroke="{GOLD}" stroke-width="1"/>\n'
           + ''.join(f'    <circle cx="{f(30 + 1.15 * math.cos(a))}" cy="{f(51.9 + 1.15 * math.sin(a))}" r=".95" fill="{GOLD}" stroke="{GOLD_INK}" stroke-width=".35"/>\n'
                     for a in [i * 2 * math.pi / 6 - math.pi / 2 for i in range(6)])
           + '    <circle cx="30" cy="51.9" r=".7" fill="#fffdf8" stroke="none"/>\n'
           f'    <path d="M29.3 53 L28.9 56.6 M30.7 53 L31.1 56.6" stroke="{GOLD}" stroke-width="1.1"/>\n'
           + (f'    <path d="{sleeve_l}" fill="url(#kk)"/>\n' if not wave else "")
           + f'    <path d="{sleeve_r}" fill="url(#kk)"/>\n'
           + (f'    <path d="M15.5 54.2 Q18.5 55.8 22.1 54.2" fill="none" stroke="{RED}" stroke-width="1.6"/>\n' if not wave else "")
           + f'    <path d="M44.5 54.2 Q41.5 55.8 37.9 54.2" fill="none" stroke="{RED}" stroke-width="1.6"/>\n'
           + (f'    <ellipse cx="28.8" cy="55.8" rx="2" ry="1.5" fill="#ffece3"/>\n'
              f'    <ellipse cx="31.2" cy="55.8" rx="2" ry="1.5" fill="#ffece3"/>\n' if not wave else
              f'    <ellipse cx="31.6" cy="55.8" rx="2" ry="1.5" fill="#ffece3"/>\n')
           # geta sandals
           + '    <ellipse cx="25.6" cy="59" rx="2.4" ry="1.5" fill="#fff" stroke-width=".9"/>\n'
           '    <ellipse cx="34.4" cy="59" rx="2.4" ry="1.5" fill="#fff" stroke-width=".9"/>\n'
           f'    <path d="M24.4 58.3 L25.6 59.5 L26.8 58.3 M33.2 58.3 L34.4 59.5 L35.6 58.3" fill="none" stroke="{RED}" stroke-width=".9"/>\n'
           '    <rect x="23" y="60.1" width="5.2" height="1.7" rx=".8" fill="#8a5a3a" stroke-width=".8"/>\n'
           '    <rect x="31.8" y="60.1" width="5.2" height="1.7" rx=".8" fill="#8a5a3a" stroke-width=".8"/>\n')
    return out


WAVE_ARM = f"""    <path d="M20.5 45 C17 43 14.5 40.5 12.6 37.4 L16.6 35 C18 37.6 20 39.6 22.6 41 Z" fill="url(#kk)"/>
    <path d="M12.6 37.4 L16.6 35" fill="none" stroke="{RED}" stroke-width="1.6"/>
    <circle cx="13" cy="33.6" r="2.6" fill="#ffece3"/>
"""
EXTRAS = {
    "wave": """  <path d="M8.6 31 q-2.4 -1.2 -3.2 -3.6 M7.6 35 q-2.8 -0.2 -4.4 -2" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>
  <path d="M8.6 31 q-2.4 -1.2 -3.2 -3.6 M7.6 35 q-2.8 -0.2 -4.4 -2" fill="none" stroke="#9c3d52" stroke-width="1.2" stroke-linecap="round"/>
""",
    "shock": """  <path d="M45.4 19.5 C47.6 22.8 48.2 25 46.6 26.4 C45 27.6 43 26.2 43.8 24 C44.2 22.8 44.8 21.2 45.4 19.5 Z" fill="#9fdcff" stroke="#2a7fb8" stroke-width=".8"/>
  <path d="M5 12 L8.5 14 M4 18.5 L8 18.5 M6 6.5 L9 10 M59 12 L55.5 14 M60 18.5 L56 18.5 M58 6.5 L55 10" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
  <path d="M5 12 L8.5 14 M4 18.5 L8 18.5 M6 6.5 L9 10 M59 12 L55.5 14 M60 18.5 L56 18.5 M58 6.5 L55 10" stroke="#5a1e12" stroke-width="1.5" stroke-linecap="round"/>
""",
    "love": ''.join(f"""  <path d="M{x} {y + 4} C{x - 4} {y + 1} {x - 4} {y - 2.6} {x - 2} {y - 2.8} C{x - 1} {y - 2.9} {x - .2} {y - 2.2} {x} {y - 1.3} C{x + .2} {y - 2.2} {x + 1} {y - 2.9} {x + 2} {y - 2.8} C{x + 4} {y - 2.6} {x + 4} {y + 1} {x} {y + 4} Z" fill="#ff5c8a" stroke="#8a1538" stroke-width=".7" transform="rotate({r} {x} {y})"/>
""" for x, y, r in ((55, 10, 14), (7, 13, -12), (59, 20, 22))),
    "cool": '  <path d="M54 7 Q54.9 11.1 59 12 Q54.9 12.9 54 17 Q53.1 12.9 49 12 Q53.1 11.1 54 7 Z" fill="#fffbe6" stroke="#e0a21b" stroke-width=".7"/>\n',
    "wink": '  <path d="M47 18 Q47.9 21.1 51 22 Q47.9 22.9 47 26 Q46.1 22.9 43 22 Q46.1 21.1 47 18 Z" fill="#fffbe6" stroke="#e0a21b" stroke-width=".6"/>\n',
}

SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">\n'


def head_group(eyes, mouth, long=True):
    return (f'  <g stroke="{INK}" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round">\n'
            + EARS + back_hair(long) + FACE + "  </g>\n"
            + EYES[eyes] + BLUSH + MOUTHS[mouth]
            + f'  <g stroke="{INK}" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round">\n'
            + front_hair(long) + ORNAMENT + "  </g>\n")


def full(eyes="normal", mouth="smile", extra="", wave=False, comment="Kitsumi"):
    # Eyes go on top of the face but under the hair swoop; shades sit on top of everything.
    top_eyes = eyes == "shades"
    s = SVG + f"  <!-- {comment} (original KitsumiZen art) -->\n" + DEFS
    s += f'  <g stroke="{INK}" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round">\n'
    s += EARS + back_hair(True) + tail() + body(wave) + FACE + "  </g>\n"
    s += ("" if top_eyes else EYES[eyes]) + BLUSH + MOUTHS[mouth]
    s += f'  <g stroke="{INK}" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round">\n'
    s += front_hair(True) + ORNAMENT + (WAVE_ARM if wave else "") + "  </g>\n"
    s += (EYES[eyes] if top_eyes else "") + extra + "</svg>\n"
    return s


def head(eyes="normal", mouth="smile", comment="Kitsumi head"):
    # Short back hair, scaled up to fill the box.
    inner = (f'  <g stroke="{INK}" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round">\n'
             + EARS + back_hair(False) + FACE + "  </g>\n"
             + EYES[eyes] + BLUSH + MOUTHS[mouth]
             + f'  <g stroke="{INK}" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round">\n'
             + front_hair(False) + ORNAMENT + "  </g>\n")
    return (SVG + f"  <!-- {comment} (original KitsumiZen art) -->\n" + DEFS
            + f'  <g transform="translate(32 33.5) scale(1.38) translate(-30 -24)">\n{inner}  </g>\n</svg>\n')


def tail_pointer():
    # Big fluffy curved tail; its cream tip points to the top-left (the hot spot).
    pts = [(4, 4), (14, 4.5), (26, 7.5), (38, 13.5), (48, 22.5), (55, 33), (58, 44), (57, 53), (60, 61),
           (52, 60), (46, 54.5), (38, 50.5), (28, 45), (18, 37), (10, 27), (5.5, 16)]
    d = wavy(pts, 2.6)
    return (SVG + "  <!-- Kitsumi's tail (original KitsumiZen art) -->\n" + DEFS
            + f'  <clipPath id="tt"><path d="{d}"/></clipPath>\n'
            + f'  <path d="{d}" fill="url(#kt)"/>\n'
            + '  <g clip-path="url(#tt)"><path d="M0 0 L27 0 Q24 12 25 19 Q15 22 11 31 L0 31 Z" fill="#fff4e8"/></g>\n'
            + f'  <path d="{d}" fill="none" stroke="#a8501e" stroke-width="1.3" stroke-linejoin="round"/>\n'
            + '  <path d="M30 22 Q42 30 50 44 M24 31 Q36 40 46 52 M38 18 Q48 27 54 39" fill="none" stroke="#ffc58e" stroke-width="1.2" stroke-linecap="round"/>\n'
            + '  <path d="M10 9 Q17 12 22 17 M8 15 Q12 19 15 24" fill="none" stroke="#efd5c2" stroke-width="1.1" stroke-linecap="round"/>\n'
            + "</svg>\n")


def kanzashi():
    # Gold flower hair ornament with cord and tassels; hangs from the flower (hot spot).
    petals = ''.join(
        f'  <ellipse cx="{f(32 + 8.6 * math.cos(a))}" cy="{f(20 + 8.6 * math.sin(a))}" rx="6" ry="4.4" '
        f'transform="rotate({f(math.degrees(a))} {f(32 + 8.6 * math.cos(a))} {f(20 + 8.6 * math.sin(a))})" '
        f'fill="url(#gz)" stroke="{GOLD_INK}" stroke-width="1.1"/>\n'
        for a in [i * 2 * math.pi / 6 - math.pi / 2 for i in range(6)])
    tassel = lambda x: (f'  <path d="M{x - 3.4} 46 Q{x} 43.6 {x + 3.4} 46 L{x + 3} 61 Q{x} 63 {x - 3} 61 Z" fill="url(#gz)" stroke="{GOLD_INK}" stroke-width="1"/>\n'
                        f'  <path d="M{x - 1.6} 47.4 V60.6 M{x} 47 V61.4 M{x + 1.6} 47.4 V60.6" stroke="{GOLD_INK}" stroke-width=".6"/>\n'
                        f'  <rect x="{x - 3.6}" y="44.2" width="7.2" height="2.6" rx="1.2" fill="{RED}" stroke="#7a1020" stroke-width=".7"/>\n')
    return (SVG + "  <!-- Kitsumi's kanzashi hair ornament (original KitsumiZen art) -->\n"
            + '  <defs><radialGradient id="gz" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff3b8"/>'
            + '<stop offset=".5" stop-color="#f2c14e"/><stop offset="1" stop-color="#b8821e"/></radialGradient></defs>\n'
            + f'  <path d="M32 27 C30 33 26 37 25 44.4 M32 27 C34 33 38 37 39 44.4" fill="none" stroke="{RED}" stroke-width="1.6" stroke-linecap="round"/>\n'
            + tassel(25) + tassel(39) + petals
            + f'  <circle cx="32" cy="20" r="4.6" fill="url(#gz)" stroke="{GOLD_INK}" stroke-width="1"/>\n'
            + '  <circle cx="32" cy="20" r="2.9" fill="#fffdf8" stroke="#d8c8a8" stroke-width=".6"/>\n'
            + '  <circle cx="31" cy="19" r=".9" fill="#fff"/>\n'
            + "</svg>\n")


def sakura():
    def petal(a):
        ca, sa = math.cos(a), math.sin(a)
        rot = lambda x, y: (32 + x * ca - y * sa, 32 + x * sa + y * ca)
        # petal along +x with a notch at the tip
        p = [rot(*q) for q in [(4, 0), (10, -9), (24, -9.5), (28.5, -3), (25, 0), (28.5, 3), (24, 9.5), (10, 9)]]
        return (f'M{f(p[0][0])} {f(p[0][1])} C{f(p[1][0])} {f(p[1][1])} {f(p[2][0])} {f(p[2][1])} {f(p[3][0])} {f(p[3][1])} '
                f'L{f(p[4][0])} {f(p[4][1])} L{f(p[5][0])} {f(p[5][1])} C{f(p[6][0])} {f(p[6][1])} {f(p[7][0])} {f(p[7][1])} {f(p[0][0])} {f(p[0][1])} Z')
    angles = [i * 2 * math.pi / 5 - math.pi / 2 for i in range(5)]
    stamens = ''.join(f'  <path d="M32 32 L{f(32 + 9 * math.cos(a + .6))} {f(32 + 9 * math.sin(a + .6))}" stroke="#e0567a" stroke-width=".8"/>\n'
                      f'  <circle cx="{f(32 + 9 * math.cos(a + .6))}" cy="{f(32 + 9 * math.sin(a + .6))}" r="1.3" fill="{GOLD}" stroke="{GOLD_INK}" stroke-width=".4"/>\n'
                      for a in angles)
    return (SVG + "  <!-- sakura blossom (original KitsumiZen art) -->\n"
            + '  <defs><radialGradient id="sk" cx=".5" cy=".5" r=".55"><stop offset="0" stop-color="#ff5f86"/>'
            + '<stop offset=".35" stop-color="#ffb3c6"/><stop offset="1" stop-color="#fff0f4"/></radialGradient></defs>\n'
            + f'  <path d="{" ".join(petal(a) for a in angles)}" fill="url(#sk)" stroke="#d94f72" stroke-width="1.1" stroke-linejoin="round"/>\n'
            + stamens
            + f'  <circle cx="32" cy="32" r="3" fill="{GOLD}" stroke="{GOLD_INK}" stroke-width=".6"/>\n'
            + "</svg>\n")


def icon(size_hint="big"):
    # App icon: Kitsumi's face on a soft pink-to-crimson tile, with a small "zen" circle.
    face = head("normal", "smile")
    inner = face.split("\n", 1)[1].rsplit("</svg>", 1)[0]
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">\n'
            '  <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd1dc"/>'
            '<stop offset=".55" stop-color="#ff7d9c"/><stop offset="1" stop-color="#c81e45"/></linearGradient>\n'
            '  <radialGradient id="halo" cx=".5" cy=".42" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".75"/>'
            '<stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>\n'
            '  <rect x="4" y="4" width="120" height="120" rx="28" fill="url(#bg)"/>\n'
            '  <circle cx="64" cy="58" r="46" fill="url(#halo)"/>\n'
            '  <circle cx="64" cy="64" r="49" fill="none" stroke="#fff" stroke-width="3.5" stroke-opacity=".6" '
            'stroke-dasharray="250 58" stroke-linecap="round" transform="rotate(118 64 64)"/>\n'
            f'  <g transform="translate(13 15) scale(1.6)">\n{inner}  </g>\n'
            '</svg>\n')


# ---------- Live Kitsumi (round 3): layered bust the extension animates ----------
# Every layer shares one transform so they line up; content.js swaps eye / mouth /
# extra layers by mood and moves the pupil layer toward the direction of motion.
LIVE_T = "translate(32 33) scale(1.36) translate(-30 -24)"

SHOULDERS = f"""    <path d="M13 47 C14 41.6 21.5 39.4 30 39.4 C38.5 39.4 46 41.6 47 47 Z" fill="url(#kk)"/>
    <path d="M26.4 39.8 L30 44 L33.6 39.8 Z" fill="#fff" stroke="none"/>
    <path d="M24.6 40 L30 46.6 L35.4 40" fill="none" stroke="{RED}" stroke-width="2.4"/>
    <path d="M25.2 40 L30 45.8 L34.8 40" fill="none" stroke="{GOLD}" stroke-width=".6"/>
    <g stroke="none">{flower(19.5, 44.4, .8, "#e8344e")}{flower(40.5, 44.2, .8, "#fff")}</g>
"""

LIVE_EYES = {
    "normal": """  <ellipse cx="35.6" cy="30.6" rx="3.2" ry="4" fill="#5a1e12"/>
  <ellipse cx="35.6" cy="31.5" rx="2.4" ry="2.9" fill="url(#ki)"/>
  <path d="M32 28.1 Q35.6 25.3 39.3 27.6 L40.3 26.7" fill="none" stroke="#5a1e12" stroke-width="1.5" stroke-linecap="round"/>
""",
    "star": """  <ellipse cx="35.6" cy="30.6" rx="3.3" ry="4.1" fill="#5a1e12"/>
  <ellipse cx="35.6" cy="31.5" rx="2.5" ry="3" fill="url(#ki)"/>
  <path d="M35.6 27.6 Q36.1 30.1 38.4 30.7 Q36.1 31.3 35.6 33.8 Q35.1 31.3 32.8 30.7 Q35.1 30.1 35.6 27.6 Z" fill="#fff"/>
  <path d="M32 28.1 Q35.6 25.3 39.3 27.6 L40.3 26.7" fill="none" stroke="#5a1e12" stroke-width="1.5" stroke-linecap="round"/>
""",
    "happy": EYES["happy"],
    "wink": EYES["wink"],
    # live layers sit above the hair, so no forehead gloom here
    "shock": "\n".join(l for l in EYES["shock"].split("\n") if "gloom" not in l and "facec" not in l
                       and "<defs>" not in l and "M33.2 21.6" not in l),
    "heart": EYES["heart"],
    "dizzy": """  <path d="M35.6 30.8 m0 0 a.8 .8 0 1 1 .8 .8 a1.7 1.7 0 1 1 -1.9 -1.6 a2.7 2.7 0 1 1 2.6 2.9" fill="none" stroke="#5a1e12" stroke-width="1.2" stroke-linecap="round"/>
""",
    "sleepy": """  <path d="M32.4 30.2 Q35.6 33 38.8 30.2" fill="none" stroke="#5a1e12" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M33 31.8 L32.4 32.9 M35.6 32.6 V33.8 M38.2 31.8 L38.8 32.9" stroke="#5a1e12" stroke-width=".8" stroke-linecap="round"/>
""",
}
LIVE_PUPIL = """  <ellipse cx="35.7" cy="31.1" rx="1" ry="1.4" fill="#4a160c"/>
  <circle cx="34.4" cy="29.2" r="1.3" fill="#fff"/>
  <circle cx="36.7" cy="33" r=".6" fill="#fff"/>
"""
LIVE_MOUTHS = dict(MOUTHS, wavy=f'  <path d="M28 36.8 q1.1 -1.1 2.2 0 t2.2 0 t2.2 0" fill="none" stroke="{INK}" stroke-width="1" stroke-linecap="round"/>\n',
                   sleep=f'  <ellipse cx="30.6" cy="37" rx="1" ry=".8" fill="#c2394b" stroke="{INK}" stroke-width=".6"/>\n')
LIVE_EXTRAS = {
    "dizzy": """  <ellipse cx="30" cy="5" rx="17" ry="3.4" fill="none" stroke="#fff" stroke-width="1" stroke-dasharray="2 2" opacity=".85"/>
  <path d="M13.5 5 l.9 1.9 2 .3 -1.5 1.4 .4 2 -1.8 -1 -1.8 1 .4 -2 -1.5 -1.4 2 -.3 Z" fill="#ffe14d" stroke="#a8741a" stroke-width=".5"/>
  <path d="M45.5 3 l.9 1.9 2 .3 -1.5 1.4 .4 2 -1.8 -1 -1.8 1 .4 -2 -1.5 -1.4 2 -.3 Z" fill="#ffe14d" stroke="#a8741a" stroke-width=".5"/>
""",
    "sleepy": """  <path d="M45 6 h4 l-4 4 h4 M50.5 1.5 h3 l-3 3 h3" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
  <path d="M45 6 h4 l-4 4 h4 M50.5 1.5 h3 l-3 3 h3" fill="none" stroke="#5a7bd8" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round"/>
""",
    "love": """  <path d="M48 9 C45.6 7.2 45.6 5 47 4.8 C47.6 4.7 48 5.1 48 5.6 C48 5.1 48.4 4.7 49 4.8 C50.4 5 50.4 7.2 48 9 Z" fill="#ff5c8a" stroke="#8a1538" stroke-width=".5"/>
  <path d="M12 11 C9.6 9.2 9.6 7 11 6.8 C11.6 6.7 12 7.1 12 7.6 C12 7.1 12.4 6.7 13 6.8 C14.4 7 14.4 9.2 12 11 Z" fill="#ff5c8a" stroke="#8a1538" stroke-width=".5"/>
""",
    "sweat": """  <path d="M45.4 19.5 C47.6 22.8 48.2 25 46.6 26.4 C45 27.6 43 26.2 43.8 24 C44.2 22.8 44.8 21.2 45.4 19.5 Z" fill="#9fdcff" stroke="#2a7fb8" stroke-width=".8"/>
""",
}


def live_layer(body, comment, defs=False):
    return (SVG + f"  <!-- Live Kitsumi layer: {comment} (original KitsumiZen art) -->\n" + (DEFS if defs else "")
            + f'  <g transform="{LIVE_T}">\n{body}  </g>\n</svg>\n')


def live_base():
    g = f'  <g stroke="{INK}" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round">\n'
    return (g + EARS + back_hair(False) + SHOULDERS + FACE + "  </g>\n" + BLUSH
            + g + front_hair(False) + ORNAMENT + "  </g>\n")


def live_preview():
    return (SVG + "  <!-- Live Kitsumi (original KitsumiZen art) -->\n" + DEFS
            + f'  <g transform="{LIVE_T}">\n{live_base()}{LIVE_EYES["normal"]}{LIVE_PUPIL}{LIVE_MOUTHS["smile"]}  </g>\n</svg>\n')


def write_live():
    os.makedirs(os.path.join(ROOT, "pointers", "live"), exist_ok=True)
    write("pointers/live/base.svg", live_layer(live_base(), "base", defs=True))
    write("pointers/live/pupil.svg", live_layer(LIVE_PUPIL, "pupil"))
    for k, v in LIVE_EYES.items():
        write(f"pointers/live/eye-{k}.svg", live_layer(v, f"eye {k}", defs=True))
    for k, v in LIVE_MOUTHS.items():
        write(f"pointers/live/mouth-{k}.svg", live_layer(v, f"mouth {k}"))
    for k, v in LIVE_EXTRAS.items():
        write(f"pointers/live/extra-{k}.svg", live_layer(v, f"extra {k}"))
    write("pointers/kitsumi-live.svg", live_preview())


def write(rel, text):
    path = os.path.join(ROOT, rel)
    with open(path, "w") as fh:
        fh.write(text)


if __name__ == "__main__":
    write("pointers/kitsumi.svg", full())
    write("pointers/kitsumi-head.svg", head())
    write("pointers/kitsumi-wink.svg", head("wink", "open", "Kitsumi head, winking"))
    write("pointers/kitsumi-tail.svg", tail_pointer())
    write("pointers/kanzashi.svg", kanzashi())
    write("pointers/sakura.svg", sakura())
    write("stickers/kitsumi-wave.svg", full("happy", "open", EXTRAS["wave"], wave=True, comment="Kitsumi sticker: waving hello"))
    write("stickers/kitsumi-love.svg", full("heart", "open", EXTRAS["love"], comment="Kitsumi sticker: heart eyes"))
    write("stickers/kitsumi-lol.svg", full("lol", "laugh", comment="Kitsumi sticker: crying laughing"))
    write("stickers/kitsumi-shock.svg", full("shock", "o", EXTRAS["shock"], comment="Kitsumi sticker: shocked"))
    write("stickers/kitsumi-cool.svg", full("shades", "smirk", EXTRAS["cool"], comment="Kitsumi sticker: deal-with-it shades"))
    write("stickers/kitsumi-wink.svg", full("wink", "open", EXTRAS["wink"], comment="Kitsumi sticker: wink"))
    write("icons/icon.svg", icon())
    write_live()
    print("wrote Kitsumi art")
