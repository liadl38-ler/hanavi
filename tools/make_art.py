"""Procedural pixel art for "הנביא" (v2).

Everything is drawn here from code, so the art has no third-party licence.
Output (app/assets):
  tiles.png  5 themes x N tiles (16x16): ground variants, animated water, shaded objects
  chars.png  69 looks x 12 frames (16x24): 4 directions x (stand, step, step)
  props.png  tall props (16x32): palm, olive, cypress per theme row + 3 flame frames
  art.json   metadata the game reads
"""
import json
import random
import sys
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from looks_data import LOOKS  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "app" / "assets"
OUT.mkdir(parents=True, exist_ok=True)
S = 16
CW, CH = 16, 24


def hx(c, a=255):
    c = c.lstrip("#")
    return (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16), a)


def shade(c, f):
    r, g, b, a = c
    return (max(0, min(255, int(r * f))), max(0, min(255, int(g * f))), max(0, min(255, int(b * f))), a)


def mix(c1, c2, t):
    return tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3)) + (255,)


class Canvas:
    def __init__(self, w, h, mirror=False):
        self.img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        self.p = self.img.load()
        self.w, self.h, self.mirror = w, h, mirror

    def px(self, x, y, c):
        if self.mirror:
            x = self.w - 1 - x
        if 0 <= x < self.w and 0 <= y < self.h and c is not None:
            if len(c) == 4 and c[3] < 255 and self.p[x, y][3] > 0:
                base = self.p[x, y]
                a = c[3] / 255
                self.p[x, y] = tuple(int(base[i] * (1 - a) + c[i] * a) for i in range(3)) + (255,)
            else:
                self.p[x, y] = c

    def rect(self, x0, y0, x1, y1, c):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.px(x, y, c)

    def get(self, x, y):
        if self.mirror:
            x = self.w - 1 - x
        return self.p[x, y] if 0 <= x < self.w and 0 <= y < self.h else (0, 0, 0, 0)


# ───────────────────────────── tiles ─────────────────────────────
THEMES = {
    #           ground      ground-alt   path       wall        trunk     leaf      water      roof
    "desert":  ["#dcb97e", "#d1aa6c", "#c49a5e", "#a8875e", "#7a5a32", "#7a9440", "#4f8fb8", "#c19c6b"],
    "hills":   ["#8bab58", "#7f9f4f", "#c2a66f", "#a39782", "#5d4a32", "#55733a", "#4f8fb8", "#b4936b"],
    "city":    ["#d3c19c", "#c7b48e", "#b9a27a", "#ddd1b4", "#5d4a32", "#6d8648", "#4f8fb8", "#ae8f63"],
    "samaria": ["#98b264", "#8ba659", "#bea26c", "#ad9e84", "#5a4630", "#4c6a34", "#4f8fb8", "#9f7854"],
    "babylon": ["#cdb47b", "#c1a76c", "#ab936b", "#8e72a0", "#6a4a2a", "#5f8a3a", "#3c82ad", "#a080ad"],
}
TILE_ORDER = [".", ",", ":", "#", "T", "R", "~", "H", "A", "W", "t", "C", "G", "F", "B", "P", "V", "M", "=", "D",
              ".1", ".2", ".3", "~2", ",2"]
SOLID = set("#TR~HAWtCGFBPVMD")


def ground(c, pal, rnd, kind="."):
    g, g2, path = hx(pal[0]), hx(pal[1]), hx(pal[2])
    base = path if kind == ":" else g
    for y in range(S):
        for x in range(S):
            r = rnd.random()
            col = base
            if r < 0.10:
                col = shade(base, 0.93)
            elif r < 0.16:
                col = shade(base, 1.05)
            elif r < 0.19 and kind != ":":
                col = g2
            c.px(x, y, col)
    if kind == ":":  # worn path with pebbles
        for _ in range(4):
            x, y = rnd.randrange(1, 15), rnd.randrange(1, 15)
            c.px(x, y, shade(path, 0.8))
            c.px(x + 1, y, shade(path, 1.1))


def shadow(c, cx, cy, rx, ry, a=70):
    for y in range(cy - ry, cy + ry + 1):
        for x in range(cx - rx, cx + rx + 1):
            if ((x - cx) / rx) ** 2 + ((y - cy) / max(ry, 1)) ** 2 <= 1:
                c.px(x, y, (20, 14, 8, a))


