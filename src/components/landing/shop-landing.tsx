"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight, BadgeCheck, Check, ChevronDown, Crown, Gift, KeyRound, Landmark, Mountain, Package, Receipt,
  Search, ShieldCheck, Star, Store, Timer, TreePine, Users, Wallet,
} from "lucide-react";
import { useShopUser } from "@/components/shop/user-context";
import { VendixLogo } from "@/components/ui/vendix-logo";
import type { LandingData } from "@/lib/landing-data";
import { shopHeaders } from "@/lib/shop-client";
import { shopPath, useShopBase } from "@/lib/shop-nav";
import type { LandingScene } from "./landing-scene";
import "./shop-landing.css";

const won = (n: number) => `${Math.round(n).toLocaleString("ko-KR")}원`;
const art = (name: string) => `/brand/landing/${name}.png`;
const rv = (i: number) => ({ "data-rv": "", style: { "--i": i } as CSSProperties });

type Deco = { sku: string; name: string; price: number; image: string | null };
type Review = { id: string; displayName: string; rating: number | null; body: string; product: string | null; createdAt: string };

/** 후기 작성자 이름은 앞 두 글자만 보여 준다 */
const mask = (name: string) => {
  const c = [...name];
  return c.slice(0, Math.min(2, Math.max(1, c.length - 1))).join("") + "***";
};

const STEPS = [
  { icon: Wallet, title: "충전", body: "계좌이체, 문화상품권, 코인 중 편한 방법으로 포인트를 충전해요" },
  { icon: Search, title: "고르기", body: "닉네임과 망토, 서버 밴 여부까지 보고 마음에 드는 걸 골라요" },
  { icon: Receipt, title: "결제", body: "가격을 확인하고 누르면 포인트로 바로 결제돼요" },
  { icon: KeyRound, title: "받기", body: "내역과 도스봇 디엠으로 받고, 계정확인에서 바로 적용해요" },
];

const SAFE = [
  { icon: ShieldCheck, title: "계정 30일 보증", body: "마인크래프트 계정은 구매 후 30일 동안 보증돼요. 남은 기간은 계정 여권에서 볼 수 있어요." },
  { icon: Timer, title: "인증 코드는 여기서", body: "시크릿 키를 넣으면 30초마다 바뀌는 6자리 코드를 상점에서 바로 볼 수 있어요." },
  { icon: Receipt, title: "받은 코드는 그대로", body: "구매한 코드는 이용 내역에 남아 있어서 언제든 다시 보고 복사할 수 있어요." },
  { icon: Star, title: "디스코드 후기 그대로", body: "디스코드 후기 채널에 올라온 글을 상점에서도 똑같이 볼 수 있어요." },
];

const PLAY = [
  { icon: Users, title: "메인 광장", body: "다른 사람들과 채팅하고 미니게임과 결투를 해요", href: "/main" },
  { icon: Mountain, title: "야생 서버", body: "모두가 같은 월드에서 캐고, 짓고, 살아남아요", href: "/wild" },
  { icon: TreePine, title: "내 섬", body: "블록을 모아 섬을 꾸미고 친구를 초대해요", href: "/dashboard?tab=island" },
];

/** 별 대신 네모난 픽셀이 반짝이는 밤하늘 */
function PixelSky() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const PX = 3;
    let w = 0;
    let h = 0;
    let stars: { x: number; y: number; s: number; p: number; v: number }[] = [];
    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        const a = still ? 0.5 : 0.5 + 0.5 * Math.sin(t * s.v + s.p);
        ctx.globalAlpha = 0.15 + a * 0.7;
        ctx.fillStyle = s.s > 1 ? "#d6ccff" : "#fff";
        ctx.fillRect(s.x, s.y, 1, 1);
        if (s.s > 1 && a > 0.75) {
          ctx.globalAlpha = 0.35;
          ctx.fillRect(s.x - 1, s.y, 3, 1);
          ctx.fillRect(s.x, s.y - 1, 1, 3);
        }
      }
    };
    const size = () => {
      w = cv.width = Math.ceil(innerWidth / PX);
      h = cv.height = Math.ceil(innerHeight / PX);
      let seed = 7;
      const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      stars = Array.from({ length: Math.min(150, Math.round((w * h) / 900)) }, () => ({
        x: Math.floor(r() * w), y: Math.floor(r() * h), s: r() > 0.86 ? 2 : 1, p: r() * 6.28, v: 0.5 + r() * 1.4,
      }));
      draw(0);
    };
    size();
    addEventListener("resize", size);
    const id = still ? 0 : window.setInterval(() => !document.hidden && draw(performance.now() / 1000), 90);
    return () => {
      removeEventListener("resize", size);
      clearInterval(id);
    };
  }, []);
  return <canvas ref={ref} className="ld-sky" aria-hidden />;
}

