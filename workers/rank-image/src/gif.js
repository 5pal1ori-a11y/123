// PNG 프레임들을 GIF 한 장으로 묶는다 (흑백 카드라 팔레트 하나로 충분)
import * as gifenc from "gifenc";
import { decode } from "fast-png";

const G = gifenc.GIFEncoder ? gifenc : gifenc.default;
const { GIFEncoder, quantize, applyPalette } = G;

function rgba(png) {
  const p = decode(new Uint8Array(png));
  if (p.channels === 4 && p.depth === 8) return { data: p.data, width: p.width, height: p.height };
  const out = new Uint8Array(p.width * p.height * 4);
  for (let i = 0, j = 0; i < p.width * p.height; i++) {
    out[j++] = p.data[i * p.channels];
    out[j++] = p.data[i * p.channels + (p.channels > 2 ? 1 : 0)];
    out[j++] = p.data[i * p.channels + (p.channels > 2 ? 2 : 0)];
    out[j++] = 255;
  }
  return { data: out, width: p.width, height: p.height };
}

/** 바탕 PNG 하나 + 프레임마다 투명 덧그림 PNG 를 (x, y) 에 얹어 GIF 로 */
export function layeredGif(basePng, overlayPngs, x, y, delay) {
  const base = rgba(basePng);
  const frames = overlayPngs.map((png) => {
    const o = rgba(png);
    const out = new Uint8Array(base.data);
    for (let yy = 0; yy < o.height; yy++) {
      const ty = y + yy;
      if (ty < 0 || ty >= base.height) continue;
      for (let xx = 0; xx < o.width; xx++) {
        const tx = x + xx;
        if (tx < 0 || tx >= base.width) continue;
        const si = (yy * o.width + xx) * 4;
        const a = o.data[si + 3] / 255;
        if (a === 0) continue;
        const di = (ty * base.width + tx) * 4;
        for (let c = 0; c < 3; c++) out[di + c] = Math.round(o.data[si + c] * a + out[di + c] * (1 - a));
      }
    }
    return { data: out, width: base.width, height: base.height };
  });
  return encode(frames, delay);
}

/** pngs: ArrayBuffer[] · delay: 프레임마다 ms */
export function pngsToGif(pngs, delay) {
  return encode(pngs.map(rgba), delay);
}

function encode(frames, delay) {
  const { width, height } = frames[0];
  // 팔레트는 첫 프레임과 가운데 프레임을 합쳐서 고른다 (빛 · 배지 둘레까지)
  const mid = frames[Math.floor(frames.length / 4)];
  const both = new Uint8Array(frames[0].data.length * 2);
  both.set(frames[0].data, 0);
  both.set(mid.data, frames[0].data.length);
  const palette = quantize(both, 256, { format: "rgb565" });
  const gif = GIFEncoder();
  frames.forEach((f, i) => {
    const index = applyPalette(f.data, palette, "rgb565");
    gif.writeFrame(index, width, height, i === 0 ? { palette, delay, repeat: 0 } : { delay });
  });
  gif.finish();
  return gif.bytes();
}

/** 사진 같은 배경 위에 프레임마다 직접 그리는 GIF. 앞 프레임과 같은 점은 비워서 용량을 줄인다 */
export function paintedGif(basePng, count, delay, paint) {
  const base = rgba(basePng);
  const { width, height } = base;
  const frame = (i) => {
    const px = new Uint8Array(base.data);
    paint(px, width, height, i / count);
    return px;
  };
  // 색은 바탕 + 프레임 몇 장에서 고른다
  const picks = [0, 0.35, 0.6, 0.8].map((k) => frame(Math.floor(k * count)));
  const all = new Uint8Array(picks.length * base.data.length);
  picks.forEach((p, i) => all.set(p, i * base.data.length));
  const palette = quantize(all, 255, { format: "rgb565" });
  const clear = palette.length;
  palette.push([0, 0, 0]);
  // 그라데이션이 층지지 않게 고정된 무늬로 색을 살짝 흔든다
  const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const dither = (px) => {
    for (let y = 0, o = 0; y < height; y++) {
      for (let x = 0; x < width; x++, o += 4) {
        const n = (B[(y & 3) * 4 + (x & 3)] / 16 - 0.47) * 9;
        for (let c = 0; c < 3; c++) px[o + c] = Math.min(255, Math.max(0, px[o + c] + n));
      }
    }
    return px;
  };
  const colors = palette.slice(0, clear);
  const gif = GIFEncoder();
  let prev = null;
  for (let i = 0; i < count; i++) {
    const index = applyPalette(dither(frame(i)), colors, "rgb565");
    if (!prev) gif.writeFrame(index, width, height, { palette, delay, repeat: 0 });
    else {
      const diff = new Uint8Array(index.length);
      for (let k = 0; k < index.length; k++) diff[k] = index[k] === prev[k] ? clear : index[k];
      gif.writeFrame(diff, width, height, { delay, transparent: true, transparentIndex: clear, dispose: 1 });
    }
    prev = index;
  }
  gif.finish();
  return gif.bytes();
}
