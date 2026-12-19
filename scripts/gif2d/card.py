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
W, H = 960, 430
BG = (6, 6, 9)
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

# ───────── 유저 프로필 ─────────

CARD = (14, 14, 19)
CARD_EDGE = (30, 30, 40)


def face_avatar(size, skin=(232, 178, 140), hair=(74, 48, 30), shirt=(70, 120, 230), eye=(60, 90, 200)):
    """마크 느낌 8x8 얼굴 (특정 캐릭터가 아닌 기본 얼굴)"""
    grid = [
        "HHHHHHHH",
        "HHHHHHHH",
        "HSSSSSSH",
        "SSSSSSSS",
        "SWESSEWS",
        "SSSNNSSS",
        "SSMMMMSS",
        "SSSSSSSS",
    ]
    pal = {"H": hair, "S": skin, "W": (255, 255, 255), "E": eye, "N": tuple(int(c * 0.85) for c in skin), "M": (150, 80, 70)}
    im = Image.new("RGB", (8, 8))
    for y, row in enumerate(grid):
        for x, ch in enumerate(row):
            im.putpixel((x, y), pal[ch])
    inner = int(size * 0.62) // 8 * 8
    im = im.resize((inner, inner), Image.NEAREST)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(out).ellipse([0, 0, size - 1, size - 1], fill=tuple(int(c * 0.35 + 30 * 0.65) for c in shirt))
    rm = Image.new("L", im.size, 0)
    ImageDraw.Draw(rm).rounded_rectangle([0, 0, inner - 1, inner - 1], radius=inner // 8, fill=255)
    out.paste(im, ((size - inner) // 2, (size - inner) // 2 + size // 20), rm)
    return out


def logo_avatar(size):
    bg = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(bg).ellipse([0, 0, size - 1, size - 1], fill=(28, 28, 36))
    logo = Image.open(os.path.join(ROOT, "public", "does-mark.png")).convert("RGBA").resize((int(size * 0.62),) * 2, Image.LANCZOS)
    bg.alpha_composite(logo, ((size - logo.width) // 2, (size - logo.height) // 2))
    return bg


def clock_icon(d, cx, cy, r, color):
    d.ellipse(s(cx - r, cy - r, cx + r, cy + r), outline=color, width=int(1.8 * S))
    d.line(s(cx, cy - r * 0.55, cx, cy, cx + r * 0.45, cy + r * 0.3), fill=color, width=int(1.8 * S), joint="curve")


def glow_blob(size, box, color, alpha, blur):
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    ImageDraw.Draw(layer).ellipse(box, fill=color + (alpha,))
    return layer.filter(ImageFilter.GaussianBlur(blur))


def faded_decor(cfg, accent):
    """오른쪽 큰 아이콘: 위는 살짝 색, 아래로 갈수록 사라짐"""
    layer = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    col = tuple(int(c * 0.22 + 30 * 0.78) for c in accent) + (255,)
    deco = cfg["decor"]
    if deco == "box":
        iso_box(d, 812, 178, 92, col, 9)
    elif deco == "diamond":
        iso_diamond(d, 812, 186, 92, col, 9)
    elif deco == "door":
        door_icon(d, 826, 178, 84, col, 9)
    grad = Image.new("L", (1, H * S))
    for y in range(H * S):
        k = y / (H * S)
        grad.putpixel((0, y), int(255 * max(0.0, min(1.0, 1.25 - k * 1.6))))
    a = layer.getchannel("A")
    layer.putalpha(Image.composite(a, Image.new("L", a.size, 0), grad.resize(a.size)))
    return layer


# ───────── 카드 ─────────

TX = 262  # 오른쪽 글 시작
TILE_BOX = (44, 104, 222, 282)


def static_layer(cfg):
    accent = cfg["accent"]
    im = Image.new("RGBA", (W * S, H * S), BG + (255,))
    # 카드 바탕 + 색 번짐
    card = Image.new("RGBA", im.size, (0, 0, 0, 0))
    ImageDraw.Draw(card).rounded_rectangle(s(10, 10, W - 10, H - 10), radius=30 * S, fill=CARD + (255,), outline=CARD_EDGE + (255,), width=2 * S)
    im.alpha_composite(card)
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle(s(12, 12, W - 12, H - 12), radius=28 * S, fill=255)
    glow = glow_blob(im.size, s(-120, -60, 420, 380), accent, 46, 70 * S)
    glow.alpha_composite(glow_blob(im.size, s(640, 40, 1040, 360), accent, 18, 80 * S))
    glow.putalpha(Image.composite(glow.getchannel("A"), Image.new("L", im.size, 0), mask))
    im.alpha_composite(glow)
    im.alpha_composite(faded_decor(cfg, accent))
    d = ImageDraw.Draw(im)

    # 머리줄
    logo = Image.open(os.path.join(ROOT, "public", "does-mark.png")).convert("RGBA").resize((36 * S, 36 * S), Image.LANCZOS)
    im.alpha_composite(logo, tuple(s(40, 36)))
    d.text(s(84, 39), "DOES", font=font("Black", 23), fill=WHITE)
    label = cfg["pill"]
    f = font("Bold", 15)
    tw = d.textlength(label, font=f) / S
    x1 = W - 40
    x0 = x1 - tw - 52
    d.rounded_rectangle(s(x0, 36, x1, 72), radius=18 * S, fill=(20, 20, 27), outline=(44, 44, 56), width=2 * S)
    doc_icon(d, x0 + 18, 46, 15, (190, 190, 204))
    d.text(s(x0 + 38, 44), label, font=f, fill=(214, 214, 226))

    # 상품 타일: 색이 살짝 들어간 그라데이션 + 색 테두리
    x0, y0, x1, y1 = TILE_BOX
    tile = Image.new("RGBA", im.size, (0, 0, 0, 0))
    grad = Image.new("RGBA", (1, int((y1 - y0) * S)))
    top_c = tuple(int(c * 0.20 + 22 * 0.80) for c in accent)
    for y in range(grad.height):
        k = y / grad.height
        grad.putpixel((0, y), lerp_c(top_c, (18, 18, 24), k) + (255,))
    grad = grad.resize((int((x1 - x0) * S), grad.height))
    tm = Image.new("L", grad.size, 0)
    ImageDraw.Draw(tm).rounded_rectangle([0, 0, grad.width - 1, grad.height - 1], radius=32 * S, fill=255)
    tile.paste(grad, tuple(s(x0, y0)), tm)
    edge = tuple(int(c * 0.45 + 40 * 0.55) for c in accent)
    ImageDraw.Draw(tile).rounded_rectangle(s(x0, y0, x1, y1), radius=32 * S, outline=edge + (255,), width=2 * S)
    im.alpha_composite(tile)

    # 태그 (색 테두리)
    tag = cfg["tag"]
    ft = font("Bold", 15)
    tw = d.textlength(tag, font=ft) / S
    soft = tuple(int(c * 0.7 + 255 * 0.3) for c in accent)
    d.rounded_rectangle(s(TX, 112, TX + tw + 52, 146), radius=17 * S, fill=tuple(int(c * 0.12 + 14 * 0.88) for c in accent), outline=soft, width=2 * S)
    check_circle(d, TX + 20, 129, 8, 1.8, soft)
    d.text(s(TX + 35, 119), tag, font=ft, fill=soft)

    # 이름 · 가격
    d.text(s(TX - 2, 156), cfg["title"], font=font("Black", 38), fill=WHITE)
    fp = font("Black", 50)
    d.text(s(TX - 2, 206), cfg["big"], font=fp, fill=WHITE)
    pw = d.textlength(cfg["big"], font=fp) / S
    d.text(s(TX + pw + 6, 228), cfg["unit"], font=font("Bold", 26), fill=(200, 200, 212))
    uw = d.textlength(cfg["unit"], font=font("Bold", 26)) / S
    if cfg.get("chip"):
        fc = font("Bold", 14)
        cw = d.textlength(cfg["chip"], font=fc) / S
        cx0 = TX + pw + uw + 22
        d.rounded_rectangle(s(cx0, 232, cx0 + cw + 22, 258), radius=8 * S, fill=(28, 28, 36))
        d.text(s(cx0 + 11, 236), cfg["chip"], font=fc, fill=(176, 176, 192))

    # 구분선 + 프로필 줄
    d.line(s(40, 314, W - 40, 314), fill=(30, 30, 40), width=2 * S)
    av = cfg["avatar"]()
    ax, ay = 40, 334
    d.ellipse(s(ax - 3, ay - 3, ax + 51, ay + 51), outline=soft, width=2 * S)
    im.alpha_composite(av, tuple(s(ax + 1, ay + 1)))
    d.text(s(106, 336), cfg["user"], font=font("Bold", 19), fill=WHITE)
    d.text(s(106, 362), cfg["action"], font=font("Medium", 15), fill=GRAY)
    ft2 = font("Medium", 16)
    tw2 = d.textlength(cfg["time"], font=ft2) / S
    tx = W - 42 - tw2
    clock_icon(d, tx - 16, 360, 8, (120, 120, 134))
    d.text(s(tx, 349), cfg["time"], font=ft2, fill=(150, 150, 164))
    return im


def frame(base, art, t, accent):
    im = base.copy()
    x0, y0, x1, y1 = TILE_BOX
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    bob = math.sin(t * math.tau) * 4
    # 그림자
    sh = Image.new("RGBA", im.size, (0, 0, 0, 0))
    k = 1 - (bob + 4) / 16
    ImageDraw.Draw(sh).ellipse(s(cx - 40 * k, y1 - 30, cx + 40 * k, y1 - 20), fill=(0, 0, 0, 120))
    im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(5 * S)))
    im.alpha_composite(art, (int((cx - art.width / S / 2) * S), int((cy - 8 - art.height / S / 2 + bob) * S)))
    # 빛 한 번 지나가기
    kk = (t - 0.05) / 0.35
    if 0 <= kk <= 1:
        sweep = Image.new("RGBA", im.size, (0, 0, 0, 0))
        x = x0 - 40 + kk * (x1 - x0 + 120)
        ImageDraw.Draw(sweep).polygon(s(x, y0, x + 60, y0, x, y1, x - 60, y1), fill=(255, 255, 255, 22))
        sweep = sweep.filter(ImageFilter.GaussianBlur(18 * S))
        mask = Image.new("L", im.size, 0)
        ImageDraw.Draw(mask).rounded_rectangle(s(x0, y0, x1, y1), radius=32 * S, fill=255)
        sweep.putalpha(Image.composite(sweep.getchannel("A"), Image.new("L", im.size, 0), mask))
        im.alpha_composite(sweep)
    # 배지 둘레 퍼짐 + 배지
    d = ImageDraw.Draw(im)
    bx, by = x1 - 8, y1 - 8
    pk = (t % 0.5) / 0.5
    rr = 19 + pk * 15
    alpha = int(160 * (1 - ease_out(pk)))
    if alpha > 4:
        ring = Image.new("RGBA", im.size, (0, 0, 0, 0))
        ImageDraw.Draw(ring).ellipse(s(bx - rr, by - rr, bx + rr, by + rr), outline=accent + (alpha,), width=2 * S)
        im.alpha_composite(ring)
    d.ellipse(s(bx - 21, by - 21, bx + 21, by + 21), fill=CARD)
    d.ellipse(s(bx - 17, by - 17, bx + 17, by + 17), fill=WHITE)
    check_circle(d, bx, by, 10, 2.2, (20, 20, 26))
    return im.convert("RGB").resize((W, H), Image.LANCZOS)


def save_gif(frames, name, durations):
    path = os.path.join(OUT, f"{name}.gif")
    strip = Image.new("RGB", (W // 2, H // 2 * len(frames)))
    for i, f in enumerate(frames):
        strip.paste(f.resize((W // 2, H // 2)), (0, H // 2 * i))
    pal = strip.quantize(colors=230, method=Image.Quantize.MEDIANCUT)
    # 고정 Bayer 무늬로 그라데이션 계단을 없앤다 (프레임마다 같은 무늬라 배경은 그대로)
    import numpy as np
    bayer = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], dtype=np.float32) / 16.0 - 0.47
    noise = np.tile(bayer, (H // 4 + 1, W // 4 + 1))[:H, :W, None] * 6.0
    frames = [Image.fromarray(np.clip(np.asarray(f, dtype=np.float32) + noise, 0, 255).astype(np.uint8)) for f in frames]
    q = [f.quantize(palette=pal, dither=Image.Dither.NONE) for f in frames]
    q[0].save(path, save_all=True, append_images=q[1:], duration=durations, loop=0, optimize=False, disposal=1)
    print("saved", name, os.path.getsize(path) // 1024, "KB")


CARDS = {
    "card-purchase": dict(
        pill="구매 로그", tag="구매 완료", title="다이아 프로필 장식", big="4,950", unit="원", chip="골드 등급 할인",
        decor="box", art=lambda: gem_art(140 * S, (120, 220, 255), (40, 150, 235), (22, 92, 180)), accent=(96, 190, 255),
        avatar=lambda: face_avatar(48 * S), user="우** 님", action="방금 구매했어요", time="12.17 16:29",
    ),
    "card-boost": dict(
        pill="구매 로그", tag="서버 부스트", title="부스트 14개 1개월", big="9,900", unit="원", chip="자동 지급",
        decor="diamond", art=lambda: gem_art(140 * S, (255, 160, 230), (236, 72, 190), (150, 30, 130)), accent=(244, 114, 208),
        avatar=lambda: face_avatar(48 * S, hair=(30, 24, 22), skin=(240, 196, 160), eye=(120, 70, 40)), user="도** 님", action="서버 부스트를 주문했어요", time="12.17 16:31",
    ),
    "card-restock": dict(
        pill="재고 로그", tag="재고 입고", title="Normal MFA 계정", big="+12", unit="개", chip="남은 재고 34개",
        decor="box", art=lambda: cube_art(140 * S, (110, 205, 90), (139, 90, 51), (110, 70, 40)), accent=(120, 210, 100),
        avatar=lambda: logo_avatar(48 * S), user="DOES", action="재고를 새로 채웠어요", time="12.17 16:40",
    ),
    "card-welcome": dict(
        pill="입장 로그", tag="새 멤버", title="도윤 님, 환영해요", big="1,284", unit="번째 멤버", chip=None,
        decor="door", art=lambda: shield_art(140 * S, (150, 120, 255), (100, 70, 220)), accent=(150, 130, 255),
        avatar=lambda: face_avatar(48 * S, hair=(200, 160, 80), eye=(60, 140, 90)), user="도윤 님", action="방금 서버에 들어왔어요", time="12.17 16:45",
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