def draw_tile(kind, theme, seed):
    pal = THEMES[theme]
    rnd = random.Random(seed)
    g, g2, path, wall, trunk, leaf, water, roof = [hx(x) for x in pal]
    c = Canvas(S, S)
    ground(c, pal, rnd, ":" if kind == ":" else ".")
    green = theme in ("hills", "samaria")

    if kind in (".1", ".2", ".3"):
        for _ in range(3 if kind != ".3" else 6):
            x, y = rnd.randrange(1, 14), rnd.randrange(2, 15)
            if green:  # grass tuft
                c.px(x, y, shade(g, 0.7)); c.px(x + 1, y - 1, shade(g, 0.75)); c.px(x + 2, y, shade(g, 0.7))
            else:  # pebble
                c.px(x, y, shade(g, 0.78)); c.px(x + 1, y, shade(g, 0.85)); c.px(x, y - 1, shade(g, 1.12))
    elif kind in (",", ",2"):
        cols = [hx("#f2e6b0"), hx("#d9645a"), hx("#f4f2e4"), hx("#b48ad8"), hx("#e8b84a")]
        for _ in range(5):
            x, y = rnd.randrange(1, 15), rnd.randrange(2, 15)
            if green or theme == "city":
                c.px(x, y + 1, shade(leaf, 0.9)); c.px(x, y, rnd.choice(cols))
            else:
                c.px(x, y, shade(g, 0.75)); c.px(x + 1, y, shade(g, 1.15))
    elif kind == "=":
        c.rect(0, 0, 15, 15, shade(wall, 1.06))
        for i in (0, 8):
            c.rect(0, i, 15, i, shade(wall, 0.86))
            c.rect(i + (4 if i else 0), 0, i + (4 if i else 0), 15, shade(wall, 0.9))
        for _ in range(6):
            c.px(rnd.randrange(0, 16), rnd.randrange(0, 16), shade(wall, 0.95))
    elif kind == "#":
        c.rect(0, 0, 15, 15, wall)
        for row, y in enumerate(range(0, 16, 4)):
            c.rect(0, y, 15, y, shade(wall, 0.72))
            off = 0 if row % 2 else 4
            for x in range(off, 16, 8):
                c.rect(x, y, x, min(15, y + 3), shade(wall, 0.72))
            for x in range(16):
                if rnd.random() < 0.15:
                    c.px(x, y + 2 if y + 2 < 16 else y, shade(wall, 1.08))
        c.rect(0, 0, 15, 0, shade(wall, 1.2))
        c.rect(0, 15, 15, 15, shade(wall, 0.6))
    elif kind == "M":
        c.rect(0, 0, 15, 15, shade(wall, 0.82))
        for _ in range(9):
            x, y = rnd.randrange(0, 14), rnd.randrange(0, 14)
            c.rect(x, y, x + 2, y, shade(wall, 1.0))
            c.rect(x, y + 1, x + 2, y + 1, shade(wall, 0.62))
        c.rect(0, 0, 15, 1, shade(wall, 1.05))
    elif kind == "T":  # trunk base; the canopy is a tall prop sprite
        shadow(c, 8, 13, 6, 2)
        c.rect(7, 9, 8, 14, trunk)
        c.px(6, 14, shade(trunk, 0.8)); c.px(9, 14, shade(trunk, 0.8))
    elif kind == "R":
        shadow(c, 8, 13, 7, 2)
        for y in range(5, 15):
            w = [3, 5, 6, 6, 7, 7, 7, 6, 6, 5][y - 5]
            for x in range(8 - w, 8 + w):
                t = (x - (8 - w)) / (2 * w)
                c.px(x, y, mix(hx("#b3ad9b"), hx("#6d685c"), t * 0.8 + (y - 5) / 25))
        c.rect(5, 6, 7, 6, hx("#cfc9b6"))
        c.rect(3, 13, 12, 13, hx("#5a564c"))
    elif kind in ("~", "~2"):
        c.rect(0, 0, 15, 15, water)
        for y in range(S):
            for x in range(S):
                if rnd.random() < 0.12:
                    c.px(x, y, shade(water, 0.9))
        off = 3 if kind == "~2" else 0
        for y, x0 in ((2, 2), (7, 8), (12, 3)):
            xx = (x0 + off) % 12
            c.rect(xx, y, xx + 3, y, shade(water, 1.35))
            c.px(xx + 4, y + 1, shade(water, 1.2))
    elif kind == "H":
        c.rect(0, 0, 15, 15, roof)
        for _ in range(10):
            c.px(rnd.randrange(1, 15), rnd.randrange(2, 13), shade(roof, rnd.choice([0.92, 1.06])))
        c.rect(0, 0, 15, 1, shade(roof, 1.18))
        c.rect(0, 13, 15, 15, shade(roof, 0.72))
        c.rect(0, 13, 15, 13, shade(roof, 0.6))
        if rnd.random() < 0.5:  # a clay jar on the roof
            c.rect(10, 6, 12, 9, hx("#b0603a")); c.px(11, 5, hx("#b0603a")); c.px(10, 7, hx("#d07a4a"))
    elif kind == "D":
        c.rect(0, 0, 15, 15, roof)
        c.rect(0, 0, 15, 1, shade(roof, 1.18))
        c.rect(3, 3, 12, 15, shade(roof, 0.62))
        c.rect(4, 4, 11, 15, hx("#5a3c22"))
        c.rect(5, 5, 10, 15, hx("#6e4a2a"))
        c.rect(7, 5, 7, 15, hx("#5a3c22"))
        c.px(9, 10, hx("#d9b45a"))
    elif kind == "A":
        shadow(c, 8, 14, 7, 2)
        c.rect(2, 7, 13, 14, hx("#9b927f"))
        for y in (9, 12):
            c.rect(2, y, 13, y, hx("#857c6a"))
        c.rect(2, 7, 13, 7, hx("#c2b8a2"))
        c.rect(1, 5, 2, 7, hx("#c2b8a2")); c.rect(13, 5, 14, 7, hx("#c2b8a2"))
        c.rect(4, 5, 11, 6, hx("#3a2a1a"))  # wood; flame is a prop
    elif kind == "W":
        shadow(c, 8, 14, 7, 2)
        for y in range(3, 15):
            for x in range(1, 15):
                d = (x - 7.5) ** 2 / 49 + (y - 9) ** 2 / 30
                if d <= 1:
                    c.px(x, y, mix(hx("#b0a898"), hx("#6d685c"), (y - 3) / 12))
        for y in range(5, 13):
            for x in range(3, 13):
                if (x - 7.5) ** 2 / 20 + (y - 8.5) ** 2 / 10 <= 1:
                    c.px(x, y, mix(hx("#1c3550"), hx("#3d6f96"), (y - 5) / 8))
        c.rect(5, 7, 7, 7, hx("#a8e0ff"))
        c.px(10, 10, hx("#7ab8e0"))
    elif kind == "t":
        shadow(c, 8, 14, 8, 2)
        for y in range(1, 15):
            half = (y - 0.5) / 1.75
            for x in range(int(8 - half), int(8 + half)):
                stripe = (y // 3) % 2
                col = hx("#8a5a3a") if stripe else hx("#e0d2ae")
                c.px(x, y, shade(col, 0.85 if x >= 8 else 1.0))
        c.rect(7, 8, 8, 14, hx("#2a1d14"))
        c.px(8, 0, hx("#5a3c22"))
    elif kind == "C":
        shadow(c, 8, 15, 6, 1)
        c.rect(4, 11, 11, 15, hx("#9b927f"))
        c.rect(4, 11, 11, 11, hx("#c2b8a2"))
        if theme == "desert":  # the golden calf
            gold, dk, hi = hx("#e8c040"), hx("#a88420"), hx("#fff0a0")
            c.rect(4, 6, 11, 9, gold)
            c.rect(4, 6, 11, 6, hi)
            c.rect(10, 3, 12, 7, gold)
            c.px(10, 2, dk); c.px(12, 2, dk); c.px(11, 5, dk)
            for x in (4, 6, 9, 11):
                c.rect(x, 9, x, 10, dk)
        else:  # standing stone / asherah pillar
            c.rect(6, 1, 9, 10, hx("#7a6a5a"))
            c.rect(6, 1, 7, 10, hx("#958572"))
            c.rect(6, 1, 9, 1, hx("#a89884"))
            c.rect(7, 4, 8, 5, hx("#3a2a1a"))
    elif kind == "G":
        c.rect(0, 0, 15, 15, hx("#5a3c22"))
        for x in (1, 5, 9, 13):
            c.rect(x, 0, x + 1, 15, hx("#7a5432"))
            c.rect(x, 0, x, 15, hx("#8c6440"))
        c.rect(0, 3, 15, 4, hx("#3a2614")); c.rect(0, 11, 15, 12, hx("#3a2614"))
        for x in (2, 6, 10, 14):
            c.px(x, 3, hx("#c9a24a")); c.px(x, 11, hx("#c9a24a"))
    elif kind == "F":
        c.rect(0, 6, 15, 7, hx("#7a5432")); c.rect(0, 11, 15, 12, hx("#7a5432"))
        c.rect(0, 6, 15, 6, hx("#946a40"))
        for x in (1, 7, 13):
            c.rect(x, 4, x + 1, 15, hx("#5a3c22")); c.px(x, 4, hx("#7a5432"))
    elif kind == "B":
        shadow(c, 8, 14, 7, 2)
        for y in range(4, 15):
            w = [3, 5, 6, 7, 7, 7, 7, 7, 6, 5, 3][y - 4]
            for x in range(8 - w, 8 + w):
                c.px(x, y, shade(leaf, 0.75 + 0.35 * (1 - (y - 4) / 11) - (0.1 if x > 8 else 0)))
        for _ in range(10):
            c.px(rnd.randrange(3, 13), rnd.randrange(5, 13), shade(leaf, 1.3))
        if theme != "desert" and rnd.random() < 0.6:
            for _ in range(3):
                c.px(rnd.randrange(4, 12), rnd.randrange(6, 12), hx("#d9645a"))
    elif kind == "P":
        shadow(c, 8, 15, 5, 1)
        c.rect(5, 2, 10, 15, hx("#ddd3b9"))
        c.rect(5, 2, 6, 15, hx("#efe6cf"))
        c.rect(9, 2, 10, 15, hx("#b5ab92"))
        for x in (7, 8):
            c.rect(x, 3, x, 14, hx("#cbc1a6"))
        c.rect(4, 1, 11, 2, hx("#f5ecd5")); c.rect(4, 14, 11, 15, hx("#b5ab92"))
    elif kind == "V":
        c.rect(1, 12, 14, 12, hx("#6e4a2a"))
        for x in range(1, 15, 3):
            c.rect(x, 4, x + 2, 11, shade(leaf, 1.05))
            c.px(x, 5, shade(leaf, 1.3))
            c.rect(x + 1, 8, x + 1, 9, hx("#5a1f4a")); c.px(x, 9, hx("#7a3a6a")); c.px(x + 2, 9, hx("#8a4a7a"))
    return c.img


def build_tiles():
    sheet = Image.new("RGBA", (S * len(TILE_ORDER), S * len(THEMES)))
    for r, theme in enumerate(THEMES):
        for col, kind in enumerate(TILE_ORDER):
            sheet.paste(draw_tile(kind, theme, 1000 + r * 97 + col * 7), (col * S, r * S))
    sheet.save(OUT / "tiles.png")


# ───────────────────────────── tall props ─────────────────────────────
def draw_tree(kind, theme, seed):
    rnd = random.Random(seed)
    pal = THEMES[theme]
    trunk, leaf = hx(pal[4]), hx(pal[5])
    c = Canvas(16, 32)
    if kind == "palm":
        for y in range(12, 31):
            x = 7 + (1 if y < 18 else 0)
            c.rect(x, y, x + 1, y, trunk)
            if y % 2:
                c.px(x, y, shade(trunk, 0.75))
        fronds = [(-7, 3), (-5, 0), (-2, -2), (1, -2), (4, 0), (7, 3), (-6, 5), (6, 6)]
        for dx, dy in fronds:
            steps = 8
            for i in range(steps):
                t = i / steps
                x = int(8 + dx * t)
                y = int(12 + dy * t + 3 * t * t)
                c.px(x, y, shade(leaf, 1.15 - 0.3 * t))
                c.px(x, y + 1, shade(leaf, 0.85 - 0.2 * t))
        c.rect(6, 10, 9, 12, shade(leaf, 0.8))
        c.px(6, 13, hx("#8a5a2a")); c.px(9, 13, hx("#8a5a2a"))
    elif kind == "cypress":
        c.rect(7, 26, 8, 30, trunk)
        for y in range(3, 27):
            w = int(1 + min(y - 3, 26 - y) * 0.35)
            w = min(w, 4)
            for x in range(8 - w, 8 + w):
                c.px(x, y, shade(leaf, 0.7 + 0.35 * (x < 8) + rnd.random() * 0.1))
    else:  # olive
        c.rect(7, 18, 8, 30, trunk)
        c.px(6, 22, trunk); c.px(9, 25, trunk)
        for y in range(4, 21):
            w = [3, 5, 6, 7, 7, 8, 8, 8, 8, 7, 7, 7, 6, 6, 5, 4, 2][y - 4]
            for x in range(8 - w, 8 + w):
                light = 1.15 if (x < 8 and y < 12) else 0.85 if (x > 9 or y > 16) else 1.0
                col = shade(mix(leaf, hx("#9aa88a"), 0.35), light)
                if rnd.random() < 0.18:
                    col = shade(col, 1.25)
                c.px(x, y, col)
    return c.img


def draw_flame(frame):
    c = Canvas(16, 16)
    hs = [(9, 8, 6), (10, 7, 6), (8, 9, 5)][frame]
    for y in range(16):
        for x in range(16):
            dx = x - 7.5 + (frame - 1) * 0.6 * (1 - y / 16)
            top = 16 - hs[0]
            if y < top:
                continue
            w = 4 * ((y - top) / hs[0]) ** 0.6
            if abs(dx) <= w:
                t = abs(dx) / max(w, 0.1)
                col = hx("#fff3b0") if t < 0.35 and y > top + 3 else hx("#f4b03a") if t < 0.7 else hx("#e0602a")
                c.px(x, y, col)
    return c.img


def build_props():
    names = []
    sheet = Image.new("RGBA", (16 * 3, 32 * (len(THEMES) + 1)))
    for r, theme in enumerate(THEMES):
        for col, kind in enumerate(["palm", "olive", "cypress"]):
            sheet.paste(draw_tree(kind, theme, 500 + r * 13 + col), (col * 16, r * 32))
    for f in range(3):
        sheet.paste(draw_flame(f), (f * 16, len(THEMES) * 32 + 16))
    sheet.save(OUT / "props.png")
    return names


# ───────────────────────────── characters 16x24 ─────────────────────────────
OUTLINE = hx("#22170e")


def draw_char(look, facing, frame):
    """facing 0 down, 1 left, 2 right (mirrored left), 3 up; frame 0 stand, 1 & 2 steps."""
    c = Canvas(CW, CH, mirror=(facing == 2))
    side = facing in (1, 2)
    robe, sash, skin = hx(look["robe"]), hx(look["sash"]), hx(look["skin"])
    hair = hx(look["hair"] or "#d8d4cc")
    hc = hx(look["hc"]) if look["hc"] else hair
    lit, dark, deep = shade(robe, 1.14), shade(robe, 0.78), shade(robe, 0.62)
    skin_d = shade(skin, 0.82)
    bob = 0 if frame == 0 else -1  # steps lift the body
    head = look["head"]
    cloak = head in ("hood", "veil") or look["staff"]
    mantle = shade(hc if head in ("hood", "veil") else sash, 0.9) if cloak else None

    # shadow
    for x in range(3, 13):
        c.px(x, 23, (0, 0, 0, 80))
    for x in range(4, 12):
        c.px(x, 22, (0, 0, 0, 40))

    # feet
    sandal = hx("#4a3018")
    if side:
        a, b = {0: (6, 9), 1: (4, 10), 2: (7, 8)}[frame]
        c.rect(a - 1, 21, a, 21, sandal); c.rect(b, 21, b + 1, 21, shade(sandal, 0.8))
    else:
        l = 21 - (1 if frame == 1 else 0)
        r = 21 - (1 if frame == 2 else 0)
        c.rect(5, l, 6, l, sandal); c.rect(9, r, 10, r, sandal)

    # robe body
    top = 11 + bob
    for y in range(top, 21):
        t = (y - top) / (20 - top)
        if side:
            x0, x1 = int(round(5 - t * 0.8)), int(round(10 + t * 1.2))
        else:
            x0, x1 = int(round(4 - t * 1.2)), int(round(11 + t * 1.2))
        for x in range(x0, x1 + 1):
            col = robe
            if x <= x0 + 1:
                col = lit
            if x >= x1 - 1:
                col = dark
            c.px(x, y, col)
        if not side and y > top + 3:  # folds
            c.px(7, y, dark if y % 3 else robe)
            c.px(9, y + 1, dark) if y < 19 else None
        if y == 20:
            c.rect(x0, y, x1, y, deep)
    # sash
    sy = 15 + bob
    if side:
        c.rect(5, sy, 10, sy, sash); c.px(9, sy + 1, sash)
    else:
        c.rect(4, sy, 11, sy, sash); c.px(6, sy + 1, sash); c.px(6, sy + 2, shade(sash, 0.8))
    # mantle over the shoulders
    if mantle and facing != 3:
        if side:
            c.rect(7, top, 11, top + 5, mantle); c.rect(10, top + 6, 11, top + 8, shade(mantle, 0.85))
        else:
            c.rect(3, top, 12, top + 1, mantle)
            c.rect(3, top + 2, 4, top + 6, mantle); c.rect(11, top + 2, 12, top + 6, shade(mantle, 0.85))
    elif mantle:
        c.rect(3, top, 12, top + 7, mantle)
        c.rect(3, top + 8, 12, top + 8, shade(mantle, 0.8))
    # arms
    swing = {0: 0, 1: 1, 2: -1}[frame]
    if side:
        c.rect(7, top + 1 + max(0, swing), 8, top + 5 + max(0, swing), dark)
        c.px(7 - (1 if swing < 0 else 0), top + 6 + max(0, swing), skin)
    elif facing == 0:
        c.rect(2, top + 1, 3, top + 5, lit); c.rect(12, top + 1, 13, top + 5, dark)
        c.px(2, top + 6, skin); c.px(13, top + 6, skin_d)
    else:
        c.rect(2, top + 1, 3, top + 5, robe); c.rect(12, top + 1, 13, top + 5, dark)

    # head (8 rows)
    hy = 3 + bob
    if side:
        c.rect(5, hy + 1, 10, hy + 6, skin)
        c.rect(6, hy, 9, hy, skin)
        c.px(4, hy + 4, skin)  # nose
        c.px(10, hy + 3, skin_d); c.px(10, hy + 4, skin_d)
        c.px(6, hy + 3, hx("#1a120c"))  # eye
        c.px(6, hy + 2, shade(hair, 0.9))
        c.rect(8, hy + 7, 9, hy + 7, skin_d)  # neck
    else:
        c.rect(5, hy + 1, 10, hy + 6, skin)
        c.rect(6, hy, 9, hy, skin)
        c.rect(4, hy + 2, 4, hy + 4, skin_d); c.rect(11, hy + 2, 11, hy + 4, skin_d)  # ears
        c.rect(10, hy + 1, 10, hy + 6, skin_d)
        c.rect(7, hy + 7, 8, hy + 7, skin_d)
        if facing == 0:
            c.px(6, hy + 3, hx("#1a120c")); c.px(9, hy + 3, hx("#1a120c"))
            c.px(6, hy + 2, shade(hair, 0.85)); c.px(9, hy + 2, shade(hair, 0.85))
            c.px(7, hy + 5, skin_d)
        else:
            c.rect(5, hy, 10, hy + 6, hair)
            c.rect(6, hy + 2, 9, hy + 5, shade(hair, 0.85))
    # beard
    if look["beard"] and facing != 3:
        bd, bl = shade(hair, 0.85), shade(hair, 1.1)
        if side:
            c.rect(4, hy + 5, 7, hy + 8, hair); c.px(4, hy + 9, bd); c.px(5, hy + 9, hair)
            c.px(5, hy + 5, bl)
        else:
            c.rect(5, hy + 5, 10, hy + 8, hair)
            c.rect(6, hy + 9, 9, hy + 9, hair); c.rect(7, hy + 10, 8, hy + 10, bd)
            c.rect(6, hy + 4, 9, hy + 4, hair)
            c.rect(7, hy + 5, 8, hy + 5, shade(skin, 0.6))  # mouth
            c.px(6, hy + 6, bl); c.px(9, hy + 7, bd)
    # hair / headgear
    if head == "none":
        c.rect(5, hy - 1, 10, hy + 1, hair); c.rect(6, hy - 2, 9, hy - 2, hair)
        c.px(5, hy - 1, shade(hair, 1.15))
        if side:
            c.rect(8, hy, 10, hy + 5, hair)
        elif facing == 0:
            c.rect(4, hy, 4, hy + 2, hair); c.rect(11, hy, 11, hy + 2, hair)
    elif head == "cap":
        c.rect(5, hy - 2, 10, hy + 1, hc); c.rect(6, hy - 3, 9, hy - 3, hc)
        c.rect(5, hy + 1, 10, hy + 1, shade(hc, 0.75)); c.px(6, hy - 2, shade(hc, 1.2))
        if side:
            c.rect(9, hy + 2, 10, hy + 4, hair)
    elif head == "turban":
        c.rect(4, hy - 2, 11, hy + 1, hc); c.rect(5, hy - 3, 10, hy - 3, hc)
        for x in range(4, 12):
            c.px(x, hy - 1 + (x % 2), shade(hc, 0.82))
        c.px(5, hy - 2, shade(hc, 1.15))
        if side:
            c.rect(9, hy + 2, 10, hy + 4, hair)
    elif head == "crown":
        c.rect(5, hy - 1, 10, hy + 1, hair)
        c.rect(5, hy - 2, 10, hy - 2, hc)
        for x in (5, 7, 8, 10):
            c.px(x, hy - 3, hc)
        c.px(7, hy - 2, hx("#c03040")); c.px(9, hy - 2, shade(hc, 1.2))
        if side:
            c.rect(8, hy, 10, hy + 5, hair)
    elif head in ("veil", "hood"):
        cl = hc
        c.rect(4, hy - 2, 11, hy + 1, cl); c.rect(5, hy - 3, 10, hy - 3, cl)
        c.px(5, hy - 2, shade(cl, 1.15))
        if facing == 3:
            c.rect(4, hy - 2, 11, hy + 9, cl); c.rect(9, hy, 11, hy + 9, shade(cl, 0.85))
        elif side:
            c.rect(8, hy - 2, 11, hy + 9, cl); c.rect(10, hy, 11, hy + 9, shade(cl, 0.82))
        else:
            c.rect(3, hy + 1, 4, hy + 9, cl); c.rect(11, hy + 1, 12, hy + 9, shade(cl, 0.82))
    # staff
    if look["staff"] and facing != 3:
        wood, wl = hx("#7a5432"), hx("#a07448")
        sx = 14 if not side else 3
        for y in range(hy - 2, 22):
            c.px(sx, y, wood)
        c.px(sx, hy - 3, wl); c.px(sx, hy - 2, wl)
        hand = (sx - 1, top + 4) if not side else (sx + 1, top + 4)
        c.px(*hand, skin)

    # outline (selective dark brown)
    img = c.img
    src = img.copy().load()
    p = img.load()
    for y in range(CH):
        for x in range(CW):
            if src[x, y][3] == 0:
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < CW and 0 <= ny < CH and src[nx, ny][3] > 120:
                        p[x, y] = OUTLINE
                        break
    return img


def build_chars():
    names = list(LOOKS)
    sheet = Image.new("RGBA", (CW * 12, CH * len(names)))
    for r, n in enumerate(names):
        for facing in range(4):
            for frame in range(3):
                sheet.paste(draw_char(LOOKS[n], facing, frame), ((facing * 3 + frame) * CW, r * CH))
    sheet.save(OUT / "chars.png")
    return names


if __name__ == "__main__":
    build_tiles()
    build_props()
    looks = build_chars()
    meta = {"themes": list(THEMES), "order": TILE_ORDER, "solid": "".join(sorted(SOLID)), "looks": looks,
            "charW": CW, "charH": CH, "trees": {"desert": "palm", "babylon": "palm", "hills": "olive", "samaria": "olive", "city": "cypress"}}
    (OUT / "art.json").write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
    print("tiles:", len(THEMES), "x", len(TILE_ORDER), "| looks:", len(looks), "| chars", CW, "x", CH)
