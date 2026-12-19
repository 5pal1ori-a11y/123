"""DOES 로그 카드 GIF 시안 — 검은 배경의 깔끔한 2D 카드.

왼쪽 상품 타일(체크 배지) · 테두리 태그 · 굵은 상품명 · 가격과 구매자 · 오른쪽 흐린 큰 아이콘.
움직임은 작게: 상품이 살짝 떠 있고, 빛이 한 번 지나가고, 배지 둘레가 퍼진다.

사용: python3 scripts/gif2d/card.py <출력 폴더> [이름 ...]
"""
import math
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
FONTS = os.path.join(ROOT, "public", "fonts")
OUT = sys.argv[1] if len(sys.argv) > 1 else "."
ONLY = set(sys.argv[2:])

S = 2  # 2배로 그린 뒤 줄여서 가장자리를 부드럽게
W, H = 960, 350
BG = (11, 11, 15)
LINE = (52, 52, 62)
TILE = (23, 23, 28)
TILE_EDGE = (36, 36, 44)
DECOR = (30, 30, 38)
GRAY = (128, 128, 140)
WHITE = (245, 245, 248)


def font(name, size):
    return ImageFont.truetype(os.path.join(FONTS, f"Pretendard-{name}.otf"), int(size * S))


def s(*v):
    return [int(x * S) for x in v]


def ease_out(t):
    t = max(0.0, min(1.0, t))
    return 1 - (1 - t) ** 3


# ───────── 아이콘 ─────────

def check_circle(d, cx, cy, r, w, color, fill=None):
    d.ellipse(s(cx - r, cy - r, cx + r, cy + r), outline=color, width=int(w * S), fill=fill)
    k = r * 0.5
    d.line(s(cx - k, cy + k * 0.05, cx - k * 0.2, cy + k * 0.75, cx + k * 0.95, cy - k * 0.55), fill=color, width=int(w * S), joint="curve")


def doc_icon(d, x, y, sz, color):
    d.rounded_rectangle(s(x, y, x + sz * 0.78, y + sz), radius=int(2 * S), outline=color, width=int(1.8 * S))
    for i in range(3):
        yy = y + sz * (0.3 + i * 0.22)
        d.line(s(x + sz * 0.2, yy, x + sz * 0.58, yy), fill=color, width=int(1.6 * S))


def iso_box(d, cx, cy, r, color, w):
    """윗면 줄이 있는 상자 (외곽선만)"""
    top = (cx, cy - r)
    lt, rt = (cx - r * 0.87, cy - r * 0.5), (cx + r * 0.87, cy - r * 0.5)
    mid = (cx, cy)
    lb, rb = (cx - r * 0.87, cy + r * 0.5), (cx + r * 0.87, cy + r * 0.5)
    bot = (cx, cy + r)
    for a, b in [(top, lt), (top, rt), (lt, mid), (rt, mid), (lt, lb), (rt, rb), (mid, bot), (lb, bot), (rb, bot)]:
        d.line(s(*a, *b), fill=color, width=int(w * S))
    # 테이프
    d.line(s(cx - r * 0.43, cy - r * 0.75, cx + r * 0.43, cy - r * 0.25), fill=color, width=int(w * S))


def iso_diamond(d, cx, cy, r, color, w):
    pts = [(cx - r, cy - r * 0.25), (cx - r * 0.5, cy - r * 0.7), (cx + r * 0.5, cy - r * 0.7), (cx + r, cy - r * 0.25), (cx, cy + r)]
    d.line(s(*sum(pts + [pts[0]], ())), fill=color, width=int(w * S), joint="curve")
    d.line(s(cx - r, cy - r * 0.25, cx + r, cy - r * 0.25), fill=color, width=int(w * S))
    d.line(s(cx - r * 0.5, cy - r * 0.7, cx - r * 0.2, cy - r * 0.25, cx, cy + r), fill=color, width=int(w * S))
    d.line(s(cx + r * 0.5, cy - r * 0.7, cx + r * 0.2, cy - r * 0.25, cx, cy + r), fill=color, width=int(w * S))


def door_icon(d, cx, cy, r, color, w):
    d.rounded_rectangle(s(cx - r * 0.55, cy - r, cx + r * 0.55, cy + r), radius=int(6 * S), outline=color, width=int(w * S))
    d.line(s(cx - r * 1.1, cy, cx + r * 0.1, cy), fill=color, width=int(w * S))
    d.line(s(cx - r * 0.2, cy - r * 0.3, cx + r * 0.1, cy, cx - r * 0.2, cy + r * 0.3), fill=color, width=int(w * S), joint="curve")


# ───────── 상품 그림 (타일 안) ─────────

def lerp_c(a, b, k):
    return tuple(int(a[i] + (b[i] - a[i]) * k) for i in range(3))