function BotMsg({ time, children }: { time: string; children: ReactNode }) {
  return (
    <div className="ld-msg">
      <span className="ld-msg-av">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={art("dos")} alt="" />
      </span>
      <div className="ld-msg-main">
        <p className="ld-msg-who"><b>도스봇</b><i>앱</i><time>{time}</time></p>
        <div className="ld-embed">{children}</div>
      </div>
    </div>
  );
}

/** 끌어서 돌릴 수 있는 디스코드 카드 묶음 */
function HeroStage({ sample }: { sample: LandingData["sample"] }) {
  const rig = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const turn = (y: number, x: number) => {
    rig.current?.style.setProperty("--ry", `${y}deg`);
    rig.current?.style.setProperty("--rx", `${x}deg`);
  };
  const end = () => {
    drag.current = null;
    rig.current?.classList.remove("is-drag");
    turn(-14, 8);
  };
  useEffect(() => {
    if (!matchMedia("(pointer: fine)").matches) return;
    const move = (e: PointerEvent) => {
      if (!drag.current) turn(-14 + (e.clientX / innerWidth - 0.5) * 9, 8 - (e.clientY / innerHeight - 0.5) * 6);
    };
    addEventListener("pointermove", move, { passive: true });
    return () => removeEventListener("pointermove", move);
  }, []);
  return (
    <div className="ld-stage" aria-hidden>
      <div className="ld-glow" />
      <div
        ref={rig}
        className="ld-rig"
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.classList.add("is-drag");
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => drag.current && turn(-14 + (e.clientX - drag.current.x) * 0.15, 8 - (e.clientY - drag.current.y) * 0.12)}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <div className="ld-card3 ld-c1">
          <BotMsg time="오늘 오후 9:41">
            <span className="ld-banner" />
            <h4>DOES 상점</h4>
            <p>마크 계정부터 망토, 니트로, 프로필 장식까지 골라 보세요.</p>
            <div className="ld-dbtns"><span className="is-main"><Store />구매하기</span><span><Wallet />충전</span><span><Receipt />내역</span></div>
          </BotMsg>
        </div>
        {sample ? (
          <div className="ld-card3 ld-c2 ld-bill">
            <p className="ld-bill-top"><Check />구매가 완료됐어요</p>
            <div className="ld-bill-item">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={art(sample.icon)} alt="" />
              <div><b>{sample.name}</b><small>{sample.kind}</small></div>
            </div>
            <p className="ld-bill-row"><span>지급</span><b>내역과 디엠</b></p>
            <p className="ld-bill-total"><span>결제 금액</span><strong>{won(sample.price)}</strong></p>
          </div>
        ) : null}
        <div className="ld-card3 ld-c3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={art("chest")} alt="" />
          <div><b>코드가 도착했어요</b><small>계정확인에서 바로 적용하세요</small></div>
        </div>
      </div>
    </div>
  );
}

