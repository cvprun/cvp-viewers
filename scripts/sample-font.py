"""데모 견본 글꼴 "CVP Pixel" 을 만든다(CC0 1.0, docs/guides/demo-app.md "견본").

    python3 scripts/sample-font.py <출력 폴더>

5x7 칸에 직접 그린 ASCII 글자(소문자의 내림은 두 칸 더)를 칸마다 사각형으로 그려 TrueType(glyf) · OpenType(CFF)
두 가지로 쓰고, 그것을 WOFF · WOFF2 로 싼다. 바깥 자료가 없다. fontTools 와 brotli(WOFF2)가 있어야 한다.
`scripts/samples.mjs fonts` 가 부른다. 시각을 고정해 같은 입력이면 같은 바이트가 나온다.
"""

import sys
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

FAMILY = "CVP Pixel"
PS_NAME = "CVPPixel-Regular"
UNIT = 100  # 한 칸
ADVANCE = 6 * UNIT  # 다섯 칸과 사이 한 칸
ASCENT = 8 * UNIT
DESCENT = 2 * UNIT
# 2026-01-01T00:00:00Z 를 1904-01-01 부터 센 초(head 의 created · modified).
TIMESTAMP = 2082844800 + 1767225600

# 위에서 아래로 줄. 일곱째 줄이 기준선에 앉고, 여덟 · 아홉째 줄은 내림이다.
GLYPHS = {
    "A": ".###. #...# #...# ##### #...# #...# #...#",
    "B": "####. #...# #...# ####. #...# #...# ####.",
    "C": ".###. #...# #.... #.... #.... #...# .###.",
    "D": "####. #...# #...# #...# #...# #...# ####.",
    "E": "##### #.... #.... ####. #.... #.... #####",
    "F": "##### #.... #.... ####. #.... #.... #....",
    "G": ".###. #...# #.... #.### #...# #...# .####",
    "H": "#...# #...# #...# ##### #...# #...# #...#",
    "I": ".###. ..#.. ..#.. ..#.. ..#.. ..#.. .###.",
    "J": "..### ...#. ...#. ...#. ...#. #..#. .##..",
    "K": "#...# #..#. #.#.. ##... #.#.. #..#. #...#",
    "L": "#.... #.... #.... #.... #.... #.... #####",
    "M": "#...# ##.## #.#.# #.#.# #...# #...# #...#",
    "N": "#...# #...# ##..# #.#.# #..## #...# #...#",
    "O": ".###. #...# #...# #...# #...# #...# .###.",
    "P": "####. #...# #...# ####. #.... #.... #....",
    "Q": ".###. #...# #...# #...# #.#.# #..#. .##.#",
    "R": "####. #...# #...# ####. #.#.. #..#. #...#",
    "S": ".#### #.... #.... .###. ....# ....# ####.",
    "T": "##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..",
    "U": "#...# #...# #...# #...# #...# #...# .###.",
    "V": "#...# #...# #...# #...# #...# .#.#. ..#..",
    "W": "#...# #...# #...# #.#.# #.#.# #.#.# .#.#.",
    "X": "#...# #...# .#.#. ..#.. .#.#. #...# #...#",
    "Y": "#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..",
    "Z": "##### ....# ...#. ..#.. .#... #.... #####",
    "a": "..... ..... .###. ....# .#### #...# .####",
    "b": "#.... #.... #.##. ##..# #...# #...# ####.",
    "c": "..... ..... .###. #.... #.... #...# .###.",
    "d": "....# ....# .##.# #..## #...# #...# .####",
    "e": "..... ..... .###. #...# ##### #.... .###.",
    "f": "..##. .#..# .#... ###.. .#... .#... .#...",
    "g": "..... ..... .#### #...# #...# #...# .#### ....# .###.",
    "h": "#.... #.... #.##. ##..# #...# #...# #...#",
    "i": "..#.. ..... .##.. ..#.. ..#.. ..#.. .###.",
    "j": "...#. ..... ..##. ...#. ...#. ...#. ...#. #..#. .##..",
    "k": "#.... #.... #..#. #.#.. ##... #.#.. #..#.",
    "l": ".##.. ..#.. ..#.. ..#.. ..#.. ..#.. .###.",
    "m": "..... ..... ##.#. #.#.# #.#.# #.#.# #.#.#",
    "n": "..... ..... #.##. ##..# #...# #...# #...#",
    "o": "..... ..... .###. #...# #...# #...# .###.",
    "p": "..... ..... ####. #...# #...# #...# ####. #.... #....",
    "q": "..... ..... .#### #...# #...# #...# .#### ....# ....#",
    "r": "..... ..... #.##. ##..# #.... #.... #....",
    "s": "..... ..... .#### #.... .###. ....# ####.",
    "t": ".#... .#... ###.. .#... .#... .#..# ..##.",
    "u": "..... ..... #...# #...# #...# #..## .##.#",
    "v": "..... ..... #...# #...# #...# .#.#. ..#..",
    "w": "..... ..... #...# #...# #.#.# #.#.# .#.#.",
    "x": "..... ..... #...# .#.#. ..#.. .#.#. #...#",
    "y": "..... ..... #...# #...# #...# #...# .#### ....# .###.",
    "z": "..... ..... ##### ...#. ..#.. .#... #####",
    "0": ".###. #...# #..## #.#.# ##..# #...# .###.",
    "1": "..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.",
    "2": ".###. #...# ....# ...#. ..#.. .#... #####",
    "3": "##### ...#. ..#.. ...#. ....# #...# .###.",
    "4": "...#. ..##. .#.#. #..#. ##### ...#. ...#.",
    "5": "##### #.... ####. ....# ....# #...# .###.",
    "6": "..##. .#... #.... ####. #...# #...# .###.",
    "7": "##### ....# ...#. ..#.. .#... .#... .#...",
    "8": ".###. #...# #...# .###. #...# #...# .###.",
    "9": ".###. #...# #...# .#### ....# ...#. .##..",
    "!": "..#.. ..#.. ..#.. ..#.. ..#.. ..... ..#..",
    '"': ".#.#. .#.#. ..... ..... ..... ..... .....",
    "#": ".#.#. .#.#. ##### .#.#. ##### .#.#. .#.#.",
    "$": "..#.. .#### #.#.. .###. ..#.# ####. ..#..",
    "%": "##... ##..# ...#. ..#.. .#... #..## ...##",
    "&": ".##.. #..#. #.#.. .#... #.#.# #..#. .##.#",
    "'": "..#.. ..#.. ..... ..... ..... ..... .....",
    "(": "...#. ..#.. .#... .#... .#... ..#.. ...#.",
    ")": ".#... ..#.. ...#. ...#. ...#. ..#.. .#...",
    "*": "..... ..#.. #.#.# .###. #.#.# ..#.. .....",
    "+": "..... ..#.. ..#.. ##### ..#.. ..#.. .....",
    ",": "..... ..... ..... ..... ..... .##.. ..#.. .#...",
    "-": "..... ..... ..... ##### ..... ..... .....",
    ".": "..... ..... ..... ..... ..... .##.. .##..",
    "/": "..... ....# ...#. ..#.. .#... #.... .....",
    ":": "..... .##.. .##.. ..... .##.. .##.. .....",
    ";": "..... .##.. .##.. ..... .##.. ..#.. .#...",
    "<": "...#. ..#.. .#... #.... .#... ..#.. ...#.",
    "=": "..... ..... ##### ..... ##### ..... .....",
    ">": ".#... ..#.. ...#. ....# ...#. ..#.. .#...",
    "?": ".###. #...# ....# ...#. ..#.. ..... ..#..",
    "@": ".###. #...# ....# .##.# #.#.# #.#.# .###.",
    "[": ".###. .#... .#... .#... .#... .#... .###.",
    "\\": "..... #.... .#... ..#.. ...#. ....# .....",
    "]": ".###. ...#. ...#. ...#. ...#. ...#. .###.",
    "^": "..#.. .#.#. #...# ..... ..... ..... .....",
    "_": "..... ..... ..... ..... ..... ..... #####",
    "`": ".#... ..#.. ..... ..... ..... ..... .....",
    "{": "...#. ..#.. ..#.. .#... ..#.. ..#.. ...#.",
    "|": "..#.. ..#.. ..#.. ..#.. ..#.. ..#.. ..#..",
    "}": ".#... ..#.. ..#.. ...#. ..#.. ..#.. .#...",
    "~": "..... ..... .#... #.#.# ...#. ..... .....",
}

