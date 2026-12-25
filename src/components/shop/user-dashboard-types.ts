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
  | "history"
  | "account"
  | "leaderboard"
  | "attendance"
  | "quiz"
  | "verify"
  | "otp"
  | "deco"
  | "advent"
  | "holiday"
  | "tutorial"
  | "reviews"
  | "island";
