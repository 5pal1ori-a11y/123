"use client";

import { AdventCalendar } from "./advent-calendar";

/** 메뉴 → 대림절 달력 */
export function UserAdventTab({
  shopSlug,
  onPointsChange,
}: {
  shopSlug: string;
  onShop?: () => void;
  onPointsChange?: (balance: number) => void;
}) {
  return <AdventCalendar shopSlug={shopSlug} variant="tab" onPointsChange={onPointsChange} />;
}