def gem_art(size, top, mid, low):
    """면마다 밝기가 다른 보석"""
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c = size / 2
    r = size * 0.42
    y0, y1, y2 = c - r * 0.55, c - r * 0.1, c + r * 0.95
    xs = [c - r, c - r * 0.5, c, c + r * 0.5, c + r]
    # 윗면
    d.polygon([(xs[1], y0), (xs[3], y0), (xs[4], y1), (xs[0], y1)], fill=top)
    d.polygon([(xs[1], y0), (c, y0), (xs[1] + r * 0.15, y1), (xs[0], y1)], fill=lerp_c(top, (255, 255, 255), 0.35))
    d.polygon([(c, y0), (xs[3], y0), (xs[4], y1), (xs[3] - r * 0.15, y1)], fill=lerp_c(top, mid, 0.4))
    # 아랫면
    d.polygon([(xs[0], y1), (xs[1] + r * 0.15, y1), (c, y2)], fill=lerp_c(mid, (255, 255, 255), 0.2))
    d.polygon([(xs[1] + r * 0.15, y1), (xs[3] - r * 0.15, y1), (c, y2)], fill=mid)
    d.polygon([(xs[3] - r * 0.15, y1), (xs[4], y1), (c, y2)], fill=low)
    # 하이라이트
    d.line([(xs[1] + r * 0.1, y0 + r * 0.12), (xs[1] + r * 0.35, y0 + r * 0.12)], fill=(255, 255, 255, 220), width=max(2, size // 60))
    glow = im.filter(ImageFilter.GaussianBlur(size // 14))
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    tint = Image.new("RGBA", (size, size), mid + (0,))
    tint.putalpha(glow.getchannel("A").point(lambda a: a * 0.45))
    out.alpha_composite(tint)
    out.alpha_composite(im)
    return out


def cube_art(size, top, left, right):
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c = size / 2
    r = size * 0.36
    t, lt, rt, m = (c, c - r), (c - r * 0.87, c - r * 0.5), (c + r * 0.87, c - r * 0.5), (c, c)
    lb, rb, b = (c - r * 0.87, c + r * 0.5), (c + r * 0.87, c + r * 0.5), (c, c + r)
    d.polygon([t, rt, m, lt], fill=top)
    d.polygon([lt, m, b, lb], fill=left)
    d.polygon([m, rt, rb, b], fill=right)
    # 잔디 줄
    d.polygon([lt, m, (c, c + r * 0.18), (c - r * 0.87, c - r * 0.32)], fill=lerp_c(top, left, 0.5))
    d.polygon([m, rt, (c + r * 0.87, c - r * 0.32), (c, c + r * 0.18)], fill=lerp_c(top, right, 0.5))
    return im


def shield_art(size, a, b):
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c = size / 2
    r = size * 0.36
    pts = [(c, c - r), (c + r * 0.85, c - r * 0.65), (c + r * 0.8, c + r * 0.1), (c, c + r), (c - r * 0.8, c + r * 0.1), (c - r * 0.85, c - r * 0.65)]
    d.polygon(pts, fill=b)
    d.polygon([pts[0], pts[5], pts[4], pts[3]], fill=a)
    k = r * 0.45
    d.line([(c - k, c), (c - k * 0.2, c + k * 0.7), (c + k, c - k * 0.6)], fill=(255, 255, 255), width=max(3, size // 22), joint="curve")
    return im


# ───────── 카드 ─────────

def static_layer(cfg):
    im = Image.new("RGB", (W * S, H * S), BG)
    d = ImageDraw.Draw(im)
    # 머리줄: 로고 + 이름
    logo = Image.open(os.path.join(ROOT, "public", "does-mark.png")).convert("RGBA").resize((44 * S, 44 * S), Image.LANCZOS)
    im.paste(logo, s(34, 30), logo)
    d.text(s(86, 35), "DOES", font=font("Black", 26), fill=WHITE)
    # 오른쪽 위 알약 버튼
    label = cfg["pill"]
    f = font("Bold", 17)
    tw = d.textlength(label, font=f) / S
    x1 = W - 40
    x0 = x1 - tw - 58
    d.rounded_rectangle(s(x0, 32, x1, 72), radius=20 * S, outline=LINE, width=2 * S)
    doc_icon(d, x0 + 20, 44, 16, (200, 200, 210))
    d.text(s(x0 + 42, 41), label, font=f, fill=(220, 220, 228))
    # 오른쪽 흐린 큰 아이콘
    deco = cfg["decor"]
    if deco == "box":
        iso_box(d, 800, 214, 96, DECOR, 11)
    elif deco == "diamond":
        iso_diamond(d, 800, 222, 96, DECOR, 11)
    elif deco == "door":
        door_icon(d, 815, 214, 88, DECOR, 11)
    # 상품 타일
    d.rounded_rectangle(s(40, 118, 230, 308), radius=30 * S, fill=TILE, outline=TILE_EDGE, width=2 * S)
    # 태그
    tag = cfg["tag"]
    ft = font("Bold", 17)
    tw = d.textlength(tag, font=ft) / S
    d.rounded_rectangle(s(262, 124, 262 + tw + 58, 162), radius=19 * S, outline=(230, 230, 236), width=2 * S)
    check_circle(d, 283, 143, 9, 1.8, (230, 230, 236))
    d.text(s(300, 132), tag, font=ft, fill=(236, 236, 242))
    # 이름
    d.text(s(260, 172), cfg["title"], font=font("Black", 42), fill=WHITE)
    # 가격 + 보조 정보
    fp = font("Black", 44)
    d.text(s(260, 234), cfg["big"], font=fp, fill=WHITE)
    pw = d.textlength(cfg["big"], font=fp) / S
    d.text(s(260 + pw + 22, 254), cfg["meta"], font=font("Medium", 19), fill=GRAY)
    return im


def frame(base, art, t, accent):
    im = base.copy().convert("RGBA")
    # 상품: 살짝 둥실
    bob = math.sin(t * math.tau) * 4
    a = art
    ax = 135 - a.width / S / 2
    ay = 213 - a.height / S / 2 + bob
    layer = Image.new("RGBA", im.size, (0, 0, 0, 0))
    layer.alpha_composite(a, (int(ax * S), int(ay * S)))
    # 빛 한 번 지나가기 (타일 안에서만)
    k = (t - 0.08) / 0.32
    if 0 <= k <= 1:
        sweep = Image.new("RGBA", im.size, (0, 0, 0, 0))
        sd = ImageDraw.Draw(sweep)
        x = 10 + k * 280
        sd.polygon(s(x, 118, x + 40, 118, x - 30, 308, x - 70, 308), fill=(255, 255, 255, 34))
        sweep = sweep.filter(ImageFilter.GaussianBlur(10 * S))
        mask = Image.new("L", im.size, 0)
        ImageDraw.Draw(mask).rounded_rectangle(s(40, 118, 230, 308), radius=30 * S, fill=255)
        sweep.putalpha(Image.composite(sweep.getchannel("A"), Image.new("L", im.size, 0), mask))
        layer.alpha_composite(sweep)
    im.alpha_composite(layer)
    d = ImageDraw.Draw(im)
    # 배지 둘레 퍼짐
    bx, by = 222, 300
    pk = (t % 0.5) / 0.5
    rr = 20 + pk * 16
    alpha = int(150 * (1 - ease_out(pk)))
    if alpha > 4:
        ring = Image.new("RGBA", im.size, (0, 0, 0, 0))
        ImageDraw.Draw(ring).ellipse(s(bx - rr, by - rr, bx + rr, by + rr), outline=accent + (alpha,), width=2 * S)
        im.alpha_composite(ring)
    # 체크 배지
    d.ellipse(s(bx - 22, by - 22, bx + 22, by + 22), fill=BG)
    d.ellipse(s(bx - 18, by - 18, bx + 18, by + 18), fill=WHITE)
    check_circle(d, bx, by, 11, 2.2, (24, 24, 30))
    return im.convert("RGB").resize((W, H), Image.LANCZOS)


def save_gif(frames, name, durations):
    path = os.path.join(OUT, f"{name}.gif")
    strip = Image.new("RGB", (W // 2, H // 2 * len(frames)))
    for i, f in enumerate(frames):
        strip.paste(f.resize((W // 2, H // 2)), (0, H // 2 * i))
    pal = strip.quantize(colors=200, method=Image.Quantize.MEDIANCUT)
    q = [f.quantize(palette=pal, dither=Image.Dither.NONE) for f in frames]
    q[0].save(path, save_all=True, append_images=q[1:], duration=durations, loop=0, optimize=False, disposal=1)
    print("saved", name, os.path.getsize(path) // 1024, "KB")


CARDS = {
    "card-purchase": dict(
        pill="구매 로그", tag="구매 완료", title="다이아 프로필 장식", big="4,950원", meta="우** 님   12.17 16:29",
        decor="box", art=lambda: gem_art(150 * S, (120, 220, 255), (40, 150, 235), (22, 92, 180)), accent=(120, 220, 255),
    ),
    "card-boost": dict(
        pill="구매 로그", tag="서버 부스트", title="부스트 14개 1개월", big="9,900원", meta="도** 님   12.17 16:31",
        decor="diamond", art=lambda: gem_art(150 * S, (255, 160, 230), (236, 72, 190), (150, 30, 130)), accent=(255, 140, 220),
    ),
    "card-restock": dict(
        pill="재고 로그", tag="재고 입고", title="Normal MFA 계정", big="+12개", meta="지금 남은 재고 34개",
        decor="box", art=lambda: cube_art(150 * S, (110, 205, 90), (139, 90, 51), (110, 70, 40)), accent=(130, 220, 110),
    ),
    "card-welcome": dict(
        pill="입장 로그", tag="새 멤버", title="도윤 님, 환영해요", big="1,284번째", meta="멤버로 들어왔어요",
        decor="door", art=lambda: shield_art(150 * S, (150, 120, 255), (100, 70, 220)), accent=(170, 150, 255),
    ),
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    n = 36
    for name, cfg in CARDS.items():
        if ONLY and name not in ONLY:
            continue
        base = static_layer(cfg)
        art = cfg["art"]()
        frames = [frame(base, art, i / n, cfg["accent"]) for i in range(n)]
        save_gif(frames, name, [70] * n)
