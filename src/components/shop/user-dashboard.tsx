"use client";

import { pendingText } from "@/lib/pending-text";
import { WelcomeSplash } from "./welcome-splash";
import { HIDDEN_TABS } from "@/lib/hidden-features";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { PageAside, SPLIT_TABS } from "./page-aside";
import { GeoPlaceholder } from "./geo";
import { BrandLoader } from "./brand";
import { UserPremiumTab } from "./user-premium-tab";
import { mcAccountCategory } from "@/lib/mc-account";
import { useMcCategories } from "@/lib/use-mc-categories";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Bell,
  Headphones,
  AlertCircle,
  BadgeCheck,
  CalendarCheck,
  CheckCircle2,
  ChevronRight,
  Coins,
  Bitcoin,
  LineChart,
  Sparkles,
  Store,
  Repeat,
  Crown,
  Home,
  LayoutGrid,
  Link2,
  LogOut,
  Moon,
  Package,
  Receipt,
  Settings,
  ShieldCheck,
  Timer,
  Wand2,
  Zap,
  Rocket,
  Shuffle,
  Star,
  Sun,
  TreePine,
  Trophy,
  Tag,
  Gem,
  Handshake,
  X,
  KeyRound,
  Medal,
  HelpCircle,
  Gift,
  HandCoins,
  UserPlus,
  BookOpen,
  PartyPopper,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useShopUser } from "./user-context";
import { ChargePageClient } from "./charge-page-client";
import {
  ShopProductsTab,
  type ProductSection,
  type ProductSort,
  type ShopListingSummary,
} from "./shop-products-tab";
import { ShopCartBar, addToCart } from "./shop-cart";
import { GiftModal, UserPointGiftTab } from "./gift";
import { CoinTradeClient } from "./coin-trade-client";
import { MarketChartClient } from "./market-chart-client";
import { MockStockClient } from "./mock-stock-client";
import { GugoClient } from "./gugo-client";
import { DosMarketHub } from "./dosmarket-hub";
import { RentalClient } from "./rental-client";
import { SeasonPassClient } from "./season-pass-client";
import { VipCard } from "./vip-card";
import { UserHomeTab } from "./user-home-tab";
import { UserHistoryTab } from "./user-history-tab";
import { UserAccountTab } from "./user-account-tab";
import { UserLeaderboardTab } from "./user-leaderboard-tab";
import { UserAttendanceTab } from "./user-attendance-tab";
import { UserQuizTab } from "./user-quiz-tab";
import { UserVerifyTab } from "./user-verify-tab";
import { UserAdventTab } from "./user-advent-tab";
import { UserDecoTab } from "./user-deco-tab";
import { UserReferralPanel } from "./user-referral-panel";
import { UserDiscordGoodsTab } from "./user-discord-goods-tab";
import { saveDarkTheme, useDarkTheme } from "./dash-theme";
import { UserOtpTab } from "./user-otp-tab";
import { SeasonCheckinCalendar } from "./season-checkin-calendar";
import { activeSeason, type SeasonKind } from "@/lib/season-calendar";
import { UserTutorialTab } from "./user-tutorial-tab";
import { UserReviewsTab } from "./user-reviews-tab";
import { UserIslandTab } from "./island/user-island-tab";
import { ShopInquiryChatWidget } from "./shop-inquiry-chat-widget";
import { UserAuthPanel } from "./user-auth-panel";
import { SELLABLE_CAPES } from "@/lib/sellable-capes";
import { LoginRequiredNotice } from "./login-required-notice";
import { VendixLogo } from "@/components/ui/vendix-logo";
import type { UserCharge, UserOrder, UserTab } from "./user-dashboard-types";
import { shopHeaders } from "@/lib/shop-client";
import { formatKRW } from "@/lib/utils";
import type { BankInfo } from "@/lib/bank";
import type { ProductWithStock, ShopEvent, ShopTier, StockStatus } from "@/lib/types";
import { calcProductPrice } from "@/lib/pricing";

/** 맨 위 카테고리 줄 아이콘 (마크 계정 종류) */
const CAT_ICON: Record<string, typeof Home> = {
  "일반 계정": Tag,
  "OG 계정": Crown,
  Minecon: Trophy,
  Hypixel: Star,
  대리판매: Handshake,
  기타: Gem,
};

const ALL_NAV: { id: UserTab; label: string; icon: typeof Home; group?: string }[] = [
  { id: "main", label: "홈", icon: Home },
  { id: "products", label: "쇼핑", icon: Package, group: "스토어" },
  { id: "dosmarket", label: "도스마켓", icon: Store, group: "스토어" },
  { id: "rental", label: "렌탈", icon: KeyRound, group: "스토어" },
  { id: "gugo", label: "구해드림", icon: Sparkles, group: "스토어" },
  { id: "market", label: "시세", icon: LineChart, group: "스토어" },
  { id: "deco", label: "선택 장식", icon: Wand2, group: "스토어" },
  { id: "nitro", label: "니트로", icon: Zap, group: "스토어" },
  { id: "boost", label: "서버부스트", icon: Rocket, group: "스토어" },
  { id: "rdeco", label: "랜덤 장식", icon: Shuffle, group: "스토어" },
  { id: "advent", label: "대림절 달력", icon: Gift, group: "스토어" },
  { id: "holiday", label: "새해 달력", icon: PartyPopper, group: "스토어" },
  { id: "verify", label: "계정확인", icon: ShieldCheck, group: "스토어" },
  { id: "otp", label: "2단계 인증", icon: Timer, group: "스토어" },
  { id: "charge", label: "충전", icon: Coins, group: "지갑" },
  { id: "coin", label: "코인대행", icon: Bitcoin, group: "지갑" },
  { id: "pointgift", label: "포인트 선물", icon: HandCoins, group: "지갑" },
  { id: "history", label: "내역", icon: Receipt, group: "지갑" },
  { id: "referral", label: "추천인", icon: UserPlus, group: "멤버십" },
  { id: "season", label: "시즌패스", icon: Medal, group: "멤버십" },
  { id: "premium", label: "프리미엄 플랜", icon: Crown, group: "멤버십" },
  { id: "attendance", label: "출석", icon: CalendarCheck, group: "멤버십" },
  { id: "quiz", label: "퀴즈", icon: HelpCircle, group: "멤버십" },
  { id: "island", label: "내 섬", icon: TreePine, group: "커뮤니티" },
  { id: "leaderboard", label: "랭킹", icon: Trophy, group: "커뮤니티" },
  { id: "reviews", label: "후기", icon: Star, group: "커뮤니티" },
  { id: "account", label: "계정", icon: Settings, group: "내 정보" },
  { id: "tutorial", label: "튜토리얼", icon: BookOpen, group: "내 정보" },
];

/** 비공개 기능을 뺀 메뉴 */
const NAV = ALL_NAV.filter((n) => !HIDDEN_TABS.has(n.id));

/** 오늘 날짜에 맞춘 메뉴 — 대림절 달력은 크리스마스 기간에만, 새해 · 설날 달력은 그 주에만 */
function seasonalNav(season: SeasonKind | null) {
  return NAV.filter((n) => (n.id !== "advent" || season === "christmas") && (n.id !== "holiday" || season === "newyear" || season === "seollal")).map(
    (n) => (n.id === "holiday" ? { ...n, label: season === "seollal" ? "설날 출석" : "새해 달력", icon: season === "seollal" ? Gift : PartyPopper } : n),
  );
}

const TABS = NAV.map((n) => n.id);