/** 네 단계를 차례로 보여 주는 디스코드 화면. 단계를 누르면 자동 진행이 멈춘다. */
function Flow({ active, sample }: { active: boolean; sample: LandingData["sample"] }) {
  const [step, setStep] = useState(0);
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (!active || !auto || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setTimeout(() => setStep((s) => (s + 1) % STEPS.length), 3400);
    return () => clearTimeout(id);
  }, [active, auto, step]);
  const name = sample?.name ?? "마인크래프트 계정";
  const price = sample ? won(sample.price) : "";
  const scenes = [
    <BotMsg key="0" time="나만 볼 수 있어요">
      <h4>포인트 충전</h4>
      <div className="ld-field"><label>충전 방법</label><span>계좌이체<ChevronDown /></span></div>
      <div className="ld-field"><label>충전 금액</label><span className="is-focus">10,000<i className="ld-caret" /></span></div>
      <div className="ld-dbtns"><span className="is-main"><Landmark />충전 신청</span></div>
    </BotMsg>,
    <BotMsg key="1" time="나만 볼 수 있어요">
      <h4>{name}</h4>
      <ul className="ld-facts">
        <li><span>보유 망토</span><b>상세에서 확인</b></li><li><span>하이픽셀</span><b>점검 결과 표시</b></li><li><span>보증</span><b>30일</b></li>
      </ul>
      <div className="ld-dbtns"><span className="is-main"><Search />자세히 보기</span><span>다른 계정</span></div>
    </BotMsg>,
    <BotMsg key="2" time="나만 볼 수 있어요">
      <h4>결제 전에 확인해 주세요</h4>
      <p className="ld-bill-row"><span>상품</span><b>{name}</b></p>
      {price ? <p className="ld-bill-total"><span>결제 금액</span><strong>{price}</strong></p> : null}
      <div className="ld-dbtns"><span className="is-ok"><Check />구매하기</span><span>취소</span></div>
    </BotMsg>,
    <BotMsg key="3" time="다이렉트 메시지">
      <h4>구매한 상품이 도착했어요</h4>
      <p>받은 코드를 계정확인에 넣으면 계정 정보와 인증 코드를 볼 수 있어요.</p>
      <div className="ld-code"><KeyRound /><code>••••-••••-••••-••••</code></div>
      <div className="ld-dbtns"><span className="is-main"><BadgeCheck />계정확인</span><span><Star />후기 쓰기</span></div>
    </BotMsg>,
  ];
  return (
    <div className="ld-flow">
      <div className="ld-steps">
        {STEPS.map(({ icon: Icon, title, body }, i) => (
          <button
            key={title}
            type="button"
            aria-pressed={i === step}
            className={`ld-step ${i === step ? "is-on" : ""} ${active && auto && i === step ? "is-run" : ""}`}
            onClick={() => { setAuto(false); setStep(i); }}
          >
            <span className="ld-step-ic"><Icon /></span>
            <span><b>{title}</b><small>{body}</small></span>
          </button>
        ))}
      </div>
      <div className="ld-dc" aria-hidden>
        <p className="ld-dc-top"><span>{step === 3 ? "@" : "#"}</span>{step === 3 ? "도스봇" : "구매하기"}</p>
        <div className="ld-dc-body">
          {scenes.map((s, i) => <div key={i} className={`ld-scene ${i === step ? "is-on" : ""}`}>{s}</div>)}
        </div>
      </div>
    </div>
  );
}

/** 놀거리 배경: 야생 월드 생성기로 만든 실제 지형. 이 화면에 왔을 때만 켠다. */
function WorldView({ active }: { active: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const el = host.current;
    if (!active || !el) return;
    let scene: LandingScene | null = null;
    let gone = false;
    import("./landing-scene")
      .then(({ LandingScene: Scene }) => {
        if (gone) return;
        try {
          scene = new Scene(el, () => setReady(true));
        } catch (err) {
          console.error("[landing] webgl init failed", err);
        }
      })
      .catch(() => {});
    return () => {
      gone = true;
      setReady(false);
      scene?.dispose();
    };
  }, [active]);
  return <div className={`ld-world ${ready ? "is-ready" : ""}`} aria-hidden><div ref={host} /></div>;
}

function Head({ title, em, lead, center }: { title: string; em: string; lead?: string; center?: boolean }) {
  return (
    <div className={`ld-head ${center ? "is-center" : ""}`}>
      <h2 {...rv(0)}>{title} <em>{em}</em></h2>
      {lead ? <p {...rv(1)}>{lead}</p> : null}
    </div>
  );
}

