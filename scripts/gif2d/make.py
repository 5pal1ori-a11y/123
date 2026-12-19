"""DOES 2D 픽셀 GIF 리뉴얼 시안.

장면은 저해상도 캔버스(1px = 화면 3px)에 픽셀로 그리고, 정수배로 키운 뒤
제목(Galmuri 픽셀 글꼴)과 설명(Pretendard)을 원래 해상도로 얹는다.

사용: python3 scripts/gif2d/make.py <출력 폴더> [이름 ...]
"""
import math
import os
import random
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
FONTS = os.path.join(ROOT, "public", "fonts")
OUT = sys.argv[1] if len(sys.argv) > 1 else "."
ONLY = set(sys.argv[2:])
PX = 5  # 픽셀 하나 = 화면 5px

# ───────── 색 ─────────
INK = (20, 16, 38)
SKY_TOP = (16, 20, 52)
SKY_BOT = (8, 9, 24)
WHITE = (255, 255, 255)
GRASS = [(95, 185, 74), (79, 163, 61), (120, 211, 94)]
DIRT = [(122, 79, 45), (139, 90, 51), (101, 64, 36)]
WOOD = [(180, 120, 56), (162, 107, 47), (148, 96, 42)]
WOOD_DARK = (94, 58, 24)
GOLD = [(255, 214, 74), (245, 176, 32), (255, 243, 160)]
DIA = [(79, 216, 239), (36, 156, 192), (207, 250, 255)]
EME = [(34, 197, 94), (21, 128, 61), (187, 247, 208)]
PINK = [(244, 114, 208), (190, 40, 160), (255, 214, 246)]
PURPLE = [(168, 85, 247), (109, 40, 217), (233, 213, 255)]


def ease_out(t):
    t = max(0.0, min(1.0, t))
    return 1 - (1 - t) ** 3


def ease_back(t):
    t = max(0.0, min(1.0, t))
    c = 1.9
    return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2


def seg(t, a, b):
    return max(0.0, min(1.0, (t - a) / (b - a)))


# ───────── 저해상도 캔버스 도구 ─────────

class Px:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.im = Image.new("RGB", (w, h), SKY_BOT)
        self.d = ImageDraw.Draw(self.im)

    def rect(self, x, y, w, h, c):
        if w <= 0 or h <= 0:
            return
        self.d.rectangle([int(x), int(y), int(x) + int(w) - 1, int(y) + int(h) - 1], fill=c)

    def dot(self, x, y, c):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < self.w and 0 <= y < self.h:
            self.im.putpixel((x, y), c)


