"use client";

import { HIDDEN_TABS } from "@/lib/hidden-features";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";

/**
 * 페이지 오른쪽 안내 열 — 각 기능에 이미 있는 실제 규칙만 옮겨 적는다 (가짜 데이터 없음).
 * 이용 절차 · 알아 둘 것 · 관련 메뉴.
 */
type AsideTab =
  | "gugo"
  | "rental"
  | "coin"
  | "charge"
  | "dosmarket"
  | "history"
  | "account"
  | "reviews"
  | "leaderboard"
  | "attendance"
  | "quiz"
  | "island"
  | "season"
  | "premium"
  | "market";

type AsideDef = {
  kicker: string;
  steps?: { t: string; d?: string }[];
  notes?: string[];
  related?: { tab: string; label: string }[];
};

const ASIDE: Record<AsideTab, AsideDef> = {
  gugo: {
    kicker: "구해드림 이용 절차",
    steps: [
      { t: "조건 · 예산 적기", d: "원하는 망토 · 랭크 · 기록을 자세히 적어 주세요" },
      { t: "선금 결제", d: "포인트로 선금을 내면 접수돼요" },
      { t: "구하는 중", d: "운영진이 기한 안에 계정을 찾아요" },
      { t: "잔금 결제 · 수령", d: "찾으면 잔금을 내고 계정 정보를 받아요" },
    ],
    notes: ["접수 상태에서 취소하면 선금을 돌려드려요.", "기한 안에 못 구하면 환불돼요."],
    related: [
      { tab: "products", label: "지금 판매 중인 계정 보기" },
      { tab: "market", label: "계정 시세 확인" },
    ],
  },
  rental: {
    kicker: "렌탈 이용 방법",
    steps: [
      { t: "계정 고르기", d: "하루 가격과 보증금을 확인해요" },
      { t: "기간 선택", d: "1일 · 3일 · 7일(10% 할인) · 30일(20% 할인)" },
      { t: "로그인 정보 받기", d: "화면과 디스코드 DM으로 보내 드려요" },
      { t: "반납 · 보증금 환불", d: "반납 확인 뒤 보증금을 그대로 돌려드려요" },
    ],
    notes: [
      "비밀번호 · 이메일 · 보안 설정을 바꾸면 보증금이 차감돼요.",
      "중간에 반납하면 남은 기간은 환불되지 않아요.",
      "대여 중에 기간을 연장할 수 있어요.",
    ],
    related: [{ tab: "products", label: "계정 구매하기" }],
  },
  coin: {
    kicker: "코인대행 진행 단계",
    steps: [
      { t: "금액 · 지갑 주소 입력", d: "포인트로 받을 코인을 정해요" },
      { t: "견적 확인", d: "사용 포인트와 수수료를 보여 드려요" },
      { t: "확정 · 승인", d: "확정하면 승인 대기로 접수돼요" },
      { t: "송금 완료", d: "블록체인 확인까지 몇 분 걸릴 수 있어요" },
    ],
    notes: ["송금에 실패하면 포인트는 환불돼요.", "지갑 주소는 꼭 다시 확인해 주세요."],
    related: [{ tab: "charge", label: "포인트 충전" }],
  },
  charge: {
    kicker: "충전 방법",
    steps: [
      { t: "금액 신청", d: "충전할 금액을 고르거나 적어요" },
      { t: "입금 · 결제", d: "계좌이체 · 문화상품권 · 코인 중 선택" },
      { t: "승인 · 충전", d: "입금 확인 뒤 자동 또는 관리자 승인으로 충전돼요" },
    ],
    notes: [
      "계좌이체는 신청한 입금자명과 같은 이름으로 보내 주세요.",
      "신청 후 10분이 지나면 만료돼요. 만료된 신청에는 입금하지 마세요.",
    ],
    related: [
      { tab: "history", label: "충전 내역 보기" },
      { tab: "premium", label: "프리미엄 플랜" },
    ],
  },
  dosmarket: {
    kicker: "도스마켓",
    steps: [
      { t: "마켓 판매", d: "내 계정을 등록하고 팔아요" },
      { t: "안전거래", d: "DOES가 중간에서 대금을 보관해요" },
      { t: "매입 · 보상판매", d: "DOES에 바로 팔거나 바꿀 수 있어요" },
    ],
    related: [{ tab: "market", label: "계정 시세 확인" }],
  },
  history: {
    kicker: "이용 내역 안내",
    notes: ["구매한 상품의 코드는 여기서 다시 확인 · 복사할 수 있어요.", "구매한 상품에 후기를 남길 수 있어요."],
    related: [
      { tab: "products", label: "쇼핑하기" },
      { tab: "charge", label: "포인트 충전" },
    ],
  },
  account: {
    kicker: "계정 관리",
    notes: ["다른 기기에서 로그인한 세션은 여기서 바로 로그아웃시킬 수 있어요."],
    related: [
      { tab: "history", label: "이용 내역" },
      { tab: "premium", label: "프리미엄 플랜" },
    ],
  },
  reviews: {
    kicker: "후기",
    notes: ["후기는 구매한 상품에만 남길 수 있어요.", "이용 내역에서 바로 후기를 쓸 수 있어요."],
    related: [{ tab: "history", label: "이용 내역에서 후기 쓰기" }],
  },
  leaderboard: {
    kicker: "랭킹",
    notes: ["기간별 누적 구매금액으로 순위를 매겨요.", "이번 기간 구매 기록이 없으면 순위에 오르지 않아요."],
    related: [
      { tab: "products", label: "쇼핑하기" },
      { tab: "attendance", label: "출석체크" },
    ],
  },
  attendance: {
    kicker: "출석체크",
    notes: ["하루 한 번 다이아몬드를 캐고 최대 3,000원을 받아요."],
    related: [{ tab: "season", label: "시즌패스 경험치" }],
  },
  quiz: {
    kicker: "퀴즈",
    notes: ["한 문제에 기회는 2번이에요.", "맞히면 바로 포인트가 들어와요.", "디스코드 /퀴즈 로도 풀 수 있어요."],
    related: [{ tab: "attendance", label: "출석체크" }],
  },
  island: { kicker: "내 섬" },
  season: { kicker: "시즌패스" },
  premium: { kicker: "프리미엄" },
  market: { kicker: "시세" },
};

