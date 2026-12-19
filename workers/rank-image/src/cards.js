// 모든 이미지 → 흑백 로그 카드 (움직이는 GIF)
// 예전 종류(랭킹 · 재고 · 채굴 · 코인 …)의 값을 카드 한 장(머리줄 · 타일 · 큰 숫자 · 통계 칸 · 목록 · 프로필 줄)으로 옮긴다.

const nf = (n) => Math.round(Number(n) || 0).toLocaleString("ko-KR");
const s = (v, max = 60) => String(v ?? "").slice(0, max);
const ORE = { stone: "돌멩이", coal: "석탄", iron: "철", gold: "금", diamond: "다이아", emerald: "에메랄드", netherite: "네더라이트" };
const STATUS = { online: "접속 중", idle: "자리 비움", dnd: "방해 금지", offline: "오프라인" };
const PROXY = { pending: "검토 중", approved: "판매 중", selling: "판매 중", sold: "판매 완료", rejected: "반려", paid: "정산 완료", cancelled: "취소" };
const PLAN = { plus: "DOES PASS+", basic: "BASIC PASS" };
const pct = (v) => `${Number(v) < 1 ? Number(v || 0).toFixed(2) : Number(v || 0).toFixed(1)}%`;
const coinSym = (c) => String(c ?? "").toUpperCase();

function base(pill, extra) {
  return { kind: "log_card", pill, user: "DOES", action: "", time: "", decor: "box", ...extra };
}

