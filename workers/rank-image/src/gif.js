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