/** 메뉴에는 '쇼핑' 하나만 두고, 나머지 스토어 화면은 위쪽 카테고리 줄에서 고른다 */
const inShop = (n: { id: UserTab; group?: string }) => n.group === "스토어" && n.id !== "products";

/** 로그인해야 열 수 있는 탭 — 게스트는 홈·쇼핑·후기·랭킹만 */
const LOGIN_TABS = new Set<UserTab>(["charge", "coin", "gugo", "attendance", "island", "pointgift", "history", "account", "referral"]);

/** 로그인 전 화면에 쓰는 자리표시 사용자 */
const GUEST_VIEWER = {
  name: "게스트",
  email: "로그인하면 구매할 수 있어요",
  points: 0,
  totalCharged: 0,
};

const META: Record<UserTab, { title: string; sub: string }> = {
  main: { title: "홈", sub: "오늘도 좋은 하루 보내세요" },
  products: { title: "쇼핑", sub: "포인트로 바로 구매하고 즉시 받아보세요" },
  premium: { title: "프리미엄 플랜", sub: "BASIC PASS와 DOES PASS+로 더 많은 혜택을 받아보세요" },
  charge: { title: "포인트 충전", sub: "계좌이체, 문화상품권, 코인으로 간편하게 충전해요" },
  coin: { title: "코인대행", sub: "포인트로 코인을 사서 내 지갑으로 받아보세요" },
  market: { title: "계정 차트", sub: "망토와 계정 종류별 시세, 그리고 내일 추세" },
  gugo: { title: "구해드림", sub: "원하는 계정의 조건과 예산을 알려 주시면 구해 드려요" },
  buyback: { title: "계정 매입과 보상판매", sub: "내 계정 시세를 보고 팔거나 더 좋은 계정으로 바꿔요" },
  care: { title: "DOES 케어", sub: "계정이 잠기거나 도난당하거나 정지돼도 보상받는 구독" },
  rental: { title: "계정 렌탈", sub: "비싼 망토와 랭크 계정을 필요한 기간만 빌려 쓰세요" },
  season: { title: "시즌패스", sub: "활동으로 레벨을 올리고 일반 보상과 패스 보상을 받으세요" },
  dosmarket: { title: "도스마켓", sub: "계정 판매와 매입, 보상판매, DOES 케어" },
  attendance: { title: "출석체크", sub: "매일 한 번, 랜덤 포인트 상자를 열어보세요" },
  verify: { title: "계정확인", sub: "구매한 계정 코드를 새 창 없이 여기서 바로 확인하고 적용하세요" },
  deco: { title: "선택 장식", sub: "디스코드 프로필 장식을 검색하고 마음에 드는 걸 골라 구매하세요" },
  nitro: { title: "니트로", sub: "디스코드 니트로 1개월 선물 링크를 받아요" },
  boost: { title: "서버부스트", sub: "부스트 개수를 고르고 내 서버에 1개월 동안 받아요" },
  rdeco: { title: "랜덤 장식", sub: "받고 싶은 장식 종류를 고르면 그 안에서 무작위로 나와요" },
  otp: { title: "2단계 인증 코드", sub: "비밀 키를 넣으면 로그인에 쓰는 6자리 코드가 30초마다 새로 나와요" },
  holiday: { title: "출석 달력", sub: "기간 동안 매일 한 칸씩 출석하고 잔액 충전을 받아요" },
  advent: { title: "대림절 달력", sub: "12월에 주문하면 그날부터 매일 문을 열고 보상을 받아요" },
  tutorial: { title: "튜토리얼", sub: "자주 묻는 질문을 주제별로 모았어요" },
  quiz: { title: "오늘의 퀴즈", sub: "관리자가 낸 퀴즈를 맞히고 포인트를 받아가세요. 기회는 두 번이에요" },
  reviews: { title: "후기내역", sub: "디스코드에 남겨진 후기를 실시간으로 모아봤어요" },
  island: { title: "내 섬", sub: "활동으로 블록을 모아 나만의 스카이블럭 섬을 꾸며보세요" },
  pointgift: { title: "포인트 선물", sub: "원하는 금액의 포인트를 친구에게 보내요" },
  history: { title: "이용 내역", sub: "구매와 충전 기록을 한눈에" },
  leaderboard: { title: "랭킹", sub: "이번 기간에 가장 많이 구매한 사람" },
  account: { title: "계정", sub: "프로필과 디스코드 연동, 보안 설정" },
  referral: { title: "추천인", sub: "내 코드로 친구를 초대하고 구매 금액의 일부를 포인트로 받아요" },
};

function normalizeTab(value: string | null, ref?: string | null): UserTab {
  // 예전에 공유한 초대 링크 (계정 탭 + ref)
  if (value === "account" && ref) return "referral";
  if (value === "purchase") return "products";
  if (value === "buyback" || value === "care") return HIDDEN_TABS.has("dosmarket") ? "main" : "dosmarket";
  if (value === "seasonpass" || value === "pass") return "season";
  if (value !== null && TABS.includes(value as UserTab)) return value as UserTab;
  return "main";
}

async function postUser(shopSlug: string, body: Record<string, unknown>) {
  return fetch("/api/user", {
    method: "POST",
    credentials: "include",
    headers: shopHeaders(shopSlug),
    body: JSON.stringify(body),
  });
}

