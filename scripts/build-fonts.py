"""화면에 쓰는 글자만 추린 글꼴을 만든다 (src/assets/fonts/).

문구에 새 글자가 생겨 src/__tests__/fonts.test.ts가 실패하면 다시 실행한다.

  1. npm pack @ibm/plex-sans-kr (일본어는 @ibm/plex-sans-jp)을 받아 압축을 푼다.
  2. pip install fonttools brotli
  3. python scripts/build-fonts.py <풀어 놓은 폴더>/package [ja]

한국어와 영어 문구는 Line Boil Sans, 일본어 문구(이름이 ja.ts로 끝나는 파일)는 Line Boil Sans JP에 담는다.

원본 라이선스(SIL OFL 1.1)가 "Plex"를 예약 이름으로 두고 있어, 추린 글꼴은 이름을 바꾼다.
저작권·라이선스 정보(name 0·13·14)는 남기고, 전문은 public/fonts/OFL.txt로 함께 배포한다.
"""

import re
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
# 언어 묶음: (글꼴 이름, 원본 파일 이름, 만드는 파일 이름)
FONTS = {
    "ko": ("Line Boil Sans", "IBMPlexSansKR", "line-boil-sans"),
    "ja": ("Line Boil Sans JP", "IBMPlexSansJP", "line-boil-sans-jp"),
}
WEIGHTS = {"Regular": 400, "SemiBold": 600}


def used_chars(lang: str) -> set[str]:
    text = ""
    for f in sorted((ROOT / "src/i18n").glob("*.ts")):
        if f.stem.endswith("ja") != (lang == "ja"):
            continue
        src = f.read_text(encoding="utf-8")
        src = re.sub(r"/\*.*?\*/", "", src, flags=re.S)
        text += re.sub(r"^\s*//.*$", "", src, flags=re.M)
    return {c for c in text if ord(c) >= 32} | {chr(c) for c in range(32, 127)}


def build(src: Path, lang: str, style: str, weight: int, chars: set[str]) -> None:
    family, source, target = FONTS[lang]
    font = TTFont(src / f"fonts/complete/woff2/hinted/{source}-{style}.woff2")
    missing = sorted(c for c in chars if ord(c) not in font.getBestCmap())
    if missing:
        sys.exit(f"글꼴에 없는 글자: {' '.join(missing)}")

    opts = subset.Options()
    opts.hinting = False
    opts.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    opts.layout_features = ["kern", "liga", "calt", "ccmp", "locl", "mark", "mkmk"]
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=[ord(c) for c in chars])
    sub.subset(font)

    ps = f"{family.replace(' ', '')}-{style}"
    names = {1: family, 2: style, 3: ps, 4: f"{family} {style}", 6: ps}
    for rec in font["name"].names:
        if rec.nameID in names:
            rec.string = names[rec.nameID]

    out = ROOT / f"src/assets/fonts/{target}-{weight}.woff2"
    font.flavor = "woff2"
    font.save(out)
    print(out.name, len(chars), "자", round(out.stat().st_size / 1024, 1), "KB")


if __name__ == "__main__":
    if len(sys.argv) not in (2, 3) or sys.argv[2:] not in ([], ["ja"]):
        sys.exit(__doc__)
    lang = "ja" if sys.argv[2:] else "ko"
    chars = used_chars(lang)
    for style, weight in WEIGHTS.items():
        build(Path(sys.argv[1]), lang, style, weight, chars)
