import { ASSET_ORIGIN } from "@/lib/domain";

/**
 * 고정 그림(패널 배너 · 기다리는 화면 · 뽑기와 채굴 결과)을 흑백 로그 카드 GIF 로.
 * 주소: /api/discord/card/<이름>[-숫자].gif — 이름은 아래 목록에 있는 것만 그린다.
 */
type Preset = {
  pill: string;
  tag: string;
  title: string;
  big: string;
  unit?: string;
  chip?: string;
  action: string;
  decor: "box" | "diamond" | "door" | "coin" | "chart" | "star" | "ticket" | "shield" | "pick";
};

const nf = (n: number) => Math.round(n).toLocaleString("ko-KR");

const FIXED: Record<string, Preset> = {
  "checkin-wait": { pill: "출석", tag: "출석 체크", title: "출석 상자를 여는 중", big: "잠시만요", action: "곧 결과가 나와요", decor: "box" },
  "gamble-wait": { pill: "도박", tag: "슬롯", title: "슬롯을 돌리는 중", big: "잠시만요", action: "곧 결과가 나와요", decor: "coin" },
  "gacha-wait": { pill: "랜덤뽑기", tag: "랜덤뽑기", title: "뽑는 중", big: "잠시만요", action: "곧 결과가 나와요", decor: "star" },
  "mine-wait": { pill: "다이아 캐기", tag: "채굴", title: "곡괭이질 하는 중", big: "잠시만요", action: "곧 결과가 나와요", decor: "pick" },
  gacha: { pill: "랜덤뽑기", tag: "랜덤뽑기", title: "오늘의 행운을 뽑아 보세요", big: "랜덤뽑기", action: "잔액에서 바로 차감돼요", decor: "star" },
  "gacha-win": { pill: "뽑기 결과", tag: "당첨", title: "상품에 당첨됐어요", big: "당첨", action: "관리자가 확인 후 지급해 드려요", decor: "star" },
  "gacha-points": { pill: "뽑기 결과", tag: "당첨", title: "포인트에 당첨됐어요", big: "당첨", action: "잔액에 바로 들어갔어요", decor: "coin" },
  "gacha-none": { pill: "뽑기 결과", tag: "꽝", title: "다음에 다시 도전해요", big: "꽝", action: "아쉬워요", decor: "star" },
  "gacha-mc": { pill: "뽑기 결과", tag: "당첨", title: "마인크래프트 계정 당첨", big: "당첨", action: "관리자가 확인 후 지급해 드려요", decor: "diamond" },
  "raffle-nitro": { pill: "추첨 결과", tag: "당첨", title: "디스코드 니트로 당첨", big: "니트로", action: "관리자가 확인 후 지급해 드려요", decor: "diamond" },
  "raffle-mc": { pill: "추첨 결과", tag: "당첨", title: "마인크래프트 계정 당첨", big: "계정", action: "관리자가 확인 후 지급해 드려요", decor: "diamond" },
  "raffle-charge": { pill: "추첨 결과", tag: "당첨", title: "충전 상품권 당첨", big: "충전권", action: "관리자가 확인 후 지급해 드려요", decor: "coin" },
  "raffle-none": { pill: "추첨 결과", tag: "꽝", title: "다음에 다시 도전해요", big: "꽝", action: "아쉬워요", decor: "star" },
  ticket: { pill: "문의", tag: "문의 대기", title: "문의 순서를 기다리는 중", big: "티켓", action: "관리자가 순서대로 답해 드려요", decor: "ticket" },
  "ticket-ai": { pill: "문의", tag: "문의 접수", title: "무엇을 도와드릴까요", big: "문의", action: "궁금한 점을 적어 주세요", decor: "ticket" },
  inquiry: { pill: "문의", tag: "문의하기", title: "버튼을 눌러 티켓을 열어 주세요", big: "문의", action: "관리자가 순서대로 답해 드려요", decor: "ticket" },
  welcome: { pill: "입장 로그", tag: "새 멤버", title: "DOES 에 오신 걸 환영해요", big: "환영해요", action: "바로가기에서 시작해 보세요", decor: "door" },
  stock: { pill: "재고 현황", tag: "재고 현황", title: "지금 살 수 있는 상품", big: "재고", action: "버튼을 누르면 바로 확인돼요", decor: "box" },
  "stock-board": { pill: "재고 입고", tag: "재고 입고", title: "새 재고가 들어왔어요", big: "입고", action: "지금 바로 살 수 있어요", decor: "box" },
  "stock-request": { pill: "재입고 요청", tag: "재입고 요청", title: "원하는 상품을 알려 주세요", big: "요청", action: "들어오면 바로 알려 드려요", decor: "box" },
  referral: { pill: "추천인", tag: "추천인", title: "친구를 초대하고 포인트 받기", big: "추천", action: "추천 코드를 공유해 보세요", decor: "door" },
  "invite-event": { pill: "초대 이벤트", tag: "초대 이벤트", title: "친구를 초대하면 보상을 드려요", big: "초대", action: "초대 링크를 만들어 공유해 보세요", decor: "door" },
  "invite-rank": { pill: "초대 랭킹", tag: "초대 랭킹", title: "이번 달 초대 순위", big: "랭킹", action: "1시간마다 갱신돼요", decor: "chart" },
  "number-guess": { pill: "숫자 맞히기", tag: "숫자 맞히기", title: "숫자를 맞히면 상품을 드려요", big: "?", action: "채팅에 숫자를 적어 보세요", decor: "star" },
  "number-guess-win": { pill: "숫자 맞히기", tag: "정답", title: "정답자가 나왔어요", big: "정답", action: "티켓을 열어 상품을 받아 가세요", decor: "star" },
  purchase: { pill: "구매 로그", tag: "구매 완료", title: "구매해 주셔서 감사해요", big: "감사해요", action: "상품은 바로 지급돼요", decor: "box" },
  "fresh-mfa": { pill: "MFA 계정", tag: "새 재고", title: "MFA 풀액세스 계정", big: "MFA", action: "구매하면 바로 지급돼요", decor: "diamond" },
  capes: { pill: "망토 계정", tag: "망토", title: "망토 계정 모음", big: "망토", action: "구매하면 바로 지급돼요", decor: "diamond" },
  giveaway: { pill: "이벤트", tag: "진행 중", title: "경품 이벤트", big: "참여", action: "버튼을 눌러 참여해 주세요", decor: "star" },
  "giveaway-end": { pill: "이벤트", tag: "종료", title: "경품 이벤트가 끝났어요", big: "발표", action: "당첨자를 확인해 주세요", decor: "star" },
  verify: { pill: "인증", tag: "인증하기", title: "버튼 한 번으로 인증하고 채널 열기", big: "인증", action: "인증하면 모든 채널이 열려요", decor: "shield" },
  banner: { pill: "DOES", tag: "DOES", title: "마인크래프트 상점", big: "DOES", action: "doesmc.xyz", decor: "box" },
  "admin-online": { pill: "서버 상태", tag: "접속 중", title: "관리자가 접속해 있어요", big: "온라인", action: "문의하면 바로 답해 드려요", decor: "shield" },
  "admin-idle": { pill: "서버 상태", tag: "자리 비움", title: "관리자가 잠시 자리를 비웠어요", big: "자리 비움", action: "돌아오면 답해 드려요", decor: "shield" },
  "admin-offline": { pill: "서버 상태", tag: "오프라인", title: "관리자가 접속해 있지 않아요", big: "오프라인", action: "남겨 주시면 확인 후 답해 드려요", decor: "shield" },
};