/** 종류별 변환. 모르는 종류는 null (그대로 둔다) */
export function toLogCard(d) {
  const k = d.kind;
  if (Array.isArray(d.rows) && (k === "purchase" || k === "invite" || !k)) {
    const rows = d.rows.slice(0, 8);
    const top = rows[0];
    const inv = k === "invite";
    return base(inv ? "초대 랭킹" : "구매 랭킹", {
      tag: inv ? "초대 랭킹" : "구매 랭킹",
      title: s(d.title || "랭킹"),
      big: s(d.statValue || (top ? `${nf(top.amount)}` : "0"), 16),
      unit: "",
      chip: s(d.statLabel, 20),
      img: top?.avatar ?? null,
      imgKind: "avatar",
      avatar: top?.avatar ?? null,
      user: top ? `1위 ${s(top.name, 24)}` : "DOES",
      action: s(d.note, 40),
      time: s(d.updated, 24),
      decor: "chart",
      rows: rows.map((r) => ({ a: r.avatar ?? null, l: `${r.rank}위  ${s(r.name, 20)}`, r: inv ? `${nf(r.count || r.amount)}명` : `${nf(r.amount)}원`, s: inv ? "" : `${nf(r.count)}건` })),
    });
  }
  switch (k) {
    case "queue": {
      const q = d.queue ?? [];
      return base("문의 대기", {
        tag: "문의 대기", title: s(d.title || "문의 대기열"), big: nf(d.open), unit: "건 대기 중", chip: d.wait ? `평균 ${s(d.wait, 16)}` : "",
        user: s(d.admin || "관리자", 24), action: `오늘 ${nf(d.closed)}건 처리했어요`, time: s(d.updated, 24), decor: "ticket",
        rows: q.slice(0, 8).map((r, i) => ({ a: r.avatar ?? null, l: `${i + 1}  ${s(r.name, 20)}`, r: s(r.waited, 16) })),
      });
    }
    case "stock": {
      const items = [];
      for (const g of d.groups ?? []) for (const it of g.items ?? []) items.push({ ...it, group: g.name });
      const art = items.find((x) => x.img);
      const shown = items.slice(0, 10);
      const rows = shown.map((it) => ({ l: s(it.name, 26), s: `${s(it.group, 14)}  재고 ${s(it.stock, 10)}`, r: it.sold ? "품절" : `${nf(it.price)}원` }));
      if (items.length > shown.length) rows.push({ l: `외 ${nf(items.length - shown.length)}개 상품`, r: "" });
      return base("재고 현황", {
        tag: "재고 현황", title: s(d.title || "재고현황"), big: nf(d.inStock), unit: "개 판매 중", chip: `품절 ${nf(d.soldOut)}개`,
        img: art?.img ?? null, imgKind: art?.imgKind ?? null, action: (d.pages ?? []).length > 1 ? `${(d.page ?? 0) + 1} / ${d.pages.length} 쪽` : "지금 바로 살 수 있어요",
        time: s(d.updated, 24), decor: "box", rows,
      });
    }
    case "status":
      return base("서버 상태", {
        tag: STATUS[d.status] ?? "상태", title: s(d.title || "서버 상태"), big: STATUS[d.status] ?? s(d.status, 10), unit: "", chip: "",
        img: d.avatar ?? null, imgKind: "avatar", avatar: d.avatar ?? null, user: s(d.name || "관리자", 24), action: s(d.since, 40), time: s(d.updated, 24), decor: "shield",
        rows: (d.services ?? []).map((x) => ({ l: s(x.label, 20), r: x.ok ? "정상" : "점검 중" })),
      });
    case "purchase_log":
      return base("이용 로그", {
        tag: "구매 완료", title: s(d.product || "상품"), big: nf(d.amount), unit: "원", chip: d.quantity ? `${nf(d.quantity)}개` : "",
        img: d.img ?? null, imgKind: d.imgKind ?? null, avatar: d.avatar ?? null, user: `${s(d.buyer || "회원", 20)} 님`, action: "방금 구매했어요", time: s(d.time, 24), decor: "box",
      });
    case "charge_log":
      return base("충전 로그", {
        tag: "충전 완료", title: `${s(d.method || "포인트", 20)} 충전`, big: nf(d.amount), unit: "원", chip: d.balance != null ? `잔액 ${nf(d.balance)}원` : "",
        avatar: d.avatar ?? null, user: `${s(d.user || d.depositor || "회원", 20)} 님`, action: "충전이 끝났어요", time: s(d.time, 24), decor: "coin",
      });
    case "welcome":
      return base("입장 로그", {
        tag: "새 멤버", title: `${s(d.name || "새 멤버", 20)} 님, 환영해요`, big: d.memberCount ? nf(d.memberCount) : s(d.shop || "DOES", 16), unit: d.memberCount ? "번째 멤버" : "",
        img: d.avatar ?? null, imgKind: "avatar", avatar: d.avatar ?? null, user: s(d.name || "새 멤버", 24), action: d.created ? `디스코드 가입 ${s(d.created, 20)}` : "방금 들어왔어요", decor: "door",
      });
    case "review":
      return base("후기", {
        tag: "새 후기", title: s(d.product || "상품"), big: String(Math.max(0, Math.min(5, Number(d.rating) || 0))), unit: "/ 5점", chip: "",
        img: d.img ?? null, imgKind: d.imgKind ?? null, avatar: d.avatar ?? null, user: s(d.author || "회원", 24), action: "후기를 남겼어요", time: s(d.time, 24), decor: "star",
        note: s(String(d.body ?? "").replace(/\s+/g, " "), 120),
      });
    case "restock":
      return base("재고 입고", {
        tag: "재고 입고", title: s(d.product || "상품"), big: `+${nf(d.added)}`, unit: "개", chip: `남은 재고 ${nf(d.total)}개`,
        img: d.img ?? null, imgKind: d.imgKind ?? null, action: d.price != null ? `${nf(d.price)}원에 바로 살 수 있어요` : "지금 바로 살 수 있어요", time: s(d.time, 24), decor: "box",
      });
    case "receipt":
      return base("영수증", {
        tag: "구매 영수증", title: s(d.product || "상품"), big: nf(d.amount), unit: "원", chip: d.quantity ? `${nf(d.quantity)}개` : "",
        img: d.img ?? null, imgKind: d.imgKind ?? null, user: `${s(d.buyer || "회원", 20)} 님`, action: `주문번호 ${s(d.order, 12)}`, time: s(d.time, 24), decor: "box",
        note: s(String(d.note ?? "").replace(/ · /g, "  "), 90),
      });
    case "profile":
      return base("내 정보", {
        tag: d.linked ? "연동 완료" : "연동 전", title: s(d.name || "회원", 20), big: nf(d.spent), unit: "원 사용", chip: d.rank ? `구매 ${d.rank}위` : "",
        img: d.avatar ?? null, imgKind: "avatar", avatar: d.avatar ?? null, user: s(d.name || "회원", 24), action: d.joined ? `${d.joined} 가입` : "아직 연동하지 않았어요", decor: "shield",
        stats: [["주문", `${nf(d.orders)}건`], ["포인트", `${nf(d.points)}P`], ["후기", `${nf(d.reviews)}개`], ["등급", s(PLAN[d.plan] ?? d.tier ?? "일반", 12)]],
      });
    case "card": {
      const p = (d.people ?? [])[0];
      return base(s(d.eyebrow || "DOES", 16), {
        tag: s(d.eyebrow || "알림", 16), title: s(d.title, 30), big: s(d.subtitle, 22), unit: "", chip: "",
        img: p?.avatar ?? null, imgKind: p?.avatar ? "avatar" : null, avatar: p?.avatar ?? null, user: p ? s(p.name, 24) : "DOES", action: s(p?.label, 30), decor: "star",
        rows: (d.people ?? []).slice(1, 6).map((x) => ({ a: x.avatar ?? null, l: s(x.name, 24), r: s(x.label, 16) })),
        note: [...(d.chips ?? []).slice(0, 4), d.note].filter(Boolean).map((x) => s(x, 40)).join("   "),
      });
    }
    case "shop_stats":
      return base("판매 현황", {
        tag: "실시간 판매 현황", title: "DOES STORE", big: nf(d.sold), unit: "개 판매", chip: `평점 ${Number(d.avg || 0).toFixed(1)}`,
        action: d.since ? `${s(d.since, 20)}부터 실제 주문 기준` : "실제 주문 기준", decor: "chart",
        stats: [["구매자", `${nf(d.buyers)}명`], ["후기", `${nf(d.reviews)}개`], ["평균 평점", Number(d.avg || 0).toFixed(1)]],
      });
    case "proxy_panel":
      return base("도스마켓", {
        tag: "도스마켓", title: "대리판매 현황", big: nf(d.soldAmount), unit: "원", chip: "누적 판매액",
        action: d.pending ? `검토 중인 신청 ${nf(d.pending)}건` : "실제 등록과 주문 기준", time: s(d.time, 24), decor: "chart",
        stats: [["판매자", `${nf(d.registrants)}명`], ["판매 중", `${nf(d.selling)}개`], ["판매 완료", `${nf(d.sold)}개`]],
      });
    case "proxy_status": {
      const t = d.totals ?? {};
      return base("내 판매", {
        tag: "내 판매 현황", title: `${s(d.name || "회원", 16)} 님의 도스마켓`, big: nf(t.payoutDue), unit: "원", chip: "정산 예정",
        img: d.avatar ?? null, imgKind: "avatar", avatar: d.avatar ?? null, user: s(d.name || "회원", 24), action: `판매 중 ${nf(t.selling)}개  판매 완료 ${nf(t.sold)}개`, decor: "chart",
        rows: (d.rows ?? []).slice(0, 6).map((r) => ({ l: s(r.ign, 20), s: PROXY[r.status] ?? s(r.status, 10), r: `${nf(r.price)}원` })),
      });
    }
    case "mine_panel":
      return base("다이아 캐기", {
        tag: d.festivalActive ? "채굴 축제" : "이번 주 목표", title: d.festivalActive ? "채굴 축제 진행 중" : "다이아 캐기", big: nf(d.attempts), unit: `/ ${nf(d.target)}회`,
        chip: d.festivalActive ? "보상 2배" : `${nf(Math.max(0, (d.target || 0) - (d.attempts || 0)))}회 남음`,
        action: `이번 주 ${nf(d.participants)}명 참여  ${nf(d.totalPoints)}P 획득`, time: s(d.time, 24), decor: "diamond",
        rows: (d.odds ?? []).filter((o) => o.key !== "stone").map((o) => ({ l: ORE[o.key] ?? s(o.key, 12), r: pct(Number(o.pct) * (Number(o.pct) <= 1 ? 100 : 1)) })),
      });
    case "mine_result": {
      const miss = d.ore === "stone" || !d.amount;
      return base("채굴 결과", {
        tag: d.already ? "오늘은 이미 캤어요" : miss ? "꽝" : "채굴 성공", title: miss ? "돌멩이" : `${ORE[d.ore] ?? "광석"} 획득`, big: miss ? "0" : `+${nf(d.amount)}`, unit: "P",
        chip: (d.mult ?? 1) > 1 ? `보상 ${d.mult}배` : d.paid ? "500P 채굴" : "무료 채굴",
        avatar: d.avatar ?? null, user: `${s(d.name || "회원", 20)} 님`, action: `${s(d.pickaxeName || "곡괭이", 16)}로 캤어요`, decor: "diamond",
      });
    }
    case "pickaxe_card": {
      const ladder = d.ladder ?? [];
      return base("곡괭이", {
        tag: "곡괭이 강화", title: s(ladder[d.level]?.name || "곡괭이", 20), big: `Lv.${nf(d.level)}`, unit: "", chip: `보유 ${nf(d.balance)}P`,
        action: d.nextName ? `다음 단계 ${s(d.nextName, 16)}  ${nf(d.nextCost)}P` : "모든 단계를 강화했어요", decor: "pick",
        rows: ladder.slice(0, 8).map((p, i) => ({ l: `${i}  ${s(p.name, 18)}`, s: i === d.level ? "지금 쓰는 곡괭이" : i < d.level ? "강화 완료" : "", r: p.cost ? `${nf(p.cost)}P` : "기본" })),
      });
    }
    case "att_shop":
      return base("출석 상점", {
        tag: "출석 상점", title: "뽑기권 1장", big: nf(d.cost), unit: "P", chip: "매일 /출석",
        action: "포인트 상품은 바로 지급돼요", decor: "star",
        rows: (d.prizes ?? []).slice(0, 9).map((p) => ({ l: s(p.name, 24), r: pct(p.pct) })),
      });
    case "att_result": {
      const miss = (d.pkind ?? "none") === "none";
      return base(d.log ? "뽑기 로그" : "출석 뽑기", {
        tag: miss ? "꽝" : "당첨", title: miss ? "다음에 다시 도전해요" : s(d.prize, 24), big: nf(d.balance), unit: "P", chip: "남은 포인트",
        avatar: d.avatar ?? null, user: `${s(d.name || "회원", 20)} 님`, action: `뽑기권 ${nf(d.cost)}P 사용`, time: s(d.time, 24), decor: "star",
      });
    }
    case "coin_panel":
      return base("코인대행", {
        tag: "코인대행", title: "DOES 코인대행", big: typeof d.wallet === "number" ? nf(Math.floor(d.wallet)) : "확인 중", unit: typeof d.wallet === "number" ? "원" : "", chip: "지갑 재고",
        img: d.coins?.[0]?.icon ?? null, imgKind: d.coins?.[0]?.icon ? "thumb" : null, action: "결제하면 자동으로 보내드려요", time: s(d.time, 24), decor: "coin",
        stats: [["김치 프리미엄", typeof d.premium === "number" ? `${d.premium >= 0 ? "+" : ""}${d.premium.toFixed(2)}%` : "-"], ["누적 이용", `${nf(d.volume)}원`], ["송금 완료", `${nf(d.orders)}건`]],
        note: (d.coins ?? []).map((c) => c.sym).filter(Boolean).join("   "),
      });
    case "coin_log":
      return base("코인 송금", {
        tag: "송금 완료", title: `${d.amount} ${coinSym(d.coin)}`, big: nf(d.krw), unit: "원", chip: `시세 ${nf(d.rate)}원`,
        img: d.icon ?? null, imgKind: d.icon ? "thumb" : null, avatar: d.avatar ?? null, user: s(d.name || "회원", 24), action: `수수료 ${d.fee}%  누적 ${nf(d.orders)}건`, decor: "coin",
        note: d.txid ? `TXID ${s(d.txid, 70)}` : "",
      });
    case "coin_restock":
      return base("코인 입고", {
        tag: "코인 입고", title: `${d.amount} ${coinSym(d.coin)}`, big: d.krw ? nf(d.krw) : nf(d.amount), unit: d.krw ? "원" : coinSym(d.coin), chip: `재고 ${d.stock ?? "-"} ${coinSym(d.coin)}`,
        img: d.icon ?? null, imgKind: d.icon ? "thumb" : null, action: d.stockKrw ? `재고 약 ${nf(d.stockKrw)}원` : "지금 바로 보낼 수 있어요", decor: "coin",
      });
    case "coin_review":
      return base("코인 후기", {
        tag: "새 후기", title: `${d.amount} ${coinSym(d.coin)}`, big: String(Math.max(1, Math.min(5, Math.round(Number(d.rating) || 5)))), unit: "/ 5점", chip: `${nf(d.krw)}원`,
        img: d.icon ?? null, imgKind: d.icon ? "thumb" : null, avatar: d.avatar ?? null, user: s(d.name || "회원", 24), action: "후기를 남겼어요", decor: "star",
        note: s(String(d.comment ?? "").replace(/\s+/g, " "), 120),
      });
    case "passport": {
      const lock = { ok: "정상", warning: "주의 필요", stopped: "판매 중지", unknown: "점검 대기" }[d.lock] ?? "점검 대기";
      const hy = d.hypixel;
      const ban = (b) => (b === true ? "밴 기록 있음" : b === false ? "정상" : "미점검");
      return base("계정 여권", {
        tag: "계정 여권", title: s(d.name || "-", 20), big: s(d.no, 16), unit: "", chip: `체크락 ${lock}`,
        img: d.skin ?? null, imgKind: d.skin ? "skin" : null, action: d.uuid ? `UUID ${s(d.uuid, 12)}` : "", time: d.checked ? s(String(d.checked).slice(0, 10), 12) : "", decor: "shield",
        rows: [
          { l: "하이픽셀", r: hy ? `${s(hy.rank || "일반", 10)}  Lv.${nf(hy.level)}` : "기록 없음" },
          { l: "하이픽셀 정지", r: ban(d.bans?.hypixel) },
          { l: "도넛 정지", r: ban(d.bans?.donut) },
          { l: "망토", r: (d.capes ?? []).length ? s((d.capes ?? []).join(", "), 30) : "없음" },
        ],
      });
    }
    case "season_pass": {
      const tiers = (d.t ?? []).slice(0, 6);
      return base("시즌 패스", {
        tag: d.ps ? "패스 보유" : "일반", title: `DOES ${s(d.s || "시즌", 16)}`, big: `Lv.${nf(d.lv)}`, unit: "", chip: `D-${nf(d.dl)}`,
        img: d.av ?? null, imgKind: d.av ? "avatar" : null, avatar: d.av ?? null, user: s(d.nm || "회원", 24), action: `누적 ${nf(d.xt)} XP`, time: d.cl ? `받을 보상 ${nf(d.cl)}개` : "", decor: "star",
        rows: tiers.map((t) => ({ l: `Lv.${t[0]}`, s: s(t[1], 20), r: s(t[4], 20) })),
      });
    }
    case "plan_panel": {
      const me = d.me;
      return base("도스플랜", {
        tag: "도스플랜", title: "도스플랜", big: me?.plan ? PLAN[me.plan] ?? s(me.plan, 12) : "플랜 없음", unit: "",
        chip: me?.plan && typeof me.left === "number" ? `${nf(me.left)}일 남음` : "",
        action: "포인트로 바로 구독할 수 있어요", decor: "star",
        rows: (d.plans ?? []).slice(0, 4).map((p) => ({ l: s(p.name, 20), s: s((p.perks ?? [])[0], 30), r: p.price != null ? `${nf(p.price)}원 / 30일` : "" })),
      });
    }
    case "board": {
      const [vol, trades, listings, all] = d.k ?? [];
      return base("시세", {
        tag: "오늘의 거래", title: "DOES 시세판", big: nf(vol), unit: "원", chip: typeof d.vs === "number" ? `어제보다 ${d.vs >= 0 ? "+" : ""}${Number(d.vs).toFixed(1)}%` : "",
        action: `오늘 ${nf(trades)}건  매물 ${nf(listings)}개  누적 ${nf(all)}건`, time: s(d.time, 24), decor: "chart",
        rows: (d.tape ?? []).slice(0, 7).map((t) => ({ l: s(t[0], 22), s: `${s(t[2], 12)}  ${s(t[3], 10)}`, r: `${nf(t[1])}원` })),
      });
    }
    default:
      return null;
  }
}
