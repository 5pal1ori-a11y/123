import type { ChargeStatus, OrderStatus } from "@/lib/types";

export type UserOrder = {
  id: string;
  orderUuid: string;
  amount: number;
  status: OrderStatus;
  paymentMethod: string;
  dispensedCode: string | null;
  paidAt: string | null;
  createdAt: string;
  productName: string;
  canReview?: boolean;
  /** 자동지급 진행 중 (서버 부스트, 장식 등) */
  autoDelivery?: boolean;
  /** 받은 선물이면 보낸 사람, 보낸 선물이면 받는 사람 이름 */
  giftFrom?: string;
  giftTo?: string;
};

export type UserCharge = {
  id: string;
  amount: number;
  status: ChargeStatus;
  reference: string;
  failReason?: string | null;
  createdAt: string;
  completedAt: string | null;
};

export type UserTab =
  | "main"
  | "products"
  | "premium"
  | "charge"
  | "coin"
  | "market"
  | "gugo"
  | "buyback"
  | "care"
  | "dosmarket"
  | "rental"
  | "season"
  | "pointgift"
  | "history"
  | "account"
  | "referral"
  | "leaderboard"
  | "attendance"
  | "quiz"
  | "verify"
  | "otp"
  | "deco"
  | "nitro"
  | "boost"
  | "rdeco"
  | "advent"
  | "holiday"
  | "tutorial"
  | "reviews"
  | "island";
