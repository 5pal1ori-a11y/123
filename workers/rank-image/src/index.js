// DOES 랭킹 이미지 워커 — vendix 가 서비스 바인딩으로 POST {data} 를 보내면 PNG 를 돌려준다
import { ImageResponse, CustomFont, cache } from "@cf-wasm/og/workerd";
import { pixelize, useSiteFont, withScene } from "./theme.js";
import { layeredGif, paintedGif } from "./gif.js";
import { drawInviteEvent, EVENT_H, EVENT_W, inviteEventTree } from "./invite-event.js";
import { toLogCard } from "./cards.js";
import { DOES_MARK } from "./does-mark.js";
import { setMcLogo, boardTree, planPanelTree, planPanelHeight, seasonPassTree, passportTree, coinPanelTree, coinLogTree, coinRestockTree, coinReviewTree, attShopTree, attShopHeight, attResultTree, minePanelTree, mineResultTree, pickaxeCardTree, proxyPanelTree, proxyStatusTree, proxyStatusHeight, shopStatsTree, cardTree, logCardTree, logCardOverlay, LOG_CARD_FRAMES, LOG_CARD_TILE, logCardHeight, profileTree, receiptTree, restockTree, reviewTree, reviewHeight, welcomeTree, chargeTree, purchaseTree, queueTree, rankTree, rankHeight, statusTree, stockTree, stockHeight } from "./render.js";

const fonts = {};
// 사이트(vendix) 워커에 바로 붙는 서비스 바인딩 — doesmc.xyz 를 주소로 부르면 같은 영역 요청이라 522 로 막힌다
let SITE = null;
const SITE_HOST = /^https:\/\/(doesmc\.xyz|([a-z]+\.)?xn--hq1b35z\.com)\//;
function get(url, init) {
  return SITE && SITE_HOST.test(url) ? SITE.fetch(url, init) : fetch(url, init);
}
const FONT_SOURCES = (w) => [
  `https://doesmc.xyz/fonts/Pretendard-${w}.otf`,
  `https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/public/static/Pretendard-${w}.otf`,
];
async function font(w) {
  if (!fonts[w]) {
    const errs = [];
    for (const url of FONT_SOURCES(w)) {
      const r = await get(url).catch((e) => ({ ok: false, status: String(e).slice(0, 60) }));
      if (r.ok) {
        const buf = await r.arrayBuffer();
        // 글꼴 대신 HTML 이 오는 경우 거르기 (OTF 는 "OTTO", TTF 는 00 01 00 00)
        const b = new Uint8Array(buf, 0, 4);
        if (buf.byteLength > 100_000 && (b[0] === 0x4f || b[0] === 0x00)) {
          fonts[w] = buf;
          break;
        }
        errs.push(`bad ${buf.byteLength}`);
      } else errs.push(`${r.status}`);
    }
    if (!fonts[w]) throw new Error(`font ${w} ${errs.join(" / ")}`);
  }
  return fonts[w];
}

let logoUrl = null;

/* ───────── 마크 밤하늘 테마 (모든 이미지 공통) ─────────
 * 배경: 마크 밤 풍경(집 · 나무 · 네더 포탈) · 제목: 픽셀 글꼴(갈무리) · 로고: 잔디 블록
 * 자산을 못 불러오면 예전 모습 그대로 그린다.
 */
