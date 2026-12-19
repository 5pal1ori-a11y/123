/**
 * 튜토리얼(자주 묻는 질문) — 기본 문서는 코드에 있고, 관리자가 고치면 KV에 저장된 내용을 써요.
 * 편집 형식(텍스트):
 *   # 주제 이름
 *   Q: 질문
 *   A: 답변 (여러 줄 가능)
 */
import { kvGetJson, kvPutJson } from "@/lib/world/kv";

export type FaqItem = { q: string; a: string };
export type FaqTopic = { id: string; title: string; items: FaqItem[] };

export const FAQ_TOPIC_ORDER = ["계정 문제", "주문 및 배송", "보증 및 교체", "제품 가이드", "지급", "초청 보상"] as const;

export const FAQ_DEFAULT_TEXT = `# 계정 문제
Q: 받은 계정 코드는 어디서 적용하나요?
A: 쇼핑 → 계정확인 메뉴에서 구매한 코드를 모아 볼 수 있어요. ‘코드 적용하기’를 누르면 새 창으로 옮기지 않고 이 화면 안에서 바로 확인 · 적용할 수 있어요.
Q: 계정 확인 화면이 비어 보여요.
A: 확인 서비스가 다른 사이트 안에서 열리는 걸 막은 경우예요. 같은 화면의 ‘새 창’ 버튼으로 열어 주세요.
Q: 로그인이 안 되거나 계정이 잠겼어요.
A: 문의하기로 주문 번호와 함께 알려 주세요. 구매 기록을 확인한 뒤 도와 드려요.

# 주문 및 배송
Q: 구매하면 언제 받나요?
A: 자동 지급 상품은 결제가 끝나는 즉시 이용 내역에 코드가 표시돼요. 수동 지급 상품은 관리자가 확인한 뒤 지급돼요.
Q: 구매한 코드는 어디서 다시 볼 수 있나요?
A: 지갑 → 내역에서 주문마다 받은 코드를 다시 보고 복사할 수 있어요.
Q: 장바구니로 여러 개를 한 번에 살 수 있나요?
A: 네. 상품을 장바구니에 담은 뒤 오른쪽 아래 장바구니 버튼을 눌러 한 번에 결제할 수 있어요. 쿠폰 코드도 장바구니에서 적용해요.

# 보증 및 교체
Q: 마인크래프트 계정에 보증이 있나요?
A: 계정 상품은 구매 후 30일 보증이 있어요. 남은 보증 기간은 상품의 계정 여권에서 확인할 수 있어요.
Q: 문제가 생기면 어떻게 하나요?
A: 문의하기로 주문 번호와 문제 상황(스크린샷 등)을 보내 주세요. 확인 후 교체 또는 안내를 드려요.
Q: 환불되나요?
A: 디지털 상품은 받은 뒤에는 환불이 어려워요. 자세한 내용은 이용약관을 확인해 주세요.

# 제품 가이드
Q: 상세보기에 나오는 하이픽셀 · 도넛 SMP · 닉네임 변경은 무엇인가요?
A: 하이픽셀과 도넛 SMP 접속 가능 여부(밴 점검 결과)와 닉네임 변경 가능 여부예요. ‘확인 전’은 아직 점검 기록이 없다는 뜻이에요.
Q: 웹마크에서 체험하기는 무엇인가요?
A: 구매 전에 계정의 스킨과 망토를 웹마크 안에서 직접 입어 볼 수 있는 기능이에요.

# 지급
Q: 포인트는 어떻게 충전하나요?
A: 지갑 → 충전에서 계좌이체 · 문화상품권 · 코인 중 편한 방법으로 충전할 수 있어요. 1포인트는 1원이에요.
Q: 등급 할인은 무엇인가요?
A: 누적 충전 금액에 따라 등급이 오르고, 등급마다 정해진 할인율이 결제 금액에 자동으로 적용돼요. 프리미엄 플랜을 쓰면 할인이 더해져요.

# 초청 보상
Q: 친구를 초대하면 무엇을 받나요?
A: 내 정보 → 계정에서 내 추천인 코드를 확인할 수 있어요. 친구가 내 코드를 등록하고 구매하면 구매 금액의 5%를 포인트로 받아요.
Q: 추천인은 나중에 바꿀 수 있나요?
A: 추천인은 한 번만 등록할 수 있어요.`;

const key = (shopId: string) => `faq:text:${shopId}`;

export function parseFaq(text: string): FaqTopic[] {
  const topics: FaqTopic[] = [];
  let cur: FaqTopic | null = null;
  let item: FaqItem | null = null;
  let mode: "q" | "a" | null = null;
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const line = raw.trimEnd();
    const h = /^#\s*(.+)$/.exec(line);
    if (h) {
      cur = { id: `t${topics.length}`, title: h[1]!.trim(), items: [] };
      topics.push(cur);
      item = null;
      mode = null;
      continue;
    }
    const q = /^Q\s*[:：]\s*(.*)$/i.exec(line);
    if (q) {
      if (!cur) {
        cur = { id: "t0", title: "기타", items: [] };
        topics.push(cur);
      }
      item = { q: q[1]!.trim(), a: "" };
      cur.items.push(item);
      mode = "q";
      continue;
    }
    const a = /^A\s*[:：]\s*(.*)$/i.exec(line);
    if (a && item) {
      item.a = a[1]!.trim();
      mode = "a";
      continue;
    }
    if (item && mode === "a" && line.trim()) item.a += `\n${line.trim()}`;
    else if (item && mode === "q" && line.trim()) item.q += ` ${line.trim()}`;
  }
  return topics.map((t) => ({ ...t, items: t.items.filter((i) => i.q && i.a) })).filter((t) => t.items.length);
}

export async function getFaqText(shopId: string) {
  return (await kvGetJson<string>(key(shopId))) ?? FAQ_DEFAULT_TEXT;
}

export async function setFaqText(shopId: string, text: string | null) {
  if (text === null || !text.trim()) {
    await kvPutJson(key(shopId), null);
    return FAQ_DEFAULT_TEXT;
  }
  await kvPutJson(key(shopId), text);
  return text;
}
