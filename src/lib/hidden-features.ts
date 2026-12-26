/**
 * 고객 화면에서 비공개로 숨긴 기능.
 * 코드·API·데이터는 그대로 두고 메뉴와 링크에서만 빠져요.
 * 다시 열려면 이 목록에서 지우면 돼요.
 */
export const HIDDEN_TABS: ReadonlySet<string> = new Set(["dosmarket", "rental", "gugo", "market", "coin", "otp", "advent"]);

/** /dashboard?tab=… 링크가 숨긴 기능을 가리키는지 */
export function isHiddenHref(href: string) {
  const m = /[?&]tab=([a-z_]+)/.exec(href);
  if (!m) return false;
  const t = m[1] === "buyback" || m[1] === "care" ? "dosmarket" : m[1];
  return HIDDEN_TABS.has(t);
}
