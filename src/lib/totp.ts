/** 2단계 인증 코드(TOTP, RFC 6238) — 브라우저 안에서만 계산한다. 키는 서버로 보내지 않는다. */

export type OtpAlgorithm = "SHA-1" | "SHA-256" | "SHA-512";
export type OtpEntry = { id: string; name: string; secret: string; digits: number; period: number; algorithm: OtpAlgorithm };

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function cleanSecret(raw: string) {
  return raw.replace(/[\s-]/g, "").replace(/=+$/, "").toUpperCase();
}

function decodeBase32(secret: string): Uint8Array<ArrayBuffer> | null {
  const s = cleanSecret(secret);
  if (!s) return null;
  const out = new Uint8Array(new ArrayBuffer(Math.floor((s.length * 5) / 8)));
  let bits = 0;
  let value = 0;
  let n = 0;
  for (const ch of s) {
    const i = B32.indexOf(ch);
    if (i < 0) return null;
    value = ((value << 5) | i) & 0xfff;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out[n++] = (value >> bits) & 0xff;
    }
  }
  return n ? out : null;
}

/** 붙여 넣은 값(비밀 키 또는 otpauth:// 주소)을 읽는다. 쓸 수 없는 값이면 null */
export function parseOtpInput(raw: string): Omit<OtpEntry, "id"> | null {
  const text = raw.trim();
  const base = { name: "", digits: 6, period: 30, algorithm: "SHA-1" as OtpAlgorithm };
  if (/^otpauth:/i.test(text)) {
    try {
      const u = new URL(text);
      if (!/^otpauth:\/\/totp\//i.test(text)) return null;
      const secret = cleanSecret(u.searchParams.get("secret") ?? "");
      const algo = (u.searchParams.get("algorithm") ?? "SHA1").toUpperCase().replace("-", "");
      const algorithm = ({ SHA1: "SHA-1", SHA256: "SHA-256", SHA512: "SHA-512" } as Record<string, OtpAlgorithm>)[algo];
      const digits = Number(u.searchParams.get("digits") ?? 6);
      const period = Number(u.searchParams.get("period") ?? 30);
      if (!algorithm || ![6, 7, 8].includes(digits) || !(period >= 10 && period <= 120)) return null;
      if ((decodeBase32(secret)?.length ?? 0) < 10) return null;
      const label = decodeURIComponent(text.slice("otpauth://totp/".length).split("?")[0] ?? "");
      return { name: label.slice(0, 60), secret, digits, period, algorithm };
    } catch {
      return null;
    }
  }
  const secret = cleanSecret(text);
  // 너무 짧은 값은 6자리 코드나 비밀번호를 잘못 넣은 경우다 (마이크로소프트 키는 16자)
  if ((decodeBase32(secret)?.length ?? 0) < 10) return null;
  return { ...base, secret };
}

export async function totpCode(entry: Pick<OtpEntry, "secret" | "digits" | "period" | "algorithm">, atMs: number) {
  const key = decodeBase32(entry.secret);
  if (!key) return null;
  const counter = Math.floor(atMs / 1000 / entry.period);
  const msg = new DataView(new ArrayBuffer(8));
  msg.setUint32(0, Math.floor(counter / 2 ** 32));
  msg.setUint32(4, counter >>> 0);
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: entry.algorithm }, false, ["sign"]);
  const mac = new DataView(await crypto.subtle.sign("HMAC", k, msg.buffer));
  const offset = mac.getUint8(mac.byteLength - 1) & 0xf;
  const num = mac.getUint32(offset) & 0x7fffffff;
  return String(num % 10 ** entry.digits).padStart(entry.digits, "0");
}

/** 관리자가 계정에 넣는 2FA 시크릿 키 확인 — 마이크로소프트 키는 16자. 비우면 "", 쓸 수 없는 값이면 null */
export function accountOtpSecret(raw: string): string | null {
  if (!raw.trim()) return "";
  const p = parseOtpInput(raw);
  if (!p || p.secret.length < 16 || p.digits !== 6 || p.period !== 30 || p.algorithm !== "SHA-1") return null;
  return p.secret;
}

export const OTP_SECRET_ERROR = "2FA 시크릿 키가 올바르지 않아요. 6자리 코드나 복구 코드가 아니라 인증 앱을 등록할 때 나오는 16자리 키를 넣어 주세요.";
