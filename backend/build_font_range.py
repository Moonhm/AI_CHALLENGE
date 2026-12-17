"""도현체에서 '모양이 있는 글자'만 도현체로 쓰도록 frontend/css/font.css 의 @font-face 를 만든다.

    python3 backend/build_font_range.py      (fonttools 필요: pip install fonttools)

왜 필요한가: 배민 도현체 파일은 한글 11,172자를 모두 '있다'고 알리지만, 실제로 모양이 그려진 글자는
2,400자 정도뿐이다 (나머지 8,700여 자와 •, ⁺, 한자 등은 빈 글자). 브라우저는 글꼴이 '있다'고 한 글자는
다른 글꼴로 넘기지 않으므로 그런 글자가 빈칸으로 보인다 (예: 채용공고의 '횎', '•', 학과 소개의 한자).
그래서 @font-face 에 unicode-range 로 모양이 있는 글자만 적어 두면, 나머지는 style.css 의 --font 에 있는
다음 글꼴(Apple SD Gothic Neo, 맑은 고딕 …)로 자연스럽게 넘어간다.

글꼴 파일 자체는 고치지 않는다 (CDN 원본 그대로). 글꼴 주소를 바꾸면 FONT_URL 을 고치고 다시 실행한다.
"""
import io
import os
import unicodedata
from urllib.request import Request, urlopen

from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "frontend", "css", "font.css")
FONT_URL = "https://cdn.jsdelivr.net/gh/projectnoonnu/noonfonts_one@1.0/BMDOHYEON.woff"
# 모양은 있지만 자리가 이상해 다른 글꼴로 넘기는 글자
SKIP = {
    0x223C,  # ∼ (물결표 연산자): 위첨자처럼 위로 붙어 보인다. 보통 물결표 ~ 는 괜찮다
}


def drawn_codepoints(font):
    """모양이 그려진 글자(와 공백류)의 코드 번호 목록"""
    cmap = font.getBestCmap()
    glyphs = font.getGlyphSet()
    keep = []
    for cp, name in cmap.items():
        if cp < 0x20 or cp in SKIP:
            continue
        pen = BoundsPen(glyphs)
        glyphs[name].draw(pen)
        if pen.bounds is not None or unicodedata.category(chr(cp)) == "Zs":
            keep.append(cp)
    return sorted(keep)


def to_ranges(cps):
    """[0x41, 0x42, 0x43, 0x45] → 'U+41-43,U+45'"""
    out = []
    start = prev = cps[0]
    for cp in cps[1:] + [None]:
        if cp is not None and cp == prev + 1:
            prev = cp
            continue
        out.append(f"U+{start:X}" if start == prev else f"U+{start:X}-{prev:X}")
        if cp is not None:
            start = prev = cp
    return ",".join(out)


def main():
    req = Request(FONT_URL, headers={"User-Agent": "build_font_range"})
    font = TTFont(io.BytesIO(urlopen(req, timeout=60).read()))
    cps = drawn_codepoints(font)
    hangul = sum(1 for cp in cps if 0xAC00 <= cp <= 0xD7A3)
    css = (
        "/* 자동 생성 파일: python3 backend/build_font_range.py — 직접 고치지 말 것.\n"
        "   배민 도현체 원본(BM DoHyeon). 구글 폰트의 \"Do Hyeon\"은 같은 모양이지만 글자가 0.8배로 작아서 디자인 시안과 크기가 맞지 않는다.\n"
        f"   unicode-range 에는 도현체에 모양이 그려진 글자만 적었다 (한글 {hangul:,}자 포함 {len(cps):,}자).\n"
        "   나머지 글자(드문 한글, •, 한자 등)는 빈칸 대신 style.css 의 --font 다음 글꼴로 보인다. */\n"
        '@font-face{font-family:"BM DoHyeon";'
        f'src:url("{FONT_URL}") format("woff");'
        "font-weight:normal;font-style:normal;font-display:swap;"
        f"unicode-range:{to_ranges(cps)}}}\n"
    )
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(css)
    print(f"{os.path.relpath(OUT, ROOT)}: 도현체로 쓰는 글자 {len(cps):,}자 (한글 {hangul:,}자)")


if __name__ == "__main__":
    main()
