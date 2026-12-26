"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import type { DecoItem } from "@/lib/deco-shop";
import { shopHeaders } from "@/lib/shop-client";
import { formatKRW } from "@/lib/utils";

/** 프로필 사진에서 많이 쓰인 색 3개 (브라우저 안에서만 계산한다) */
async function avatarColors(url: string): Promise<string[] | null> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = url;
  try {
    await img.decode();
    const c = document.createElement("canvas");
    c.width = c.height = 48;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, 48, 48);
    const d = ctx.getImageData(0, 0, 48, 48).data;
    const bins = new Map<number, { n: number; r: number; g: number; b: number }>();
    for (let y = 0; y < 48; y++)
      for (let x = 0; x < 48; x++) {
        if ((x - 23.5) ** 2 + (y - 23.5) ** 2 > 576) continue; // 동그랗게 보이는 부분만
        const i = (y * 48 + x) * 4;
        if (d[i + 3]! < 140) continue;
        const [r, g, b] = [d[i]!, d[i + 1]!, d[i + 2]!];
        // 색이 뚜렷할수록 조금 더 센다
        const w = 1 + (Math.max(r, g, b) - Math.min(r, g, b)) / 90;
        const k = ((r >> 6) << 4) | ((g >> 6) << 2) | (b >> 6);
        const e = bins.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
        e.n += w;
        e.r += r * w;
        e.g += g * w;
        e.b += b * w;
        bins.set(k, e);
      }
    const top = [...bins.values()].sort((a, b) => b.n - a.n).slice(0, 3);
    const hex = (v: number) => Math.round(v).toString(16).padStart(2, "0");
    return top.length ? top.map((e) => hex(e.r / e.n) + hex(e.g / e.n) + hex(e.b / e.n)) : null;
  } catch {
    return null;
  }
}

/** 내 프로필에 어울리는 장식 — 프로필 사진 색과 가까운 장식을 사진 위에 얹어 보여 준다 */
export function DecoMatch({ shopSlug, avatar, onPick }: { shopSlug: string; avatar: string; onPick: (it: DecoItem) => void }) {
  const [colors, setColors] = useState<string[] | null>(null);
  const [items, setItems] = useState<DecoItem[]>([]);
  const [page, setPage] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "off">("loading");

  useEffect(() => {
    let alive = true;
    void avatarColors(avatar).then((c) => {
      if (!alive) return;
      if (c) setColors(c);
      else setState("off");
    });
    return () => {
      alive = false;
    };
  }, [avatar]);

  const load = useCallback(
    async (p: number) => {
      if (!colors) return;
      setState("loading");
      try {
        const res = await fetch(`/api/deco?match=${colors.join(",")}&page=${p}`, { credentials: "include", headers: shopHeaders(shopSlug, false) });
        const data = (await res.json()) as { items?: DecoItem[] };
        if (!res.ok || !data.items?.length) throw new Error();
        setItems(data.items);
        setPage(p);
        setState("ready");
      } catch {
        setState((s) => (s === "loading" && p > 0 ? "ready" : "off"));
      }
    },
    [colors, shopSlug],
  );
  useEffect(() => void load(0), [load]);

  if (state === "off") return null;
  return (
    <section className="dm-box" aria-label="내 프로필에 어울리는 장식">
      <header>
        <div>
          <h2>내 프로필에 어울리는 장식</h2>
          <p>
            프로필 사진 색으로 골랐어요
            {colors?.map((c) => <i key={c} style={{ background: `#${c}` }} aria-hidden />)}
          </p>
        </div>
        <button type="button" onClick={() => void load((page + 1) % 5)} disabled={state === "loading"}>
          {state === "loading" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <RefreshCw className="size-4" aria-hidden />}
          다른 추천
        </button>
      </header>
      <ul>
        {items.length
          ? items.map((it) => (
              <li key={it.sku}>
                <button type="button" onClick={() => onPick(it)}>
                  <DecoOnAvatar avatar={avatar} image={it.image} />
                  <b>{it.name}</b>
                  <strong>{formatKRW(it.price)}</strong>
                </button>
              </li>
            ))
          : Array.from({ length: 8 }, (_, i) => <li key={i} className="dm-skel" />)}
      </ul>
    </section>
  );
}

/** 프로필 사진 위에 장식을 얹은 모습 (디스코드와 같은 비율) */
export function DecoOnAvatar({ avatar, image }: { avatar: string; image: string | null }) {
  return (
    <span className="dm-face">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={avatar} alt="" className="is-me" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {image ? <img src={image} alt="" loading="lazy" className="is-deco" /> : null}
    </span>
  );
}