export function UserDashboard({
  shopSlug,
  shopName,
  welcomeMessage,
  bank,
  minChargeAmount,
  depositSuffixPhrase,
  cultureGiftEnabled,
  nowpaymentsEnabled,
  products,
  events,
}: {
  shopSlug: string;
  shopName: string;
  welcomeMessage: string;
  bank: BankInfo;
  minChargeAmount: number;
  depositSuffixPhrase: string;
  cultureGiftEnabled?: boolean;
  nowpaymentsEnabled?: boolean;
  products: ProductWithStock[];
  events: ShopEvent[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, loading, logout, refresh } = useShopUser();
  const rootRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<UserTab>(() => normalizeTab(searchParams.get("tab"), searchParams.get("ref")));
  const [tier, setTier] = useState<ShopTier | null>(null);
  const [orders, setOrders] = useState<UserOrder[]>([]);
  const [charges, setCharges] = useState<UserCharge[]>([]);
  const [profileLoading, setProfileLoading] = useState(false);
  const [attendedToday, setAttendedToday] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [nickname, setNickname] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  // 선물하면 상품이 목록에서 빠지므로 id 가 아니라 상품을 들고 있는다
  const [giftProduct, setGiftProduct] = useState<ProductWithStock | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [productQuery, setProductQuery] = useState("");
  const [productCategory, setProductCategory] = useState("all");
  // 시즌은 화면을 열 때 한 번 정해요 (서버에 오래 남은 모듈 값을 쓰지 않도록 컴포넌트 안에서)
  const [season] = useState<SeasonKind | null>(() => activeSeason());
  const nav = useMemo(() => seasonalNav(season), [season]);
  const [productSort, setProductSort] = useState<ProductSort>("default");
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());
  const [liveStock, setLiveStock] = useState<Record<string, { count: number; status: StockStatus }>>({});
  const [salesCounts, setSalesCounts] = useState<Record<string, number>>({});
  const [shopSummary, setShopSummary] = useState<ShopListingSummary | null>(null);
  const [productSection, setProductSection] = useState<ProductSection>("mc_account");
  // 카테고리 줄이 길어서 고른 항목이 화면 밖이면 보이게 옮긴다
  const catsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const row = catsRef.current;
    const on = row?.querySelector<HTMLElement>(".is-on");
    if (row && on) row.scrollTo({ left: on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
  }, [tab, productSection, productCategory]);
  const [loginHistory, setLoginHistory] = useState<
    { id: string; ip: string; deviceLabel: string; createdAt: string }[]
  >([]);
  const [sessions, setSessions] = useState<
    { id: string; deviceLabel: string; ip: string; createdAt: string; lastActiveAt: string; current: boolean }[]
  >([]);
  const [monthlyReport, setMonthlyReport] = useState<
    { month: string; chargeTotal: number; chargeCount: number; purchaseTotal: number; purchaseCount: number }[]
  >([]);
  const [buyBusyId, setBuyBusyId] = useState<string | null>(null);
  const [purchaseCode, setPurchaseCode] = useState<string | null>(null);
  const [purchasePending, setPurchasePending] = useState(false);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [copiedPurchase, setCopiedPurchase] = useState(false);
  const [cartTick, setCartTick] = useState(0);
  const [restockNotes, setRestockNotes] = useState<
    { id: string; title: string; body: string; productId: string | null }[]
  >([]);

  const activeEvents = useMemo(() => {
    const now = Date.now();
    return events.filter(
      (ev) => ev.active && new Date(ev.endsAt).getTime() >= now && ev.productId,
    );
  }, [events]);

  const eventByProduct = useMemo(() => {
    const map = new Map<string, ShopEvent>();
    for (const ev of activeEvents) {
      if (ev.productId) map.set(ev.productId, ev);
    }
    return map;
  }, [activeEvents]);

  const sectionProducts = useMemo(
    () =>
      products.filter((p) =>
        productSection === "mc_account"
          ? p.productKind === "mc_account"
          : productSection === "mc_cape"
            ? p.productKind === "mc_cape"
            : p.productKind !== "mc_account" && p.productKind !== "mc_cape",
      ),
    [products, productSection],
  );

  const sectionCounts = useMemo(() => {
    const mcAll = products.filter((p) => p.productKind === "mc_account");
    // 팔린 마크 계정(MFA 묶음 제외)은 목록에서 빠지므로 개수에서도 뺀다
    const mc = mcAll.filter((p) => p.mcGroup || p.stockStatus !== "sold_out").length;
    const cape = products.filter((p) => p.productKind === "mc_cape").length;
    return { general: products.length - mcAll.length - cape, mc_account: mc, mc_cape: SELLABLE_CAPES.length };
  }, [products]);

  const { categories: mcCategories } = useMcCategories(shopSlug);
  const productCategories = useMemo(() => {
    // 마크 계정은 정해진 카테고리 탭 (일반 · OG · Minecon · Hypixel · 대리판매 · 기타)
    if (productSection === "mc_account") return ["all", ...mcCategories];
    const set = new Set(sectionProducts.map((p) => p.category).filter(Boolean));
    return ["all", ...Array.from(set).sort()];
  }, [sectionProducts, productSection, mcCategories]);

  // 맨 위 카테고리 줄 (시즌 달력은 기간에만) — 계정 종류 · 망토 · 일반 상품 · 대림절 달력 · 계정확인
  const catStrip = (() => {
    const goShop = (section: ProductSection, cat: string) => () => {
      setProductSection(section);
      setProductCategory(cat);
      switchTab("products");
    };
    const onShop = (section: ProductSection, cat: string) => tab === "products" && productSection === section && productCategory === cat;
    const list: { key: string; label: string; icon: typeof Home; on: boolean; go: () => void }[] = [
      { key: "mc-all", label: "전체 계정", icon: LayoutGrid, on: onShop("mc_account", "all"), go: goShop("mc_account", "all") },
      ...mcCategories.map((c) => ({
        key: `mc-${c}`,
        label: c,
        icon: CAT_ICON[c] ?? Tag,
        on: onShop("mc_account", c),
        go: goShop("mc_account", c),
      })),
    ];
    if (sectionCounts.mc_cape > 0) list.push({ key: "cape", label: "망토", icon: Gem, on: onShop("mc_cape", "all"), go: goShop("mc_cape", "all") });
    if (sectionCounts.general > 0) list.push({ key: "general", label: "일반 상품", icon: Package, on: onShop("general", "all"), go: goShop("general", "all") });
    list.push(
      { key: "nitro", label: "니트로", icon: Zap, on: tab === "nitro", go: () => switchTab("nitro") },
      { key: "boost", label: "서버부스트", icon: Rocket, on: tab === "boost", go: () => switchTab("boost") },
      { key: "rdeco", label: "랜덤 장식", icon: Shuffle, on: tab === "rdeco", go: () => switchTab("rdeco") },
      { key: "deco", label: "선택 장식", icon: Wand2, on: tab === "deco", go: () => switchTab("deco") },
      ...(season === "christmas"
        ? HIDDEN_TABS.has("advent") ? [] : [{ key: "advent", label: "대림절 달력", icon: Gift, on: tab === "advent", go: () => switchTab("advent") }]
        : season
          ? [{ key: "holiday", label: season === "seollal" ? "설날 출석" : "새해 달력", icon: season === "seollal" ? Gift : PartyPopper, on: tab === "holiday", go: () => switchTab("holiday") }]
          : []),
      { key: "verify", label: "계정확인", icon: ShieldCheck, on: tab === "verify", go: () => switchTab("verify") },
    );
    return list;
  })();

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    let list = sectionProducts.filter((p) => {
      if (productCategory !== "all") {
        const cat = p.productKind === "mc_account" ? mcAccountCategory(p.category, mcCategories) : p.category;
        if (cat !== productCategory) return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.description?.toLowerCase().includes(q) ?? false)
      );
    });

    if (productSort === "price_asc" || productSort === "price_desc") {
      list = [...list].sort((a, b) => {
        const pa = calcProductPrice(a, tier, eventByProduct.get(a.id) ?? null).finalPrice;
        const pb = calcProductPrice(b, tier, eventByProduct.get(b.id) ?? null).finalPrice;
        return productSort === "price_asc" ? pa - pb : pb - pa;
      });
    } else if (productSort === "popular") {
      list = [...list].sort((a, b) => (salesCounts[b.id] ?? 0) - (salesCounts[a.id] ?? 0));
    }
    return list;
  }, [sectionProducts, productQuery, productCategory, productSort, tier, eventByProduct, salesCounts, mcCategories]);

  const recentOrders = useMemo(() => orders.slice(0, 3), [orders]);

  const loadProfile = useCallback(async () => {
    if (!user) return;
    setProfileLoading(true);
    try {
      const res = await fetch("/api/user", {
        credentials: "include",
        headers: shopHeaders(shopSlug, false),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          tier: ShopTier | null;
          orders?: UserOrder[];
          charges?: UserCharge[];
          wishlist?: string[];
          notifications?: { id: string; title: string; body: string; productId: string | null }[];
          monthlyReport?: typeof monthlyReport;
          loginHistory?: typeof loginHistory;
          sessions?: typeof sessions;
        };
        setTier(data.tier ?? null);
        setOrders(data.orders ?? []);
        setCharges(data.charges ?? []);
        setWishlistIds(new Set(data.wishlist ?? []));
        setRestockNotes(data.notifications ?? []);
        setMonthlyReport(data.monthlyReport ?? []);
        setLoginHistory(data.loginHistory ?? []);
        setSessions(data.sessions ?? []);
      }
    } finally {
      setProfileLoading(false);
    }
  }, [shopSlug, user]);

  useEffect(() => {
    setTab(normalizeTab(searchParams.get("tab"), searchParams.get("ref")));
  }, [searchParams]);

  useEffect(() => {
    if (!user || searchParams.get("tab") !== "inquiry") return;
    window.dispatchEvent(new CustomEvent("does-open-inquiry"));
    const params = new URLSearchParams(searchParams.toString());
    params.delete("tab");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [user, searchParams, pathname, router]);

  useEffect(() => {
    if (user) void loadProfile();
  }, [user, loadProfile]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetch("/api/gift/random-box", { credentials: "include", headers: shopHeaders(shopSlug, false) })
      .then((res) => (res.ok ? (res.json() as Promise<{ claimed?: boolean }>) : null))
      .then((data) => {
        if (!cancelled && data) setAttendedToday(Boolean(data.claimed));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user, shopSlug]);

  /* MFA 상점은 디스코드를 연동해야 구매할 수 있다 */
  const needDiscord = shopSlug.toLowerCase() === "mfa" && Boolean(user) && !user?.discordId;
  const discordLinkHref = `/api/auth/user/discord/start?shop=${encodeURIComponent(shopSlug)}&next=${encodeURIComponent("/dashboard")}&link=1`;
  const [discordGate, setDiscordGate] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const isGuest = !user;
  const viewer = user ?? GUEST_VIEWER;
  // 로그인하면 디스코드 닉네임을 우선 보여 준다 (연동 전에는 기존 이름)
  const displayName = (user?.discordUsername?.trim() || viewer.name || viewer.email) as string;
  const requireLogin = useCallback(() => {
    setMenuOpen(false);
    setSheetOpen(false);
    setLoginOpen(true);
  }, []);

  // 다른 컴포넌트(문의 위젯 등)에서 로그인 요청 시 로그인 창을 연다
  useEffect(() => {
    const onReq = () => requireLogin();
    window.addEventListener("does-require-login", onReq);
    return () => window.removeEventListener("does-require-login", onReq);
  }, [requireLogin]);

  useEffect(() => {
    if (!needDiscord) return;
    try {
      if (sessionStorage.getItem("does-discord-gate") === "1") return;
      sessionStorage.setItem("does-discord-gate", "1");
    } catch {
      /* 저장소를 못 쓰면 매번 보여준다 */
    }
    setDiscordGate(true);
  }, [needDiscord]);

  useEffect(() => {
    const result = searchParams.get("discord");
    if (result !== "linked" && result !== "merged" && result !== "link_error") return;
    if (result === "linked") setMsg("디스코드 연동 완료! 이제 상품을 구매할 수 있어요.");
    else if (result === "merged") setMsg("예전 디스코드 계정과 합쳐졌어요. 포인트와 구매 내역이 그대로 이어져요.");
    else setMsg(`디스코드 연동 실패: ${searchParams.get("msg") || "다시 시도해 주세요."}`);
    const params = new URLSearchParams(searchParams.toString());
    params.delete("discord");
    params.delete("msg");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    void refresh();
  }, [searchParams, pathname, router, refresh]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("light");
    root.setAttribute("data-admin-theme", "dark");
    root.classList.add("mfa-light");
    return () => root.classList.remove("mfa-light");
  }, []);

  const darkTheme = useDarkTheme();
  const themeLabel = darkTheme ? "라이트 모드" : "다크 모드";
  const ThemeIcon = darkTheme ? Sun : Moon;

  useEffect(() => {
    if (user) setNickname(user.name);
  }, [user]);

  useEffect(() => {
    if (!msg) return;
    const t = window.setTimeout(() => setMsg(null), 3600);
    return () => window.clearTimeout(t);
  }, [msg]);

  useEffect(() => {
    if (tab !== "products") return;
    const poll = async () => {
      const res = await fetch("/api/products/stock", { headers: shopHeaders(shopSlug, false) });
      if (!res.ok) return;
      const data = (await res.json()) as {
        products?: { id: string; count: number; status: StockStatus; sales: number }[];
        summary?: ShopListingSummary;
      };
      if (data.summary) setShopSummary(data.summary);
      if (!data.products) return;
      const stock: typeof liveStock = {};
      const sales: Record<string, number> = {};
      for (const p of data.products) {
        stock[p.id] = { count: p.count, status: p.status };
        sales[p.id] = p.sales;
      }
      setLiveStock(stock);
      setSalesCounts(sales);
    };
    void poll();
    const timer = setInterval(poll, 8000);
    return () => clearInterval(timer);
  }, [user, tab, shopSlug]);

  async function toggleWishlist(productId: string) {
    if (!user) {
      requireLogin();
      return;
    }
    const res = await fetch("/api/wishlist", {
      method: "POST",
      credentials: "include",
      headers: shopHeaders(shopSlug),
      body: JSON.stringify({ productId }),
    });
    if (!res.ok) return;
    const data = (await res.json()) as { wishlisted: boolean };
    setWishlistIds((prev) => {
      const next = new Set(prev);
      if (data.wishlisted) next.add(productId);
      else next.delete(productId);
      return next;
    });
  }

  async function revokeSession(sessionId: string) {
    await postUser(shopSlug, { action: "revoke-session", sessionId });
    setSessions((s) => s.filter((x) => x.id !== sessionId));
  }

  async function revokeOtherSessions() {
    await postUser(shopSlug, { action: "revoke-other-sessions" });
    setSessions((s) => s.filter((x) => x.current));
  }

  function switchTab(next: UserTab) {
    if (HIDDEN_TABS.has(next)) next = "main";
    if (!user && LOGIN_TABS.has(next)) {
      requireLogin();
      return;
    }
    setTab(next);
    setMsg(null);
    setSheetOpen(false);
    setMenuOpen(false);
    const params = new URLSearchParams(searchParams.toString());
    if (next === "main") params.delete("tab");
    else params.set("tab", next);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  }

  async function handleLogout() {
    setMenuOpen(false);
    setSheetOpen(false);
    await logout();
    setTier(null);
    setOrders([]);
    setCharges([]);
    setTab("main");
    setMsg(null);
  }

  async function buyProduct(productId: string) {
    if (!user) {
      requireLogin();
      return;
    }
    if (needDiscord) {
      setDiscordGate(true);
      return;
    }
    setBuyBusyId(productId);
    setPurchaseError(null);
    setPurchaseCode(null);
    setPurchasePending(false);
    setCopiedPurchase(false);
    try {
      const res = await fetch("/api/purchase/points", {
        method: "POST",
        headers: { ...shopHeaders(shopSlug), "Content-Type": "application/json" },
        body: JSON.stringify({ productId }),
      });
      const data = await res.json();
      if (data?.code === "discord_link_required") setDiscordGate(true);
      if (!res.ok) throw new Error(data.error);
      const order = data.order as { status?: string; dispensedCode?: string | null };
      if (order?.status === "awaiting_fulfillment") {
        setPurchasePending(true);
        setPurchaseCode(
          order.dispensedCode ||
            pendingText([data.order]),
        );
      } else {
        setPurchaseCode(order?.dispensedCode ?? null);
      }
      await refresh();
      await loadProfile();
    } catch (err) {
      setPurchaseError(err instanceof Error ? err.message : "구매 실패");
    } finally {
      setBuyBusyId(null);
    }
  }

  async function copyPurchaseCode() {
    if (!purchaseCode) return;
    try {
      await navigator.clipboard.writeText(purchaseCode);
      setCopiedPurchase(true);
      setTimeout(() => setCopiedPurchase(false), 1600);
    } catch {
      /* ignore */
    }
  }

  async function saveNickname(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    const res = await postUser(shopSlug, { action: "update-profile", name: nickname });
    const data = await res.json();
    setMsg(res.ok ? "저장했어요." : (data.error ?? "변경 실패"));
    setSaving(false);
    if (res.ok) await refresh();
  }

  async function changeEmail(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    const res = await postUser(shopSlug, {
      action: "change-email",
      newEmail,
      password: emailPassword,
    });
    const data = await res.json();
    setMsg(res.ok ? "이메일을 변경했어요." : (data.error ?? "변경 실패"));
    setSaving(false);
    if (res.ok) {
      setNewEmail("");
      setEmailPassword("");
      await refresh();
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    const res = await postUser(shopSlug, {
      action: "change-password",
      currentPassword,
      newPassword,
    });
    const data = await res.json();
    setMsg(res.ok ? "비밀번호를 변경했어요." : (data.error ?? "변경 실패"));
    setSaving(false);
    if (res.ok) {
      setCurrentPassword("");
      setNewPassword("");
    }
  }

  async function copyCode(orderId: string, code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(orderId);
      window.setTimeout(() => setCopiedId((cur) => (cur === orderId ? null : cur)), 1800);
    } catch {
      setMsg("복사에 실패했어요");
    }
  }

  const reduceMotion = useReducedMotion();
  const tabTransition = reduceMotion ? { duration: 0 } : { duration: 0.26, ease: [0.22, 1, 0.36, 1] as const };

  function trackPointer(e: React.PointerEvent<HTMLDivElement>) {
    if (reduceMotion || e.pointerType !== "mouse") return;
    rootRef.current?.style.setProperty("--mx", `${e.clientX}px`);
    rootRef.current?.style.setProperty("--my", `${e.clientY}px`);
  }

  const meta = META[tab];
  const navItem = nav.find((n) => n.id === tab);
  const menu = nav.filter((n) => !inShop(n));
  const menuTab: UserTab = navItem && inShop(navItem) ? "products" : tab;
  const TabIcon = navItem?.icon ?? Home;
  const initial = (displayName || viewer.email).slice(0, 1).toUpperCase();
  const msgIsError = msg ? /실패|오류|없|못/.test(msg) : false;
  const dockSide: { id: UserTab; label: string; icon: typeof Home }[][] = [
    [
      { id: "main", label: "홈", icon: Home },
      { id: "products", label: "쇼핑", icon: Package },
    ],
    [{ id: "attendance", label: "출석", icon: CalendarCheck }],
  ];

  return (
    <div ref={rootRef} className="udash udx mfa-light" onPointerMove={trackPointer}>
      <WelcomeSplash name={user ? displayName : null} ready={!loading} />
      <div className="mf-bg" aria-hidden>
        <span className="mf-bg-grid" />
        <span className="mf-bg-orb is-a" />
        <span className="mf-bg-orb is-b" />
        <span className="mf-bg-noise" />
        <span className="mf-bg-spot" />
      </div>

      <aside className="udx-side" aria-label="마이페이지 메뉴">
        <button type="button" className="udx-side-brand" onClick={() => switchTab("main")}>
          <span className="udx-side-logo">
            <VendixLogo size={30} priority />
          </span>
          <span className="min-w-0">
            <b>DOES</b>
            <small>{shopName}</small>
          </span>
        </button>

        <button type="button" className="udx-side-wallet" onClick={() => switchTab("charge")}>
          <span className="min-w-0">
            <small>보유 포인트</small>
            <b className="tabular-nums"><AnimatedNumber value={viewer.points} format={formatKRW} /></b>
          </span>
          <span className="udx-side-wallet-cta">
            충전
            <ChevronRight className="size-3.5" />
          </span>
        </button>

        <nav className="udx-side-nav" aria-label="마이페이지">
          {menu.map((item, i) => {
            const Icon = item.icon;
            const active = menuTab === item.id;
            const header = item.group && item.group !== menu[i - 1]?.group ? item.group : null;
            return (
              <Fragment key={item.id}>
              {header ? <p className="udx-side-group">{header}</p> : null}
              <button
                type="button"
                onClick={() => switchTab(item.id)}
                className={`udx-side-item ${active ? "is-on" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                {active ? (
                  <motion.span
                    layoutId="udx-side-pill"
                    className="udx-side-pill"
                    transition={{ type: "spring", stiffness: 520, damping: 40 }}
                  />
                ) : null}
                <Icon className="relative size-[18px]" />
                <span className="relative">{item.label}</span>
                {item.id === "attendance" && !active && !attendedToday ? <i className="udx-side-dot" aria-hidden /> : null}
              </button>
              </Fragment>
            );
          })}
        </nav>

        <div className="udx-side-foot">
          <button type="button" className="udx-side-me" onClick={() => switchTab("account")}>
            <span className="udx-avatar">{initial}</span>
            <span className="min-w-0">
              <b>{displayName}</b>
              <small>{user?.discordUsername ? "Discord 연동됨" : viewer.email}</small>
            </span>
            <Settings className="ml-auto size-4 shrink-0 opacity-50" />
          </button>
          <button
            type="button"
            className="udx-side-logout"
            onClick={() => (isGuest ? requireLogin() : void handleLogout())}
          >
            <LogOut className="size-4" />
            {isGuest ? "로그인" : "로그아웃"}
          </button>
        </div>
      </aside>

      <header className="udx-bar">
        <div className="udx-bar-inner">
          <button type="button" className="mf-logo" onClick={() => switchTab("main")}>
            <span className="mf-logo-mark">
              <VendixLogo size={34} priority />
            </span>
            <span className="mf-logo-word">DOES</span>
          </button>

          <nav className="udx-crumb" aria-label="현재 위치">
            <button type="button" onClick={() => switchTab("main")}>
              {shopName}
            </button>
            {navItem?.group ? (
              <>
                <ChevronRight className="size-3.5" aria-hidden />
                <span>{inShop(navItem) ? "쇼핑" : navItem.group}</span>
              </>
            ) : null}
            <ChevronRight className="size-3.5" aria-hidden />
            <b>{navItem?.label ?? meta.title}</b>
          </nav>

          <div className="udx-bar-right">
            <nav className="udx-toplinks udx-hide-m" aria-label="바로가기">
              <button type="button" className={tab === "products" ? "is-on" : ""} onClick={() => switchTab("products")}>
                제품
              </button>
              <button type="button" className={tab === "tutorial" ? "is-on" : ""} onClick={() => switchTab("tutorial")}>
                튜토리얼
              </button>
            </nav>
            <button
              type="button"
              className="udx-round udx-hide-m"
              aria-label="고객지원"
              title="고객지원"
              onClick={() => window.dispatchEvent(new Event("does-open-inquiry"))}
            >
              <Headphones className="size-[18px]" />
            </button>
            <div className="relative">
              <button
                type="button"
                className="udx-round"
                aria-label="알림"
                title="알림"
                aria-expanded={bellOpen}
                onClick={() => setBellOpen((v) => !v)}
              >
                <Bell className="size-[18px]" />
                {restockNotes.length > 0 ? <i className="udx-bell-dot" aria-hidden /> : null}
              </button>
              <AnimatePresence>
                {bellOpen ? (
                  <>
                    <button type="button" className="udx-menu-scrim" aria-label="닫기" onClick={() => setBellOpen(false)} />
                    <motion.div
                      className="udx-menu udx-bell"
                      initial={{ opacity: 0, y: -6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.98 }}
                      transition={{ duration: 0.18 }}
                    >
                      <p className="udx-bell-head">
                        알림 <em>{restockNotes.length}</em>
                      </p>
                      {restockNotes.length === 0 ? (
                        <p className="udx-bell-empty">새 알림이 없어요</p>
                      ) : (
                        restockNotes.slice(0, 6).map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            className="udx-bell-item"
                            onClick={() => {
                              setBellOpen(false);
                              switchTab("products");
                            }}
                          >
                            <b>{n.title}</b>
                            {n.body ? <small>{n.body}</small> : null}
                          </button>
                        ))
                      )}
                    </motion.div>
                  </>
                ) : null}
              </AnimatePresence>
            </div>
            <Link href="/verify" className="udx-round udx-hide-m" aria-label="서버 인증" title="서버 인증">
              <ShieldCheck className="size-[18px]" />
            </Link>
            <button
              type="button"
              className="udx-round udx-hide-m"
              onClick={() => saveDarkTheme(!darkTheme)}
              aria-label={themeLabel}
              title={themeLabel}
            >
              <ThemeIcon className="size-[18px]" />
            </button>
            <motion.button
              type="button"
              className="udx-coin udx-coin-compact"
              onClick={() => switchTab("charge")}
              whileTap={{ scale: 0.96 }}
            >
              <span className="udx-coin-icon">
                <Coins className="size-3.5" />
              </span>
              <span className="tabular-nums"><AnimatedNumber value={viewer.points} format={formatKRW} intro={false} /></span>
            </motion.button>
            <div className="relative">
              <button
                type="button"
                className="udx-avatar"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="내 계정"
                aria-expanded={menuOpen}
              >
                {initial}
              </button>
              <AnimatePresence>
                {menuOpen ? (
                  <>
                    <button
                      type="button"
                      className="udx-menu-scrim"
                      aria-label="닫기"
                      onClick={() => setMenuOpen(false)}
                    />
                    <motion.div
                      className="udx-menu"
                      initial={{ opacity: 0, y: -8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.97 }}
                      transition={{ type: "spring", stiffness: 480, damping: 34 }}
                    >
                      <div className="udx-menu-me">
                        <span className="udx-avatar is-lg">{initial}</span>
                        <span className="min-w-0">
                          <b>{displayName}</b>
                          <small>{user?.discordUsername ? "Discord 연동됨" : viewer.email}</small>
                        </span>
                      </div>
                      <button type="button" onClick={() => switchTab("account")}>
                        <Settings className="size-4" />
                        계정 설정
                        <ChevronRight className="ml-auto size-4 opacity-50" />
                      </button>
                      <button type="button" onClick={() => switchTab("history")}>
                        <Receipt className="size-4" />
                        이용 내역
                        <ChevronRight className="ml-auto size-4 opacity-50" />
                      </button>
                      <Link href="/verify">
                        <ShieldCheck className="size-4" />
                        서버 인증
                        <ChevronRight className="ml-auto size-4 opacity-50" />
                      </Link>
                      <button
                        type="button"
                        className={isGuest ? undefined : "is-danger"}
                        onClick={() => (isGuest ? requireLogin() : void handleLogout())}
                      >
                        <LogOut className="size-4" />
                        {isGuest ? "로그인" : "로그아웃"}
                      </button>
                    </motion.div>
                  </>
                ) : null}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </header>

      <main className="udx-main" data-tab={tab}>
        <nav ref={catsRef} className="udx-cats" aria-label="카테고리">
          {catStrip.map((c) => {
            const Icon = c.icon;
            return (
              <button key={c.key} type="button" className={c.on ? "is-on" : ""} onClick={c.go}>
                <Icon className="size-4" />
                {c.label}
              </button>
            );
          })}
        </nav>
        {needDiscord ? (
          <div className="udx-discord-gate" role="alert">
            <span className="udx-discord-gate-icon">
              <Link2 className="size-5" />
            </span>
            <div className="min-w-0">
              <b>디스코드 연동이 필요해요</b>
              <p>상품을 구매하려면 디스코드 계정을 연동해 주세요. 예전에 디스코드로 쓰던 계정이면 포인트와 내역이 합쳐져요.</p>
            </div>
            <a href={discordLinkHref} className="udx-discord-btn">
              디스코드 연동하기
            </a>
          </div>
        ) : null}

        {tab !== "main" ? (
          <AnimatePresence mode="wait" initial={false}>
            <motion.section
              key={tab}
              className="udx-hero"
              initial={reduceMotion ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -10 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            >
              <motion.span
                className="udx-hero-icon"
                initial={reduceMotion ? false : { scale: 0.4, rotate: -30 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 380, damping: 18, delay: 0.05 }}
              >
                <TabIcon className="size-6" />
              </motion.span>
              <div className="min-w-0">
                <h1>{meta.title}</h1>
                <span className="mf-product-chip">
                  <BadgeCheck />
                  {shopName}
                </span>
                <p className="udx-sub">{meta.sub}</p>
              </div>
            </motion.section>
          </AnimatePresence>
        ) : null}

        {loading ? (
          <div className="ux-page-skel" aria-busy="true">
            <BrandLoader />
            <span className="ux-skel h-28" />
            <div className="ux-page-skel-row">
              <span className="ux-skel h-20" />
              <span className="ux-skel h-20" />
              <span className="ux-skel h-20" />
            </div>
            <span className="ux-skel h-56" />
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              className={tab === "main" ? undefined : `ud-tab ${SPLIT_TABS.has(tab) ? "ux-split" : ""}`}
              initial={reduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -4, transition: { duration: 0.12 } }}
              transition={tabTransition}
            >
              <div className="ux-split-main">
              {tab === "main" && (
                <UserHomeTab
                  userName={viewer.name}
                  shopName={shopName}
                  welcomeMessage={welcomeMessage}
                  points={viewer.points}
                  totalCharged={viewer.totalCharged}
                  tier={tier}
                  tierLoading={profileLoading}
                  recentOrders={recentOrders}
                  ordersLoading={profileLoading}
                  activeEvents={activeEvents}
                  products={products}
                  restockNotes={restockNotes}
                  shopSlug={shopSlug}
                  onPointsChange={(pts) => {
                    void refresh();
                    setMsg(`포인트 ${pts.toLocaleString()}P`);
                  }}
                  onSwitchTab={switchTab}
                />
              )}

              {tab === "products" && (
                <>
                  <ShopProductsTab
                    shopSlug={shopSlug}
                    products={products}
                    eventByProduct={eventByProduct}
                    filteredProducts={filteredProducts}
                    productQuery={productQuery}
                    productCategory={productCategory}
                    productSort={productSort}
                    productCategories={productCategories}
                    productSection={productSection}
                    sectionCounts={sectionCounts}
                    onSectionChange={(v) => {
                      setProductSection(v);
                      setProductCategory("all");
                    }}
                    shopName={shopName}
                    salesCounts={salesCounts}
                    shopSummary={shopSummary}
                    liveStock={liveStock}
                    wishlistIds={wishlistIds}
                    tier={tier}
                    onQueryChange={setProductQuery}
                    onCategoryChange={setProductCategory}
                    onSortChange={setProductSort}
                    onToggleWishlist={(id) => void toggleWishlist(id)}
                    userPoints={viewer.points}
                    buyBusyId={buyBusyId}
                    purchaseCode={purchaseCode}
                    purchasePending={purchasePending}
                    purchaseError={purchaseError}
                    copiedPurchase={copiedPurchase}
                    onBuy={(id) => void buyProduct(id)}
                    onCopyCode={() => void copyPurchaseCode()}
                    onAddToCart={(id) => {
                      if (!user) {
                        requireLogin();
                        return;
                      }
                      addToCart(shopSlug, id);
                      setCartTick((n) => n + 1);
                      setMsg("장바구니에 담았어요");
                    }}
                    onGift={(id) => {
                      if (!user) {
                        requireLogin();
                        return;
                      }
                      setGiftProduct(products.find((p) => p.id === id) ?? null);
                    }}
                  />
                  {user ? (
                  <ShopCartBar
                    key={cartTick}
                    shopSlug={shopSlug}
                    products={products}
                    eventByProduct={eventByProduct}
                    tier={tier}
                    userPoints={viewer.points}
                    onPurchased={(codes, pending) => {
                      if (codes.length === 0) {
                        setPurchasePending(true);
                        setPurchaseCode(pending);
                        setMsg("지급대기로 접수됐어요");
                      } else {
                        setPurchasePending(false);
                        setPurchaseCode(codes.join("\n"));
                        setMsg(pending ? `${codes.length}개는 바로 지급됐어요. ${pending}` : `${codes.length}개 구매 완료`);
                      }
                      void refresh();
                      void loadProfile();
                    }}
                  />
                  ) : null}
                </>
              )}

              {user && giftProduct ? (
                <GiftModal
                  key={giftProduct.id}
                  shopSlug={shopSlug}
                  product={giftProduct}
                  price={calcProductPrice(giftProduct, tier, eventByProduct.get(giftProduct.id) ?? null).finalPrice}
                  points={viewer.points}
                  onClose={() => setGiftProduct(null)}
                  onSent={() => {
                    void refresh();
                    void loadProfile();
                  }}
                />
              ) : null}

              {user && tab === "pointgift" ? (
                <UserPointGiftTab
                  shopSlug={shopSlug}
                  points={viewer.points}
                  onSent={() => {
                    void refresh();
                    void loadProfile();
                  }}
                />
              ) : null}

              {isGuest && LOGIN_TABS.has(tab) ? (
                <section className="ux-guest">
                  <div className="ux-guest-intro">
                    <GeoPlaceholder seed={tab} className="ux-guest-art" />
                    <LoginRequiredNotice />
                  </div>
                  <div className="ux-guest-login">
                    <UserAuthPanel shopSlug={shopSlug} hideGuest />
                  </div>
                </section>
              ) : null}


              {user && tab === "charge" && (
                <div className="user-mypage-charge w-full">
                  <ChargePageClient
                    shopSlug={shopSlug}
                    bank={bank}
                    minChargeAmount={minChargeAmount}
                    depositSuffixPhrase={depositSuffixPhrase}
                    cultureGiftEnabled={cultureGiftEnabled}
                    nowpaymentsEnabled={nowpaymentsEnabled}
                    embedded
                  />
                </div>
              )}

              {tab === "rental" && (
                <div className="w-full">
                  <RentalClient />
                </div>
              )}

              {tab === "season" && (
                <div className="w-full">
                  <SeasonPassClient />
                </div>
              )}

              {tab === "dosmarket" && (
                <div className="w-full">
                  <DosMarketHub shopSlug={shopSlug} />
                </div>
              )}

              {user && tab === "gugo" && (
                <div className="w-full">
                  <GugoClient />
                </div>
              )}

              {tab === "market" && (
                <div className="w-full space-y-4">
                  <MarketChartClient />
                  <MockStockClient />
                </div>
              )}

              {user && tab === "coin" && (
                <div className="w-full">
                  <CoinTradeClient />
                </div>
              )}

              {user && tab === "history" && (
                <UserHistoryTab
                  shopSlug={shopSlug}
                  onReviewed={() => void loadProfile()}
                  loading={profileLoading}
                  orders={orders}
                  charges={charges}
                  monthlyReport={monthlyReport}
                  copiedId={copiedId}
                  onCopyCode={(id, code) => void copyCode(id, code)}
                />
              )}

              {user && tab === "account" && (
                <UserAccountTab
                  shopSlug={shopSlug}
                  user={user}
                  tier={tier}
                  saving={saving}
                  nickname={nickname}
                  newEmail={newEmail}
                  emailPassword={emailPassword}
                  currentPassword={currentPassword}
                  newPassword={newPassword}
                  loginHistory={loginHistory}
                  sessions={sessions}
                  onNicknameChange={setNickname}
                  onNewEmailChange={setNewEmail}
                  onEmailPasswordChange={setEmailPassword}
                  onCurrentPasswordChange={setCurrentPassword}
                  onNewPasswordChange={setNewPassword}
                  onSaveNickname={(e) => void saveNickname(e)}
                  onChangeEmail={(e) => void changeEmail(e)}
                  onChangePassword={(e) => void changePassword(e)}
                  onDiscordRefresh={() => void refresh()}
                  onRevokeSession={(id) => void revokeSession(id)}
                  onRevokeOtherSessions={() => void revokeOtherSessions()}
                />
              )}

              {tab === "leaderboard" && (
                <UserLeaderboardTab
                  shopSlug={shopSlug}
                  onOpenAttendance={() => switchTab("attendance")}
                />
              )}

              {user && tab === "attendance" && (
                <UserAttendanceTab
                  shopSlug={shopSlug}
                  onClaimed={(pts) => {
                    setAttendedToday(true);
                    setMsg(`포인트 ${pts.toLocaleString()}P`);
                  }}
                />
              )}

              {tab === "quiz" && (
                <UserQuizTab
                  shopSlug={shopSlug}
                  onReward={(_balance, reward) => {
                    void refresh();
                    setMsg(`퀴즈 정답 +${reward.toLocaleString()}P`);
                  }}
                />
              )}

              {tab === "verify" && <UserVerifyTab orders={orders} loggedIn={Boolean(user)} />}
              {tab === "otp" && <UserOtpTab />}
              {(tab === "nitro" || tab === "boost" || tab === "rdeco") && (
                <UserDiscordGoodsTab key={tab} kind={tab} shopSlug={shopSlug} products={products} tier={tier} eventByProduct={eventByProduct} />
              )}
              {tab === "deco" && (
                <UserDecoTab
                  shopSlug={shopSlug}
                  points={viewer.points}
                  avatar={user?.avatar ?? null}
                  loggedIn={!isGuest}
                  onLogin={requireLogin}
                  onCharge={() => switchTab("charge")}
                  onBought={() => {
                    void refresh();
                    void loadProfile();
                  }}
                />
              )}

              {tab === "advent" && (
                <UserAdventTab
                  shopSlug={shopSlug}
                  onShop={() => switchTab("products")}
                  onPointsChange={() => void loadProfile()}
                />
              )}

              {tab === "holiday" && <SeasonCheckinCalendar shopSlug={shopSlug} variant="tab" onPointsChange={() => void loadProfile()} />}

              {tab === "referral" && user ? (
                <section className="mf-card p-5 sm:p-6">
                  <UserReferralPanel shopSlug={shopSlug} onApplied={() => void loadProfile()} />
                </section>
              ) : null}

              {tab === "tutorial" && <UserTutorialTab shopSlug={shopSlug} />}

              {tab === "reviews" && <UserReviewsTab shopSlug={shopSlug} />}

              {tab === "premium" && user ? <VipCard /> : null}
              {tab === "premium" && (
                <UserPremiumTab
                  shopSlug={shopSlug}
                  loggedIn={Boolean(user)}
                  onPointsChanged={() => void loadProfile()}
                  onGoCharge={() => switchTab("charge")}
                />
              )}

              {user && tab === "island" && <UserIslandTab shopSlug={shopSlug} userName={user.name || user.email} />}
              </div>
              {SPLIT_TABS.has(tab) ? <PageAside tab={tab} onSwitchTab={(t) => switchTab(t as UserTab)} /> : null}
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      <footer className="mf-footer">
        <span>DOES</span>
        <span className="mf-muted">{shopName}의 안전한 자동 결제</span>
      </footer>

      <AnimatePresence>
        {discordGate && needDiscord ? (
          <motion.div
            className="udx-gate-back"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => e.target === e.currentTarget && setDiscordGate(false)}
          >
            <motion.div
              className="udx-gate-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="udx-gate-title"
              initial={reduceMotion ? false : { opacity: 0, y: 24, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: 12, scale: 0.97 }}
              transition={{ type: "spring", stiffness: 420, damping: 32 }}
            >
              <button type="button" className="udx-gate-x" onClick={() => setDiscordGate(false)} aria-label="닫기">
                <X className="size-4" />
              </button>
              <span className="udx-gate-icon">
                <Link2 className="size-7" />
              </span>
              <h2 id="udx-gate-title">디스코드를 연동해 주세요</h2>
              <p>
                DOES 상점은 디스코드 연동 후에 상품을 구매할 수 있어요.
                <br />
                예전에 디스코드로 로그인하던 계정이면 포인트와 구매 내역이 지금 계정으로 합쳐져요.
              </p>
              <a href={discordLinkHref} className="udx-discord-btn is-lg">
                디스코드 연동하기
              </a>
              <button type="button" className="udx-gate-later" onClick={() => setDiscordGate(false)}>
                나중에 할게요
              </button>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {loginOpen && isGuest ? (
          <motion.div
            className="udx-gate-back"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => e.target === e.currentTarget && setLoginOpen(false)}
          >
            <motion.div
              className="udx-gate-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="udx-login-title"
              initial={reduceMotion ? false : { opacity: 0, y: 24, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: 12, scale: 0.97 }}
              transition={{ type: "spring", stiffness: 420, damping: 32 }}
            >
              <button type="button" className="udx-gate-x" onClick={() => setLoginOpen(false)} aria-label="닫기">
                <X className="size-4" />
              </button>
              <h2 id="udx-login-title" className="sr-only">로그인이 필요합니다</h2>
              <LoginRequiredNotice className="w-full" />
              <div className="mt-4 w-full text-left">
                <UserAuthPanel shopSlug={shopSlug} hideGuest />
              </div>
              <button type="button" className="udx-gate-later" onClick={() => setLoginOpen(false)}>
                계속 둘러보기
              </button>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {msg ? (
          <motion.div
            key={msg}
            role="status"
            className={`udx-toast ${msgIsError ? "is-error" : ""}`}
            initial={{ opacity: 0, y: 24, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 460, damping: 30 }}
          >
            {msgIsError ? <AlertCircle className="size-4" /> : <CheckCircle2 className="size-4" />}
            {msg}
          </motion.div>
        ) : null}
      </AnimatePresence>

      <nav className="udx-dock" aria-label="바로가기">
        {dockSide[0].map((item) => (
          <DockButton key={item.id} item={item} active={tab === item.id} onClick={() => switchTab(item.id)} />
        ))}
        <motion.button
          type="button"
          className={`udx-dock-main ${tab === "charge" ? "is-on" : ""}`}
          onClick={() => switchTab("charge")}
          whileTap={{ scale: 0.92 }}
          aria-label="충전"
        >
          <Coins className="size-6" />
        </motion.button>
        {dockSide[1].map((item) => (
          <DockButton key={item.id} item={item} active={tab === item.id} onClick={() => switchTab(item.id)} />
        ))}
        <DockButton
          item={{ id: "main", label: "메뉴", icon: LayoutGrid }}
          active={sheetOpen}
          onClick={() => setSheetOpen(true)}
        />
      </nav>

      <AnimatePresence>
        {sheetOpen ? (
          <>
            <motion.button
              type="button"
              aria-label="메뉴 닫기"
              className="udx-scrim"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSheetOpen(false)}
            />
            <motion.div
              className="udx-sheet"
              role="dialog"
              aria-label="전체 메뉴"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 38 }}
              drag="y"
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.6 }}
              onDragEnd={(_, info) => {
                if (info.offset.y > 90 || info.velocity.y > 600) setSheetOpen(false);
              }}
            >
              <span className="udx-sheet-grip" />
              <div className="udx-sheet-me">
                <span className="udx-avatar is-lg">{initial}</span>
                <span className="min-w-0 flex-1">
                  <b>{displayName}</b>
                  <small>{user?.discordUsername ? "Discord 연동됨" : viewer.email}</small>
                </span>
                <button type="button" className="udx-round" onClick={() => saveDarkTheme(!darkTheme)} aria-label={themeLabel} title={themeLabel}>
                  <ThemeIcon className="size-4" />
                </button>
                <button type="button" className="udx-round" onClick={() => setSheetOpen(false)} aria-label="닫기">
                  <X className="size-4" />
                </button>
              </div>
              <button type="button" className="udx-sheet-wallet" onClick={() => switchTab("charge")}>
                <span>
                  <small>보유 포인트</small>
                  <b className="tabular-nums"><AnimatedNumber value={viewer.points} format={formatKRW} /></b>
                </span>
                <span className="udx-sheet-wallet-cta">
                  <Coins className="size-4" />
                  충전
                </span>
              </button>
              <div className="udx-sheet-grid">
                {menu.map((item, i) => {
                  const Icon = item.icon;
                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      className={menuTab === item.id ? "is-on" : ""}
                      onClick={() => switchTab(item.id)}
                      initial={reduceMotion ? false : { opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.06 + i * 0.03, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                    >
                      <span>
                        <Icon className="size-5" />
                      </span>
                      {item.label}
                    </motion.button>
                  );
                })}
                <motion.div
                  initial={reduceMotion ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.06 + nav.length * 0.03, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                >
                  <Link href="/verify">
                    <span>
                      <ShieldCheck className="size-5" />
                    </span>
                    인증
                  </Link>
                </motion.div>
              </div>
              <button
                type="button"
                className="udx-sheet-logout"
                onClick={() => (isGuest ? requireLogin() : void handleLogout())}
              >
                <LogOut className="size-4" />
                {isGuest ? "로그인" : "로그아웃"}
              </button>
            </motion.div>
          </>
        ) : null}
      </AnimatePresence>

      <ShopInquiryChatWidget shopSlug={shopSlug} shopName={shopName} />
    </div>
  );
}

function DockButton({
  item,
  active,
  onClick,
}: {
  item: { id: UserTab; label: string; icon: typeof Home };
  active: boolean;
  onClick: () => void;
}) {
  const Icon = item.icon;
  return (
    <button type="button" className={`udx-dock-btn ${active ? "is-on" : ""}`} onClick={onClick}>
      {active ? (
        <motion.span
          layoutId="udx-dock-pill"
          className="udx-dock-pill"
          transition={{ type: "spring", stiffness: 520, damping: 40 }}
        />
      ) : null}
      <Icon className="relative size-[19px]" />
      <span className="relative">{item.label}</span>
    </button>
  );
}

export type { UserOrder, UserCharge, UserTab } from "./user-dashboard-types";