/** 넓은 화면에서 오른쪽 안내 열을 쓰는 탭 */
export const SPLIT_TABS = new Set<string>(["gugo", "rental", "coin", "charge"]);

export function PageAside({ tab, onSwitchTab, children }: { tab: string; onSwitchTab: (tab: string) => void; children?: ReactNode }) {
  const def = ASIDE[tab as AsideTab];
  if (!def) return null;
  return (
    <aside className="ux-aside">
      {children}
      <p className="ux-aside-kicker">
        <i aria-hidden />
        {def.kicker}
      </p>
      {def.steps ? (
        <ol className="ux-steps">
          {def.steps.map((s, i) => (
            <li key={s.t}>
              <span className="ux-step-no">{i + 1}</span>
              <span className="min-w-0">
                <b>{s.t}</b>
                {s.d ? <small>{s.d}</small> : null}
              </span>
            </li>
          ))}
        </ol>
      ) : null}
      {def.notes ? (
        <div className="ux-notes">
          <p className="ux-notes-title">알아 둘 것</p>
          <ul>
            {def.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {def.related?.some((r) => !HIDDEN_TABS.has(r.tab)) ? (
        <nav className="ux-related">
          {def.related.filter((r) => !HIDDEN_TABS.has(r.tab)).map((r) => (
            <button key={r.tab} type="button" onClick={() => onSwitchTab(r.tab)}>
              {r.label}
              <ArrowRight className="size-3.5" />
            </button>
          ))}
        </nav>
      ) : null}
    </aside>
  );
}

/** 로그인 전 화면: 페이지 소개(절차·안내)와 로그인 패널을 나란히 */
export function hasAside(tab: string) {
  return Boolean(ASIDE[tab as AsideTab]?.steps || ASIDE[tab as AsideTab]?.notes);
}
