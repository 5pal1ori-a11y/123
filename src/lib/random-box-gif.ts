import { createHmac } from "crypto";
import { mineIdleGif, mineOpenGif } from "@/lib/gif/night-scenes";

export function renderIdleBoxGif() {
  return mineIdleGif();
}

export function renderOpenBoxGif(amount: number) {
  return mineOpenGif(amount);
}

function gifSecret() {
  return process.env.AUTH_SECRET?.trim() || "vendix-dev-secret-change-me";
}

/** 그림이 바뀌면 앞에 새 버전을 넣는다 — 디스코드가 주소별로 이미지를 오래 캐시함. 뒤쪽은 예전 메시지용 */
const SIG_VERSIONS = ["rbox-3d3", "rbox-3d2", "rbox-3d", "rbox-hq", "rbox-night", "rbox-mine", "rbox-flat", "rbox-cute", "rbox-mc"] as const;

export function randomBoxGifSig(amount: number, version: (typeof SIG_VERSIONS)[number] = SIG_VERSIONS[0]) {
  return createHmac("sha256", gifSecret()).update(`${version}:${amount}`).digest("hex").slice(0, 16);
}

export function randomBoxGifSigs(amount: number) {
  return SIG_VERSIONS.map((v) => randomBoxGifSig(amount, v));
}

export function randomBoxGifPath(amount: number) {
  return `/api/discord/rbox/${amount}-${randomBoxGifSig(amount)}.gif`;
}

export const RANDOM_BOX_IDLE_GIF_PATH = "/api/discord/rbox/idle-3d3.gif";

export function randomBoxGifUrl(amount: number) {
  const origin = (process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://vendix.team").replace(/\/$/, "");
  return `${origin}${randomBoxGifPath(amount)}`;
}