export function ShopLanding({ shopName, shopSlug, data }: { shopName: string; shopSlug: string; data: LandingData }) {
  const { user } = useShopUser();
  const base = useShopBase();
  const to = useCallback((path: string) => shopPath(base, path), [base]);
  const [deco, setDeco] = useState<{ items: Deco[]; total: number } | null>(null);
  const [reviews, setReviews] = useState<{ items: Review[]; total: number } | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    const get = (url: string) => fetch(url, { headers: shopHeaders(shopSlug, false) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (data.decoOpen) {
      void get("/api/deco?category=deco").then((d) => {
        const items = ((d?.items ?? []) as Deco[]).filter((i) => i.image).slice(0, 12);
        if (items.length) setDeco({ items, total: d.total });
      });
    }
    void get("/api/reviews/feed?limit=30").then((d) => {
      const items = ((d?.items ?? []) as Review[]).filter((r) => r.body.length >= 4 && (!r.rating || r.rating >= 1)).slice(0, 16);
      if (items.length) setReviews({ items, total: d.total });
    });
  }, [shopSlug, data.decoOpen]);

  /* ── 한 화면씩 넘기기 (넓은 화면 + 마우스). 휴대폰에서는 보통 스크롤 ── */
  const root = useRef<HTMLDivElement>(null);
  const [deck, setDeck] = useState(false);
  const [cur, setCur] = useState(0);
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set(["hero"]));
  const lock = useRef(0);

  const ids = ["hero", "flow", data.goods.length ? "goods" : "", deco ? "deco" : "", data.tiers.length ? "tiers" : "", "safe", "play", reviews ? "reviews" : "", "faq"].filter(Boolean);
  const names: Record<string, string> = { hero: "처음", flow: "구매 방법", goods: "상품", deco: "프로필 장식", tiers: "등급 할인", safe: "보증", play: "놀거리", reviews: "후기", faq: "자주 묻는 질문" };
  const idKey = ids.join();
  const curId = ids[Math.min(cur, ids.length - 1)]!;
  const curIdRef = useRef(curId);
  curIdRef.current = curId;

  // 뒤늦게 섹션이 끼어들어도 보고 있던 화면을 유지한다
  const prevKey = useRef(idKey);
  const prevId = useRef(curId);
  useEffect(() => {
    if (prevKey.current !== idKey) {
      prevKey.current = idKey;
      const i = idKey.split(",").indexOf(prevId.current);
      if (i >= 0) setCur(i);
    } else prevId.current = curId;
  }, [idKey, curId]);

  useEffect(() => {
    const mq = matchMedia("(min-width: 1001px) and (min-height: 620px) and (pointer: fine)");
    const on = () => setDeck(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const go = useCallback((i: number, fromEnd = false) => {
    const list = idKey.split(",");
    const n = Math.max(0, Math.min(list.length - 1, i));
    const el = document.getElementById(`ld-${list[n]}`);
    if (!el) return;
    if (deck) {
      el.scrollTop = fromEnd ? el.scrollHeight : 0;
      prevId.current = list[n]!;
      lock.current = performance.now() + 800;
      setCur(n);
      setSeen((s) => (s.has(list[n]!) ? s : new Set(s).add(list[n]!)));
    } else el.scrollIntoView({ behavior: "smooth" });
  }, [deck, idKey]);

  useEffect(() => {
    const el = root.current;
    if (!el || !deck) return;
    let acc = 0;
    let last = 0;
    const atEdge = (d: number) => {
      const s = document.getElementById(`ld-${curIdRef.current}`);
      return !s || (d > 0 ? s.scrollTop + s.clientHeight >= s.scrollHeight - 2 : s.scrollTop <= 2);
    };
    const step = (d: number) => go(idKey.split(",").indexOf(curIdRef.current) + d, d < 0);
    const wheel = (e: WheelEvent) => {
      const d = Math.sign(e.deltaY);
      if (!d || e.ctrlKey) return;
      const now = performance.now();
      if (now >= lock.current && !atEdge(d)) { acc = 0; return; }
      e.preventDefault();
      if (now < lock.current) { acc = 0; return; }
      if (now - last > 260 || Math.sign(acc) !== d) acc = 0;
      last = now;
      acc += e.deltaY;
      if (Math.abs(acc) > 80) { acc = 0; step(d); }
    };
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select, [role=dialog]")) return;
      const onControl = (e.target as HTMLElement).closest("a, button");
      const d = e.key === "ArrowDown" || e.key === "PageDown" || (e.key === " " && !onControl) ? 1 : e.key === "ArrowUp" || e.key === "PageUp" ? -1 : 0;
      if (!d || !atEdge(d)) return;
      e.preventDefault();
      if (performance.now() >= lock.current) step(d);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    addEventListener("keydown", key);
    return () => {
      el.removeEventListener("wheel", wheel);
      removeEventListener("keydown", key);
    };
  }, [deck, go, idKey]);

  // 보통 스크롤일 때: 보이는 섹션을 켠다
  useEffect(() => {
    if (deck) return;
    const list = idKey.split(",");
    const io = new IntersectionObserver((es) => {
      for (const e of es) {
        if (!e.isIntersecting) continue;
        const id = e.target.id.slice(3);
        setSeen((s) => (s.has(id) ? s : new Set(s).add(id)));
        setCur(list.indexOf(id));
      }
    }, { root: root.current, rootMargin: "-35% 0px -45% 0px" });
    for (const id of list) {
      const el = document.getElementById(`ld-${id}`);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, [deck, idKey]);

  const slide = (id: string, body: ReactNode, wide = false) => (
    <section
      key={id}
      id={`ld-${id}`}
      aria-label={names[id]}
      inert={deck && curId !== id}
      className={`ld-slide ld-s-${id} ${curId === id ? "is-on" : ""} ${seen.has(id) ? "is-in" : ""}`}
    >
      <div className={wide ? "ld-wide" : "ld-wrap"}>{body}</div>
    </section>
  );

  const start = user ? "/dashboard" : "/dashboard?tab=products";
  const loop = reviews ? Array.from({ length: Math.ceil(8 / reviews.items.length) }, () => reviews.items).flat() : [];

  return (
    <div ref={root} className={`ld ${deck ? "is-deck" : ""}`}>
      <PixelSky />
      <div className="ld-street" aria-hidden data-on={curId === "hero" ? "" : undefined} />

      <header className={`ld-top ${cur > 0 ? "is-solid" : ""}`}>
        <div>
          <button type="button" className="ld-brand" onClick={() => go(0)} aria-label="맨 처음으로">
            <VendixLogo size={30} priority /><span>{shopName}</span>
          </button>
          <nav>
            {["flow", "goods", "deco", "play", "reviews"].filter((id) => ids.includes(id)).map((id) => (
              <button key={id} type="button" className={curId === id ? "is-on" : ""} onClick={() => go(ids.indexOf(id))}>{names[id]}</button>
            ))}
          </nav>
          {user ? (
            <Link href={to("/dashboard")} className="ld-btn is-main is-sm">내 상점</Link>
          ) : (
            <Link href={to("/dashboard")} className="ld-btn is-main is-sm">로그인</Link>
          )}
        </div>
      </header>

      {slide("hero", (
        <div className="ld-hero">
          <div className="ld-hero-copy">
            {data.adventOpen ? (
              <Link href={to("/dashboard?tab=advent")} className="ld-ribbon" {...rv(0)}>
                <Gift />크리스마스 대림절 달력 열러 가기<ArrowRight />
              </Link>
            ) : null}
            <h1 {...rv(1)}>마크 계정부터<br /><em>프로필 장식까지</em></h1>
            <p {...rv(2)}>자동 지급 상품은 결제하자마자 받아요. 웹과 디스코드 중 편한 곳에서 사세요.</p>
            <div className="ld-cta" {...rv(3)}>
              <Link href={to(start)} className="ld-btn is-main"><Store />상점 들어가기</Link>
              <button type="button" className="ld-btn" onClick={() => go(1)}>구매 방법 보기</button>
            </div>
          </div>
          <HeroStage sample={data.sample} />
        </div>
      ))}

      {slide("flow", <><Head title="처음이어도" em="네 단계면 끝나요" /><div {...rv(2)}><Flow active={curId === "flow"} sample={data.sample} /></div></>)}

      {data.goods.length ? slide("goods", (
        <>
          <Head title="지금" em="살 수 있는 것들" lead="재고가 있는 상품만 보여 드려요." />
          <div className="ld-goods">
            {data.goods.map((g, i) => (
              <Link key={g.key} href={to(g.href)} className={`ld-good ${i === 0 ? "is-big" : ""}`} {...rv(i + 1)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={art(g.icon)} alt="" />
                <b>{g.name}</b>
                <span>{g.desc}</span>
                <p><strong>{won(g.from)}</strong>{g.count > 1 ? "부터" : ""}{g.count > 1 ? <small>{g.count.toLocaleString("ko-KR")}개</small> : null}</p>
              </Link>
            ))}
          </div>
        </>
      )) : null}

      {deco ? slide("deco", (
        <>
          <Head center title="내 프로필에" em="바로 입혀 보세요" lead={`디스코드 장식 ${deco.total.toLocaleString("ko-KR")}개를 이름으로 찾을 수 있어요.`} />
          <div className="ld-picks">
            {deco.items.map((d, i) => (
              <Link key={d.sku} href={to("/dashboard?tab=deco")} className="ld-pick" {...rv((i % 6) + 1)}>
                <span className="ld-av">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="ld-av-face" src={art("acc")} alt="" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="ld-av-deco" src={d.image!} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.hidden = true; }} />
                </span>
                <b>{d.name}</b><strong>{won(d.price)}</strong>
              </Link>
            ))}
          </div>
          <div className="ld-more" {...rv(5)}><Link href={to("/dashboard?tab=deco")} className="ld-btn is-main"><Search />장식 검색하기</Link></div>
        </>
      )) : null}

      {data.tiers.length ? slide("tiers", (
        <>
          <Head center title="충전할수록" em="더 싸게 사요" lead="누적 충전 금액에 따라 등급이 오르고, 할인은 결제할 때 자동으로 적용돼요." />
          <div className="ld-tiers" style={{ "--n": data.tiers.length } as CSSProperties}>
            {data.tiers.map((t, i) => (
              <div key={t.name} className={`ld-tier ${i === data.tiers.length - 1 ? "is-top" : ""}`} {...rv(i + 1)}>
                <div style={{ "--h": (i + 1) / data.tiers.length } as CSSProperties}>
                  {i === data.tiers.length - 1 ? <Crown /> : null}
                  <strong>{t.percent}%</strong>
                </div>
                <b>{t.name}</b>
                <small>{t.min ? `${won(t.min)} 이상` : "처음부터"}</small>
              </div>
            ))}
          </div>
        </>
      )) : null}

      {slide("safe", (
        <>
          <Head title="사고 나서도" em="걱정 없게" />
          <div className="ld-safe">
            {SAFE.map(({ icon: Icon, title, body }, i) => (
              <div key={title} {...rv(i + 1)}><Icon /><div><b>{title}</b><p>{body}</p></div></div>
            ))}
          </div>
        </>
      ))}

      {slide("play", (
        <>
          <WorldView active={curId === "play"} />
          <div className="ld-play">
            <Head title="안 사도 괜찮아요," em="놀다 가세요" lead="설치 없이 브라우저에서 바로 들어가는 마인크래프트 월드가 있어요." />
            <div className="ld-plays">
              {PLAY.map(({ icon: Icon, title, body, href }, i) => (
                <Link key={title} href={to(href)} {...rv(i + 2)}><Icon /><span><b>{title}</b><small>{body}</small></span><ArrowRight /></Link>
              ))}
            </div>
          </div>
        </>
      ))}

      {reviews ? slide("reviews", (
        <>
          <Head center title="먼저 산 사람들의" em={`후기 ${reviews.total.toLocaleString("ko-KR")}개`} />
          <div className="ld-rail" {...rv(2)}>
            <div className="ld-track" style={{ animationDuration: `${loop.length * 6}s` }}>
              {[...loop, ...loop].map((r, i) => (
                <article key={`${r.id}-${i}`} aria-hidden={i >= reviews.items.length}>
                  <header><b>{mask(r.displayName)}</b><time>{new Date(r.createdAt).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" })}</time></header>
                  <p>{r.body}</p>
                  {r.product ? <small><Package />{r.product}</small> : null}
                </article>
              ))}
            </div>
          </div>
          <div className="ld-more" {...rv(3)}><Link href={to("/dashboard?tab=reviews")} className="ld-btn">후기 모두 보기</Link></div>
        </>
      ), true) : null}

      {slide("faq", (
        <>
          <Head center title="자주" em="묻는 질문" />
          <div className="ld-faq" {...rv(1)}>
            {data.faq.map((f, i) => (
              <div key={f.q} className={openFaq === i ? "is-open" : ""}>
                <button type="button" aria-expanded={openFaq === i} onClick={() => setOpenFaq(openFaq === i ? null : i)}>{f.q}<ChevronDown /></button>
                <div><p>{f.a}</p></div>
              </div>
            ))}
          </div>
          <div className="ld-end" {...rv(2)}>
            <Link href={to(start)} className="ld-btn is-main"><Store />상점 들어가기</Link>
            <nav><Link href="/terms">이용약관</Link><Link href="/privacy">개인정보처리방침</Link><Link href={to("/dashboard?tab=tutorial")}>튜토리얼</Link></nav>
          </div>
        </>
      ))}

      {deck ? (
        <nav className="ld-dots" aria-label="화면 이동">
          {ids.map((id, i) => <button key={id} type="button" aria-label={names[id]} aria-current={curId === id} onClick={() => go(i)} />)}
        </nav>
      ) : null}
    </div>
  );
}
