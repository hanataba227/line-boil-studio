"""화면에 쓰는 글자만 추린 글꼴을 만든다 (src/assets/fonts/).

문구에 새 글자가 생겨 src/__tests__/fonts.test.ts가 실패하면 다시 실행한다.

  1. npm pack @ibm/plex-sans-kr 을 받아 압축을 푼다.
  2. pip install fonttools brotli
  3. python scripts/build-fonts.py <풀어 놓은 폴더>/package

원본 라이선스(SIL OFL 1.1)가 "Plex"를 예약 이름으로 두고 있어, 추린 글꼴은 이름을 바꾼다.
저작권·라이선스 정보(name 0·13·14)는 남기고, 전문은 public/fonts/OFL.txt로 함께 배포한다.
"""

import re
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
FAMILY = "Line Boil Sans"
WEIGHTS = {"Regular": 400, "SemiBold": 600}


def used_chars() -> set[str]:
    text = ""
    for f in sorted((ROOT / "src/i18n").glob("*.ts")):
        src = f.read_text(encoding="utf-8")
        src = re.sub(r"/\*.*?\*/", "", src, flags=re.S)
        text += re.sub(r"^\s*//.*$", "", src, flags=re.M)
    return {c for c in text if ord(c) >= 32} | {chr(c) for c in range(32, 127)}


def build(src: Path, style: str, weight: int, chars: set[str]) -> None:
    font = TTFont(src / f"fonts/complete/woff2/hinted/IBMPlexSansKR-{style}.woff2")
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

    ps = f"{FAMILY.replace(' ', '')}-{style}"
    names = {1: FAMILY, 2: style, 3: ps, 4: f"{FAMILY} {style}", 6: ps}
    for rec in font["name"].names:
        if rec.nameID in names:
            rec.string = names[rec.nameID]

    out = ROOT / f"src/assets/fonts/line-boil-sans-{weight}.woff2"
    font.flavor = "woff2"
    font.save(out)
    print(out.name, len(chars), "자", round(out.stat().st_size / 1024, 1), "KB")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    chars = used_chars()
    for style, weight in WEIGHTS.items():
        build(Path(sys.argv[1]), style, weight, chars)