def sky(p, top=SKY_TOP, bot=SKY_BOT, bands=8):
    """띠 모양 그라데이션 (픽셀 게임 느낌)"""
    for i in range(bands):
        k = i / (bands - 1)
        c = tuple(int(top[j] + (bot[j] - top[j]) * k) for j in range(3))
        y0 = p.h * i // bands
        p.rect(0, y0, p.w, p.h // bands + 1, c)


class Stars:
    def __init__(self, w, h, n, seed=3):
        r = random.Random(seed)
        self.s = [(r.randrange(w), r.randrange(int(h * 0.8)), r.random(), r.random() < 0.2) for _ in range(n)]

    def draw(self, p, t):
        for x, y, ph, big in self.s:
            k = 0.5 + 0.5 * math.sin((t + ph) * math.tau * 2)
            if k < 0.25:
                continue
            c = (int(140 + 115 * k),) * 2 + (255,)
            p.dot(x, y, c)
            if big and k > 0.7:
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    p.dot(x + dx, y + dy, (120, 130, 200))


def ground(p, y, x0=0, x1=None, seed=5):
    """잔디 + 흙 띠"""
    x1 = p.w if x1 is None else x1
    r = random.Random(seed)
    for x in range(x0, x1):
        top = y - (1 if (x * 7) % 5 == 0 else 0)
        for yy in range(top, p.h):
            if yy < y + 3:
                c = GRASS[r.randrange(3)]
            else:
                c = DIRT[r.randrange(3)]
            p.dot(x, yy, c)


def sparkle(p, x, y, k, c=WHITE):
    """十 모양 반짝이, k 0~1 크기"""
    n = int(round(k * 3))
    if n <= 0:
        return
    p.dot(x, y, c)
    for i in range(1, n + 1):
        cc = c if i < n else (180, 190, 255)
        for dx, dy in ((i, 0), (-i, 0), (0, i), (0, -i)):
            p.dot(x + dx, y + dy, cc)


def gem(p, cx, cy, pal, scale_x=1.0, size=1):
    """보석: 위는 사다리꼴, 아래는 역삼각형. scale_x 로 도는 느낌(납작해짐)"""
    rows = [3, 5, 7, 7, 6, 5, 4, 3, 2, 1]
    rows = [r * size for r in rows for _ in range(size)]
    top = cy - len(rows) // 2
    for i, half in enumerate(rows):
        hw = max(0, int(round(half * abs(scale_x))))
        for dx in range(-hw, hw + 1):
            edge = abs(dx) == hw
            if edge:
                c = INK
            elif i < 3 * size:
                c = pal[2] if dx < 0 else pal[0]
            elif dx < -hw // 3 and scale_x > 0:
                c = pal[0]
            else:
                c = pal[1]
            p.dot(cx + dx, top + i, c)
    # 위 테두리
    for dx in range(-int(rows[0] * abs(scale_x)), int(rows[0] * abs(scale_x)) + 1):
        p.dot(cx + dx, top - 1, INK)
    # 아래 꼭짓점
    p.dot(cx, top + len(rows), INK)


def coin(p, cx, cy, phase):
    w = max(1, int(round(3 * abs(math.cos(phase)))))
    for dy in range(-3, 4):
        hw = w if abs(dy) < 3 else max(0, w - 1)
        for dx in range(-hw - 1, hw + 2):
            edge = abs(dx) == hw + 1 or abs(dy) == 3
            p.dot(cx + dx, cy + dy, INK if edge else (GOLD[2] if dx < 0 and dy < 0 else GOLD[0]))


def chest(p, x, y, open_k):
    """16x12 상자. (x, y) 는 바닥 왼쪽. open_k 0~1"""
    W, H = 16, 8
    body_top = y - H
    # 몸통
    p.rect(x, body_top, W, H, WOOD[0])
    for i in range(1, H, 3):
        p.rect(x + 1, body_top + i, W - 2, 1, WOOD[2])
    p.rect(x, body_top, W, 1, INK)
    p.rect(x, y - 1, W, 1, INK)
    p.rect(x, body_top, 1, H, INK)
    p.rect(x + W - 1, body_top, 1, H, INK)
    # 안쪽 빛
    if open_k > 0:
        glow = tuple(int(60 + (255 - 60) * open_k * g) for g in (1.0, 0.82, 0.35))
        p.rect(x + 1, body_top - 1, W - 2, 2, glow)
    # 뚜껑: 열리면 뒤로 젖혀져 짧아진다
    lid_h = 5
    lift = int(round(open_k * 7))
    lid_top = body_top - lid_h - lift
    shown = max(2, lid_h - int(round(open_k * 3)))
    p.rect(x, lid_top, W, shown, WOOD[1])
    p.rect(x + 1, lid_top + 1, W - 2, 1, WOOD[0])
    p.rect(x, lid_top, W, 1, INK)
    p.rect(x, lid_top + shown - 1, W, 1, INK)
    p.rect(x, lid_top, 1, shown, INK)
    p.rect(x + W - 1, lid_top, 1, shown, INK)
    # 자물쇠
    if open_k < 0.5:
        p.rect(x + 7, body_top - 2, 2, 3, (205, 208, 220))
        p.rect(x + 7, body_top + 1, 2, 1, INK)


# ───────── 합성 · 저장 ─────────

def title_font(size):
    return ImageFont.truetype(os.path.join(FONTS, "Galmuri11-Bold.ttf"), size)


def body_font(size):
    return ImageFont.truetype(os.path.join(FONTS, "Pretendard-Bold.otf"), size)


def pixel_title(text, px_size, scale, color=WHITE, shadow=(52, 40, 96)):
    """Galmuri 를 작은 크기로 찍은 뒤 정수배로 키워 픽셀이 또렷하게"""
    f = title_font(px_size)
    l, t, r, b = f.getbbox(text)
    w, h = r - l + 2, b - t + 2
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.fontmode = "1"
    d.text((-l + 1, -t + 1), text, font=f, fill=shadow)
    d.text((-l, -t), text, font=f, fill=color)
    return im.resize((w * scale, h * scale), Image.NEAREST)


def finish(p, size, px=PX):
    return p.im.resize((p.w * px, p.h * px), Image.NEAREST).crop((0, 0, *size))


def save_gif(frames, name, durations):
    if ONLY and name not in ONLY:
        return
    path = os.path.join(OUT, f"{name}.gif")
    w, h = frames[0].size
    strip = Image.new("RGB", (w, h * len(frames)))
    for i, f in enumerate(frames):
        strip.paste(f, (0, h * i))
    pal = strip.quantize(colors=128, method=Image.Quantize.MEDIANCUT)
    q = [f.quantize(palette=pal, dither=Image.Dither.NONE) for f in frames]
    q[0].save(path, save_all=True, append_images=q[1:], duration=durations, loop=0, optimize=False, disposal=1)
    print("saved", name, os.path.getsize(path) // 1024, "KB", len(frames), "frames")


def text_layer(img, f, n, title, sub, tx, ty, sy, title_px, title_scale, line_color, sub_size):
    """제목은 오른쪽에서 미끄러져 들어오고, 밑줄이 자란다"""
    k = ease_back(seg(f / n, 0.0, 0.22))
    t_im = pixel_title(title, title_px, title_scale)
    x = int(tx + (1 - k) * 120)
    img.paste(t_im, (x, ty), t_im)
    d = ImageDraw.Draw(img)
    ks = ease_out(seg(f / n, 0.12, 0.32))
    if ks > 0:
        sub_c = tuple(int(c * ks + 10 * (1 - ks)) for c in (214, 220, 255))
        d.text((tx + 4, sy), sub, font=body_font(sub_size), fill=sub_c)
    kl = ease_out(seg(f / n, 0.2, 0.45))
    lw = int(120 * kl)
    if lw > 0:
        d.rectangle([tx + 4, sy + sub_size + 18, tx + 4 + lw, sy + sub_size + 23], fill=line_color)
        d.rectangle([tx + 4, sy + sub_size + 24, tx + 4 + lw, sy + sub_size + 26], fill=tuple(c // 2 for c in line_color))


# ───────── 1) 구매 완료 960x190 ─────────

def purchase():
    W, H = 960, 190
    n = 40
    stars = Stars(192, 38, 22, seed=7)
    frames = []
    items = [(DIA, -15, 0.0), (EME, 0, 0.08), (None, 15, 0.16)]
    for f in range(n):
        t = f / n
        p = Px(192, 38)
        sky(p, (28, 18, 64), (10, 8, 28))
        stars.draw(p, t)
        ground(p, 35, 0, 58)
        cx = 28
        hop = 0
        if t < 0.18:
            hop = -int(round(abs(math.sin(t / 0.18 * math.pi * 2)) * 3))
        open_k = ease_back(seg(t, 0.18, 0.3)) if t < 0.85 else 1 - ease_out(seg(t, 0.85, 0.97))
        chest(p, cx - 8, 35 + hop, max(0.0, min(1.0, open_k)))
        # 빛줄기
        if open_k > 0.2:
            for i in range(5):
                bx = cx - 6 + i * 3
                h = int((6 + (i % 2) * 4) * open_k)
                for yy in range(h):
                    if (yy + f) % 3:
                        p.dot(bx, 25 - yy, (255, 236, 150))
        for pal, dx, delay in items:
            k = seg(t, 0.24 + delay, 0.5 + delay)
            if k <= 0 or t > 0.9:
                continue
            arc = ease_out(k)
            x = cx + dx * arc
            y = 22 - 14 * arc + 3 * k * k + math.sin(t * math.tau * 3 + dx) * 1
            if pal is None:
                coin(p, x, y, t * math.tau * 3)
            else:
                gem(p, int(x), int(y), pal, math.cos(t * math.tau * 2 + dx), 1)
        for i, (sx, sy, ph) in enumerate([(8, 6, 0.0), (50, 4, 0.3), (48, 22, 0.6), (6, 22, 0.8)]):
            sparkle(p, sx, sy, max(0.0, math.sin((t + ph) * math.tau * 2)) * min(1.0, open_k * 1.5), GOLD[2])
        img = finish(p, (W, H))
        text_layer(img, f, n, "구매 완료!", "DM으로 상품을 바로 보내 드렸어요", 300, 22, 108, 24, 3, GOLD[0], 28)
        frames.append(img)
    save_gif(frames, "2d-purchase", [80] * (n - 1) + [1200])


# ───────── 2) 서버 부스트 960x300 ─────────

def boost():
    W, H = 960, 300
    n = 36
    stars = Stars(192, 60, 34, seed=11)
    r = random.Random(4)
    bits = [(r.randrange(6, 62), r.random(), r.choice([PINK[0], PINK[2], PURPLE[0]])) for _ in range(14)]
    frames = []
    for f in range(n):
        t = f / n
        p = Px(192, 60)
        sky(p, (44, 12, 64), (12, 4, 24))
        stars.draw(p, t)
        cx, cy = 34, 24
        # 도는 빛살
        for i in range(12):
            a = t * math.tau / 3 + i * math.tau / 12
            for rr in range(9, 30):
                if (rr + i) % 2:
                    continue
                c = (120, 30, 110) if i % 2 else (84, 22, 92)
                p.dot(cx + math.cos(a) * rr, cy + math.sin(a) * rr * 0.9, c)
        # 받침
        ground(p, 53, 12, 58, seed=9)
        p.rect(26, 47, 16, 6, (191, 247, 255))
        p.rect(26, 47, 16, 1, INK)
        p.rect(26, 47, 1, 6, INK)
        p.rect(41, 47, 1, 6, INK)
        p.rect(31, 44, 6, 3, (127, 240, 255))
        # 보석 (위아래로 둥실 + 회전)
        bob = math.sin(t * math.tau * 2) * 2
        gem(p, cx, int(cy + bob), PINK, math.cos(t * math.tau), 2)
        # 올라가는 조각
        for x, ph, c in bits:
            k = (t + ph) % 1
            y = 54 - k * 50
            if k < 0.9:
                p.dot(x, y, c)
                if (f + x) % 4 == 0:
                    p.dot(x + 1, y, c)
        for sx, sy, ph in [(14, 10, 0.0), (54, 14, 0.4), (52, 36, 0.7), (12, 36, 0.2)]:
            sparkle(p, sx, sy, max(0.0, math.sin((t + ph) * math.tau * 2)), PINK[2])
        img = finish(p, (W, H))
        text_layer(img, f, n, "서버 부스트", "초대 링크만 남기면 자동으로 부스트돼요", 330, 62, 178, 24, 4, PINK[0], 30)
        frames.append(img)
    save_gif(frames, "2d-boost", [80] * (n - 1) + [1000])


# ───────── 3) 환영합니다 960x300 ─────────

def welcome():
    W, H = 960, 300
    n = 40
    stars = Stars(192, 60, 30, seed=21)
    r = random.Random(8)
    conf = [(r.randrange(0, 192), r.random(), r.choice([PINK[0], GOLD[0], DIA[0], EME[0], PURPLE[0]]), r.random()) for _ in range(46)]
    frames = []
    for f in range(n):
        t = f / n
        p = Px(192, 60)
        sky(p, (22, 18, 62), (8, 7, 26))
        stars.draw(p, t)
        ground(p, 52, 0, 192, seed=3)
        # 문틀 + 열리는 문
        dx0, dy0, dw, dh = 20, 24, 16, 28
        open_k = ease_out(seg(t, 0.05, 0.3))
        p.rect(dx0 - 3, dy0 - 3, dw + 6, dh + 3, (110, 72, 38))
        p.rect(dx0 - 3, dy0 - 3, dw + 6, 1, INK)
        p.rect(dx0, dy0, dw, dh, (255, 236, 170))
        for yy in range(dh):
            for xx in range(dw):
                if (xx + yy + f) % 7 == 0:
                    p.dot(dx0 + xx, dy0 + yy, (255, 250, 220))
        door_w = int(round(dw * (1 - open_k * 0.8)))
        p.rect(dx0, dy0, door_w, dh, WOOD[1])
        for i in range(0, door_w, 4):
            p.rect(dx0 + i, dy0, 1, dh, WOOD_DARK)
        if door_w > 3:
            p.rect(dx0 + door_w - 3, dy0 + dh // 2, 2, 2, GOLD[0])
        # 문에서 흘러나오는 빛
        if open_k > 0.1:
            for i in range(7):
                y = dy0 + 3 + i * 4
                ln = int(open_k * (10 + (i % 3) * 4))
                for xx in range(ln):
                    if (xx + i) % 2 == 0:
                        p.dot(dx0 + dw + 1 + xx, y + xx // 5, (255, 228, 140))
        # 꽃가루
        for x, ph, c, sp in conf:
            k = (t * (0.8 + sp * 0.6) + ph) % 1
            y = -3 + k * 57
            xx = x + math.sin((k + ph) * math.tau * 2) * 4
            if open_k > 0.2 and y < 52:
                p.dot(xx, y, c)
                if (f + int(x)) % 5 == 0:
                    p.dot(xx + 1, y, c)
        img = finish(p, (W, H))
        text_layer(img, f, n, "환영합니다!", "DOES 에 오신 걸 환영해요", 300, 62, 178, 24, 4, PURPLE[0], 30)
        frames.append(img)
    save_gif(frames, "2d-welcome", [80] * (n - 1) + [1200])


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    purchase()
    boost()
    welcome()