const ASSET = "https://doesmc.xyz";
const BG = { wide: [`${ASSET}/brand/mc-bg-wide.jpg`, 1672, 941], tall: [`${ASSET}/brand/mc-bg-tall.jpg`, 1100, 1480] };
const assets = {};
async function asset(key, url) {
  if (assets[key] === undefined || assets[key] === null) assets[key] = await toDataUrl(url);
  return assets[key];
}
/** 도스플랜 · 재고현황은 웹사이트와 같은 글꼴(도현체)로 그리고 잔디 블록 로고를 넣지 않는다 */
const SITE_FONT_KINDS = new Set(["plan_panel", "stock"]);
let siteFont = null;
async function dohyeon() {
  if (siteFont) return siteFont;
  try {
    const r = await get(`${ASSET}/fonts/DoHyeon-Regular.ttf`);
    if (r.ok) siteFont = await r.arrayBuffer();
  } catch {
    /* 없으면 일반 글꼴 */
  }
  return siteFont;
}
let pixelFont = null;
async function galmuri() {
  if (pixelFont) return pixelFont;
  try {
    const r = await get(`${ASSET}/fonts/Galmuri11-Bold.ttf`);
    if (r.ok) pixelFont = await r.arrayBuffer();
  } catch {
    /* 없으면 일반 글꼴 */
  }
  return pixelFont;
}

