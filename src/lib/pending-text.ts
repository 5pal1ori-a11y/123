/** 결제 직후 아직 지급이 끝나지 않은 주문의 안내 문구 (kk 가 있으면 공급처에서 자동으로 지급하는 중) */
export function pendingText(orders: { status?: string; kk?: unknown }[]) {
  const waiting = orders.filter((o) => o.status === "awaiting_fulfillment");
  if (!waiting.length) return null;
  const auto = waiting.filter((o) => o.kk).length;
  if (auto === waiting.length) return "자동 지급을 진행하고 있어요. 끝나면 이용 내역과 디스코드 DM으로 알려 드려요.";
  if (auto === 0) return "관리자가 확인한 뒤 지급해 드려요. 지급되면 이용 내역과 디스코드 DM으로 알려 드려요.";
  return "일부는 자동으로 지급하고 있고, 나머지는 관리자가 확인한 뒤 지급해 드려요. 지급되면 이용 내역과 디스코드 DM으로 알려 드려요.";
}
