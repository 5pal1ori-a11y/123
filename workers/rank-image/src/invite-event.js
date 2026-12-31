// 초대 이벤트 순위 GIF — 비단 물결 배경, 상위 5명 막대, 휴대폰 화면 속 1위, 터지는 불꽃
const h = (type, style, ...children) => {
  const kids = children.flat().filter((c) => c !== null && c !== false && c !== undefined);
  return { type, props: { style: { display: "flex", ...style }, children: kids.length === 1 && typeof kids[0] === "string" ? kids[0] : kids } };
};
const img = (src, style) => ({ type: "img", props: { src, style } });
const F = { fontFamily: "DoHyeon, Pretendard" };

export const EVENT_W = 1000;
export const EVENT_H = 400;
const ROW_Y = 122;
const ROW_H = 51;
const BAR_X = 318;
const BAR_W = 210;
const BAR_H = 14;
const barW = (d, i) => Math.max(BAR_H, Math.round((d.rows[i].n / Math.max(1, d.rows[0].n)) * BAR_W));

const TROPHY = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M14 12H6v6c0 8 5 13 12 14M50 12h8v6c0 8-5 13-12 14" fill="none" stroke="#e5a100" stroke-width="5"/><path d="M14 6h36v18c0 11-7 18-18 18S14 35 14 24z" fill="#ffc42e"/><path d="M20 6h7v32c-5-3-7-8-7-14z" fill="#ffdc7a"/><path d="M28 41h8v9h-8z" fill="#e5a100"/><path d="M18 50h28v8H18z" fill="#6a4ff0"/></svg>')}`;

function face(src, size, name) {
  return src
    ? img(src, { width: size, height: size, borderRadius: size })
    : h("div", { width: size, height: size, borderRadius: size, background: "#6a4ff0", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: size * 0.5, ...F }, [...String(name || "?")][0]);
}

export function inviteEventTree(d, bg) {
  const top = d.rows[0];
  const RANK = ["#ffc42e", "#d5dbe8", "#e39a62"];
  return h(
    "div",
    { width: EVENT_W, height: EVENT_H, display: "flex", position: "relative", overflow: "hidden", background: "#120a3a", color: "#fff", ...F },
    bg ? img(bg, { position: "absolute", left: 0, top: 0, width: EVENT_W, height: EVENT_H }) : null,
    h("div", { position: "absolute", left: 54, top: 36, fontSize: 60, display: "flex" }, "초대 이벤트"),
    ...d.rows.map((r, i) =>
      h(
        "div",
        { position: "absolute", left: 54, top: ROW_Y + i * ROW_H, width: 560, height: ROW_H, display: "flex", alignItems: "center" },
        h("div", { width: 34, fontSize: 28, color: RANK[i] ?? "#b9b2e6", display: "flex" }, String(i + 1)),
        face(r.avatar, 36, r.name),
        h("div", { position: "absolute", left: 82, top: 0, height: ROW_H, width: 172, display: "flex", alignItems: "center" }, h("div", { width: 172, fontSize: 25, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", display: "block" }, r.name)),
        h("div", { position: "absolute", left: BAR_X - 54, top: (ROW_H - BAR_H) / 2, width: BAR_W, height: BAR_H, borderRadius: BAR_H, background: "rgba(255,255,255,.14)", display: "flex" }, h("div", { width: barW(d, i), height: BAR_H, borderRadius: BAR_H, background: i === 0 ? "#ffffff" : "#a994ff" })),
        h("div", { position: "absolute", left: BAR_X - 54 + BAR_W + 14, top: 0, height: ROW_H, display: "flex", alignItems: "center", fontSize: 25 }, `${r.n}명`),
      ),
    ),
    h(
      "div",
      { position: "absolute", left: 677, top: 43, width: 250, height: 542, display: "flex", flexDirection: "column", alignItems: "center", transform: "rotate(6deg)", color: "#14141a" },
      h("div", { marginTop: 58, fontSize: 24, color: "#6a4ff0", display: "flex" }, d.ended ? "최종 1위" : "지금 1위"),
      img(TROPHY, { width: 118, height: 118, marginTop: 14 }),
      h("div", { marginTop: 14, width: 214, fontSize: 28, display: "flex", justifyContent: "center" }, h("div", { maxWidth: 214, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", display: "block" }, top.name)),
      h("div", { marginTop: 4, fontSize: 40, color: "#6a4ff0", display: "flex" }, `${top.n}명`),
    ),
  );
}

/* 불꽃: [가로, 세로, 시작(0~1), 크기, 색] */
const BURSTS = [
  [430, 66, 0.0, 74, [255, 208, 92]],
  [618, 96, 0.3, 84, [255, 150, 214]],
  [520, 92, 0.55, 80, [132, 218, 255]],
  [566, 52, 0.72, 58, [190, 170, 255]],
];

/** 프레임 하나를 바탕 위에 그린다. px = RGBA, t = 0~1 (한 바퀴) */
export function drawInviteEvent(d, px, W, H, t) {
  const dot = (x, y, r, c, a) => {
    for (let yy = Math.max(0, Math.floor(y - r)); yy <= Math.min(H - 1, Math.ceil(y + r)); yy++) {
      for (let xx = Math.max(0, Math.floor(x - r)); xx <= Math.min(W - 1, Math.ceil(x + r)); xx++) {
        const k = Math.min(1, Math.max(0, r - Math.hypot(xx - x, yy - y))) * a;
        if (k <= 0) continue;
        const o = (yy * W + xx) * 4;
        for (let i = 0; i < 3; i++) px[o + i] = Math.round(px[o + i] * (1 - k) + c[i] * k);
      }
    }
  };
  for (const [cx, cy, at, size, col] of BURSTS) {
    const p = ((t - at + 1) % 1) / 0.42;
    if (p >= 1) continue;
    const e = 1 - Math.pow(1 - p, 3);
    for (let i = 0; i < 26; i++) {
      const ring = i % 2 ? 1 : 0.62;
      const a = (i / 26) * Math.PI * 2;
      const x = cx + Math.cos(a) * size * ring * e;
      const y = cy + Math.sin(a) * size * ring * e + p * p * 16;
      dot(x, y, 3.6 * (1 - p * 0.6), i % 3 ? col : [255, 255, 255], Math.min(1, (1 - p) * 1.7));
    }
  }
  // 막대 위로 지나가는 빛
  d.rows.forEach((_, i) => {
    const w = barW(d, i);
    const sx = BAR_X + ((t * 2 + 1 - i * 0.08) % 1) * (BAR_W + 80) - 40;
    const y0 = ROW_Y + i * ROW_H + Math.round((ROW_H - BAR_H) / 2);
    for (let yy = y0; yy < y0 + BAR_H; yy++) {
      for (let xx = BAR_X + 5; xx < BAR_X + w - 5; xx++) {
        const k = Math.max(0, 1 - Math.abs(xx - sx) / 26) * 0.8;
        if (!k) continue;
        const o = (yy * W + xx) * 4;
        const c = i === 0 ? [255, 214, 110] : [255, 255, 255];
        for (let j = 0; j < 3; j++) px[o + j] = Math.round(px[o + j] * (1 - k) + c[j] * k);
      }
    }
  });
}