async function toDataUrl(url, any = false) {
  if (!url || !(any ? /^https:\/\//.test(url) : /^https:\/\/((cdn|media)\.discordapp\.(com|net)|doesmc\.xyz|([a-z]+\.)?xn--hq1b35z\.com)\//.test(url))) return null;
  try {
    const r = await get(url);
    if (!r.ok || Number(r.headers.get("content-length") || 0) > 3_000_000) return null;
    const buf = new Uint8Array(await r.arrayBuffer());
    let s = "";
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return `data:${r.headers.get("content-type") || "image/png"};base64,${btoa(s)}`;
  } catch {
    return null;
  }
}

export default {
  async fetch(request, env, ctx) {
    try {
      return await handle(request, env, ctx);
    } catch (err) {
      console.error("[rank-image]", err && err.stack ? err.stack : err);
      return new Response(`render failed: ${String(err && err.message ? err.message : err).slice(0, 300)}`, { status: 500 });
    }
  },
};

/** 별명의 꾸밈 글자는 보통 글자로, 그림 글자는 뺀다 (글꼴이나 그림을 못 받아 GIF 전체가 깨지는 일이 없게) */
function plainName(v) {
  const t = String(v ?? "").normalize("NFKC").replace(/[\p{Extended_Pictographic}\u200d\ufe0f\u{1f3fb}-\u{1f3ff}\u{1f1e6}-\u{1f1ff}]/gu, "").trim();
  return t.slice(0, 24) || "회원";
}

async function handle(request, env, ctx) {
  SITE = env.SITE ?? null;
  {
    cache.setExecutionContext(ctx);
    if (request.method !== "POST") return new Response("POST only", { status: 405 });
    const body = await request.json().catch(() => null);
    let d = body?.data;
    if (!d || (!["queue", "stock", "status", "purchase_log", "charge_log", "welcome", "review", "restock", "receipt", "profile", "card", "shop_stats", "proxy_panel", "proxy_status", "mine_panel", "mine_result", "pickaxe_card", "att_shop", "att_result", "coin_panel", "coin_log", "coin_restock", "coin_review", "passport", "season_pass", "plan_panel", "board", "log_card"].includes(d.kind) && !Array.isArray(d.rows))) return new Response("bad", { status: 400 });
    if (d.kind === "invite_event") {
      if (!d.rows?.length) return new Response("bad", { status: 400 });
      d.rows = await Promise.all(d.rows.slice(0, 5).map(async (r) => ({ name: plainName(r.name), n: Math.max(0, Number(r.n) || 0), avatar: await toDataUrl(r.avatar) })));
      const [bold, site, bg] = await Promise.all([font("Bold"), dohyeon(), asset("invite-event", `${ASSET}/brand/promo-rank-bg.jpg`)]);
      const base = await (
        await ImageResponse.async(inviteEventTree(d, bg), {
          width: EVENT_W,
          height: EVENT_H,
          fonts: [new CustomFont("Pretendard", () => bold, { weight: 400 }), ...(site ? [new CustomFont("DoHyeon", () => site, { weight: 400 })] : [])],
          emoji: "twemoji",
        })
      ).arrayBuffer();
      return new Response(paintedGif(base, 30, 90, (px, w, h, t) => drawInviteEvent(d, px, w, h, t)), { headers: { "content-type": "image/gif", "cache-control": "public, max-age=86400" } });
    }
    // 모든 종류를 흑백 로그 카드(GIF)로 — 예전 그림은 body.legacy 로만
    if (!body.legacy && d.kind !== "log_card") d = toLogCard(d) ?? d;
    if (d.kind === "log_card" && Array.isArray(d.rows)) d.rows = await Promise.all(d.rows.slice(0, 11).map(async (r) => (r.a ? { ...r, a: await toDataUrl(r.a) } : r)));
    if (["status", "purchase_log", "charge_log", "welcome", "review", "restock", "receipt", "profile", "card", "proxy_status", "mine_result", "att_result", "log_card"].includes(d.kind)) d.avatar = await toDataUrl(d.avatar);
    if (d.kind === "log_card" && d.imgKind === "deco") d.frame = await toDataUrl(d.frame);
    if (["purchase_log", "review", "restock", "receipt", "log_card"].includes(d.kind)) d.img = await toDataUrl(d.img, d.imgKind === "thumb");
    if (d.kind === "log_card") d.brandLogo = DOES_MARK;
    if (["coin_log", "coin_review"].includes(d.kind)) d.avatar = await toDataUrl(d.avatar);
    if (["coin_log", "coin_restock", "coin_review"].includes(d.kind)) d.icon = await toDataUrl(d.icon);
    if (d.kind === "passport") d.skin = await toDataUrl(d.skin);
    if (d.kind === "season_pass") d.av = await toDataUrl(d.av);
    if (d.kind === "coin_panel") d.coins = await Promise.all((d.coins ?? []).slice(0, 4).map(async (c) => ({ sym: String(c.sym ?? "").slice(0, 6), icon: await toDataUrl(c.icon) })));
    if (d.kind === "stock") {
      for (const g of d.groups ?? []) g.items = await Promise.all(g.items.map(async (it) => ({ ...it, img: await toDataUrl(it.img, it.imgKind === "thumb") })));
    }
    else if (["status", "purchase_log", "charge_log", "welcome", "review", "restock", "receipt", "profile", "card", "shop_stats", "proxy_panel", "proxy_status", "mine_panel", "mine_result", "pickaxe_card", "att_shop", "att_result", "coin_panel", "coin_log", "coin_restock", "coin_review", "passport", "season_pass", "plan_panel", "board", "log_card"].includes(d.kind)) {
      /* 위에서 처리 */
    } else if (d.kind === "queue") d.queue = await Promise.all((d.queue ?? []).slice(0, 8).map(async (r) => ({ ...r, avatar: await toDataUrl(r.avatar) })));
    else d.rows = await Promise.all(d.rows.slice(0, 10).map(async (r) => ({ ...r, avatar: await toDataUrl(r.avatar) })));
    // 로고는 잔디 블록 (아직 못 받았으면 예전 DOES 로고로 그리고 다음에 다시 시도)
    const siteKind = SITE_FONT_KINDS.has(d.kind);
    if (siteKind) d.logo = null;
    else if (d.kind !== "log_card") {
      logoUrl ??= await toDataUrl(`${ASSET}/brand/mc-grass.png`);
      d.logo = logoUrl ?? (await toDataUrl("https://doesmc.xyz/emoji/does_logo.png"));
    }
    const [medium, bold, black, pixel] = await Promise.all([font("Medium"), font("Bold"), font("Black"), d.kind === "log_card" ? null : siteKind ? dohyeon() : galmuri()]);
    if (d.kind === "log_card") {
      // 흑백 로그 카드: 프레임마다 그려서 움직이는 GIF 로 (픽셀 글꼴 · 밤 배경 없이)
      const opts = {
        width: 1100,
        height: logCardHeight(d),
        fonts: [
          new CustomFont("Pretendard", () => medium, { weight: 500 }),
          new CustomFont("Pretendard", () => bold, { weight: 700 }),
          new CustomFont("Pretendard", () => black, { weight: 900 }),
        ],
        emoji: "twemoji",
      };
      const base = await (await ImageResponse.async(logCardTree(d), opts)).arrayBuffer();
      const T = LOG_CARD_TILE;
      const overlays = [];
      for (let i = 0; i < LOG_CARD_FRAMES; i++) {
        const r = await ImageResponse.async(logCardOverlay(d, i / LOG_CARD_FRAMES), { ...opts, width: T.size, height: T.size });
        overlays.push(await r.arrayBuffer());
      }
      return new Response(layeredGif(base, overlays, T.x - T.pad, T.y - T.pad, 80), { headers: { "content-type": "image/gif", "cache-control": "public, max-age=86400" } });
    }
    const queue = d.kind === "queue";
    const stock = d.kind === "stock";
    const status = d.kind === "status";
    const plog = d.kind === "purchase_log";
    const clog = d.kind === "charge_log";
    const wel = d.kind === "welcome";
    const rev = d.kind === "review";
    const one = { restock: [restockTree, 420], receipt: [receiptTree, 470], profile: [profileTree, 380], card: [cardTree, 470], shop_stats: [shopStatsTree, 300], proxy_panel: [proxyPanelTree, 340], proxy_status: [proxyStatusTree, proxyStatusHeight(d)], mine_panel: [minePanelTree, 470], mine_result: [mineResultTree, 610], pickaxe_card: [pickaxeCardTree, 560], att_shop: [attShopTree, attShopHeight(d)], att_result: [attResultTree, 420], coin_panel: [coinPanelTree, 400], coin_log: [coinLogTree, 400], coin_restock: [coinRestockTree, 380], coin_review: [coinReviewTree, 420], passport: [passportTree, 560], season_pass: [seasonPassTree, 615], plan_panel: [planPanelTree, planPanelHeight(d)], board: [boardTree, 680] }[d.kind];
    // 목업 스타일 꼬리말(구분선 + 잔디 블록)이 들어가는 이미지는 조금 더 길게
    const FOOTER_KINDS = ["card", "shop_stats", "proxy_panel", "proxy_status", "mine_panel", "mine_result", "pickaxe_card", "att_shop", "att_result", "coin_panel", "coin_log", "coin_restock", "coin_review", "season_pass", "plan_panel", "board"];
    const height = (one ? one[1] : rev ? reviewHeight(d) : wel ? 480 : plog ? 560 : clog ? 420 : status ? 620 : stock ? stockHeight(d) : queue ? (d.queue?.length ? 700 : 590) : rankHeight(d)) + (FOOTER_KINDS.includes(d.kind) ? 28 : 0);
    setMcLogo(d.logo);
    let tree = one ? one[0](d) : rev ? reviewTree(d) : wel ? welcomeTree(d) : clog ? chargeTree(d) : plog ? purchaseTree(d) : status ? statusTree(d) : stock ? stockTree(d) : queue ? queueTree(d) : rankTree(d);
    if (pixel) (siteKind ? useSiteFont : pixelize)(tree);
    const tall = height / 1100 > 0.95;
    const bgSpec = tall ? BG.tall : BG.wide;
    const bgData = await asset(tall ? "tall" : "wide", bgSpec[0]);
    tree = withScene(tree, 1100, height, bgData ? [bgData, bgSpec[1], bgSpec[2]] : null);
    return ImageResponse.async(tree, {
      width: 1100,
      height,
      fonts: [
        new CustomFont("Pretendard", () => medium, { weight: 500 }),
        new CustomFont("Pretendard", () => bold, { weight: 700 }),
        new CustomFont("Pretendard", () => black, { weight: 900 }),
        ...(pixel ? (siteKind ? [500, 700, 900].map((weight) => new CustomFont("DoHyeon", () => pixel, { weight })) : [new CustomFont("Galmuri", () => pixel, { weight: 700 })]) : []),
      ],
      emoji: "twemoji",
      headers: { "cache-control": "public, max-age=86400" },
    });
  }
}