/** 숫자가 붙는 결과 카드 (금액은 주소에 들어 있어 위조해도 그림만 바뀐다 — 실제 지급과는 무관) */
function numbered(name: string, n: number): Preset | null {
  if (name === "mine")
    return n > 0
      ? { pill: "채굴 결과", tag: "채굴 성공", title: "다이아를 캤어요", big: `+${nf(n)}`, unit: "원", action: "잔액에 바로 들어갔어요", decor: "diamond" }
      : { pill: "채굴 결과", tag: "꽝", title: "돌멩이가 나왔어요", big: "꽝", action: "내일 다시 도전해 보세요", decor: "pick" };
  if (name === "checkin" || name === "jackpot")
    return { pill: "출석", tag: name === "jackpot" ? "대박" : "출석 완료", title: name === "jackpot" ? "출석 대박이 터졌어요" : "오늘도 출석했어요", big: `+${nf(n)}`, unit: "P", action: "내일 또 만나요", decor: name === "jackpot" ? "diamond" : "box" };
  if (name === "gamble-w" || name === "gamble-l")
    return { pill: "도박", tag: name === "gamble-w" ? "승리" : "패배", title: name === "gamble-w" ? "슬롯이 맞았어요" : "이번엔 아쉬워요", big: `${name === "gamble-w" ? "+" : "-"}${nf(n)}`, unit: "P", action: name === "gamble-w" ? "포인트가 들어갔어요" : "다음에 다시 도전해 보세요", decor: "coin" };
  return null;
}

export function presetCardData(file: string) {
  const m = /^([a-z]+(?:-[a-z]+)*?)(?:-(\d{1,10}))?\.gif$/.exec(file);
  if (!m) return null;
  const p = m[2] != null ? numbered(m[1]!, Number(m[2])) : FIXED[m[1]!];
  if (!p) return null;
  return { kind: "log_card", user: "DOES", time: "", chip: "", unit: "", ...p };
}

/** 그림이 바뀌거나 디스코드가 깨진 그림을 기억하고 있을 때 올린다 — 주소가 달라져야 디스코드가 새로 가져간다 */
export const CARD_VERSION = 2;

/** 고정 카드 주소 */
export function presetCardUrl(name: string, n?: number) {
  return `${ASSET_ORIGIN}/api/discord/card/${name}${n != null ? `-${Math.max(0, Math.floor(n))}` : ""}.gif?v=${CARD_VERSION}`;
}