# 모르는 글자 자리(.notdef): 속이 빈 상자.
NOTDEF = "##### #...# #...# #...# #...# #...# #####"


def rects(pattern):
    """줄마다 이어진 칸을 사각형 (x0, y0, x1, y1) 하나로 묶는다."""
    rows = pattern.split()
    assert len(rows) in (0, 7, 8, 9) and all(len(r) == 5 for r in rows), pattern
    out = []
    for row, line in enumerate(rows):
        y0 = (6 - row) * UNIT
        x = 0
        while x < len(line):
            if line[x] == "#":
                start = x
                while x < len(line) and line[x] == "#":
                    x += 1
                out.append((start * UNIT, y0, x * UNIT, y0 + UNIT))
            else:
                x += 1
    return out


def glyph_name(char):
    return "space" if char == " " else f"uni{ord(char):04X}"


def draw(pen, pattern, clockwise):
    for x0, y0, x1, y1 in rects(pattern):
        points = [(x0, y0), (x0, y1), (x1, y1), (x1, y0)]
        if not clockwise:
            points.reverse()
        pen.moveTo(points[0])
        for point in points[1:]:
            pen.lineTo(point)
        pen.closePath()


def build(is_ttf):
    chars = [" "] + list(GLYPHS)
    order = [".notdef"] + [glyph_name(c) for c in chars]
    patterns = {".notdef": NOTDEF, "space": ""}
    patterns.update({glyph_name(c): p for c, p in GLYPHS.items()})

    fb = FontBuilder(1000, isTTF=is_ttf)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap({ord(c): glyph_name(c) for c in chars})
    metrics = {}
    if is_ttf:
        glyphs = {}
        for name in order:
            pen = TTGlyphPen(None)
            draw(pen, patterns[name], clockwise=True)
            glyphs[name] = pen.glyph()
        fb.setupGlyf(glyphs)
        for name in order:
            metrics[name] = (ADVANCE, getattr(glyphs[name], "xMin", 0))
    else:
        charstrings = {}
        for name in order:
            pen = T2CharStringPen(ADVANCE, None)
            draw(pen, patterns[name], clockwise=False)
            charstrings[name] = pen.getCharString()
        fb.setupCFF(PS_NAME, {"FullName": f"{FAMILY} Regular"}, charstrings, {})
        for name in order:
            boxes = rects(patterns[name])
            metrics[name] = (ADVANCE, min((b[0] for b in boxes), default=0))
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=ASCENT, descent=-DESCENT)
    fb.setupNameTable(
        {
            "familyName": FAMILY,
            "styleName": "Regular",
            "uniqueFontIdentifier": f"{PS_NAME};2026",
            "fullName": f"{FAMILY} Regular",
            "psName": PS_NAME,
            "version": "Version 1.000",
            "manufacturer": "cvp-viewers",
            "licenseDescription": "CC0 1.0 Universal (public domain dedication)",
            "licenseInfoURL": "https://creativecommons.org/publicdomain/zero/1.0/",
        }
    )
    fb.setupOS2(
        sTypoAscender=ASCENT,
        sTypoDescender=-DESCENT,
        sTypoLineGap=0,
        usWinAscent=ASCENT,
        usWinDescent=DESCENT,
        sxHeight=5 * UNIT,
        sCapHeight=7 * UNIT,
        achVendID="CVPR",
    )
    fb.setupPost()
    fb.updateHead(created=TIMESTAMP, modified=TIMESTAMP)
    fb.font.recalcTimestamp = False
    return fb.font


def save(font, path, flavor=None):
    font.flavor = flavor
    font.save(path)
    print(path)


def main():
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    ttf = build(is_ttf=True)
    save(ttf, out / "cvp-pixel.ttf")
    save(build(is_ttf=False), out / "cvp-pixel.otf")
    # WOFF · WOFF2 는 TrueType 판을 싼다. 다시 읽어 싸야 앞서 쓴 판이 그대로 남는다.
    save(TTFont(out / "cvp-pixel.ttf", recalcTimestamp=False), out / "cvp-pixel.woff", "woff")
    save(TTFont(out / "cvp-pixel.ttf", recalcTimestamp=False), out / "cvp-pixel.woff2", "woff2")


if __name__ == "__main__":
    main()
