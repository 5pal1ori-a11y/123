"""디스코드 패널 GIF (인증 · 건의함 · 초대 · 링크 미리보기).
사용: 저장소 루트에서 python3 -m http.server 8765 를 띄운 뒤  python3 scripts/promo/render.py [이름 ...]
결과: public/brand/promo-<이름>.gif, promo-rank-bg.jpg (초대 순위 이미지 배경)
"""
import json
import os
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "../../public/brand")
N = 84
W, H = 1000, 400


def gif(frames, path):
    k = len(frames)
    strip = Image.new("RGB", (W // 2, H // 2 * k))
    for i, f in enumerate(frames):
        strip.paste(f.resize((W // 2, H // 2)), (0, H // 2 * i))
    pal = strip.quantize(colors=254, method=Image.Quantize.MEDIANCUT)
    bayer = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], dtype=np.float32) / 16 - 0.47
    noise = np.tile(bayer, (H // 4, W // 4))[..., None] * 9
    q = [Image.fromarray(np.clip(np.asarray(f, dtype=np.float32) + noise, 0, 255).astype(np.uint8)).quantize(palette=pal, dither=Image.Dither.NONE) for f in frames]
    q[0].save(path, save_all=True, append_images=q[1:], duration=[90] * (k - 1) + [90], loop=0, optimize=False, disposal=1)
    print(os.path.basename(path), os.path.getsize(path) // 1024, "KB", flush=True)


def main():
    names = sys.argv[1:] or ["verify", "suggest", "invite", "link", "rank-bg"]
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(["node", os.path.join(HERE, "shoot.cjs"), tmp, str(N), json.dumps(names)], check=True)
        for n in names:
            if n == "rank-bg":
                Image.open(f"{tmp}/{n}.png").convert("RGB").save(f"{OUT}/promo-rank-bg.jpg", quality=92)
                continue
            gif([Image.open(f"{tmp}/{n}-{i:03}.png").convert("RGB") for i in range(N)], f"{OUT}/promo-{n}.gif")


main()
