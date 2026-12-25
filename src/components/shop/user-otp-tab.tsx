"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, KeyRound, Plus, Trash2 } from "lucide-react";
import { parseOtpInput, totpCode, type OtpEntry } from "@/lib/totp";

const STORE_KEY = "does-otp-v1";

function readSaved(): OtpEntry[] {
  try {
    const list = JSON.parse(localStorage.getItem(STORE_KEY) ?? "[]") as OtpEntry[];
    return Array.isArray(list) ? list.filter((e) => e && typeof e.id === "string" && typeof e.secret === "string") : [];
  } catch {
    return [];
  }
}

/** 기기 시계가 틀리면 코드가 맞지 않아서 서버 시각과의 차이를 잰다 (키는 보내지 않는다) */
async function clockOffset() {
  try {
    const t0 = Date.now();
    const res = await fetch("/api/user", { method: "HEAD", cache: "no-store" });
    const server = Date.parse(res.headers.get("date") ?? "");
    if (!Number.isFinite(server)) return 0;
    const diff = server + 500 - (t0 + Date.now()) / 2;
    return Math.abs(diff) > 2000 ? diff : 0;
  } catch {
    return 0;
  }
}

function OtpCard({ entry, now, onRemove }: { entry: OtpEntry; now: number; onRemove: () => void }) {
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const step = Math.floor(now / 1000 / entry.period);
  const left = entry.period - (Math.floor(now / 1000) % entry.period);

  useEffect(() => {
    let alive = true;
    void totpCode(entry, step * entry.period * 1000).then((c) => alive && setCode(c));
    return () => {
      alive = false;
    };
  }, [entry, step]);

  async function copy() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* 복사 권한이 없으면 화면의 숫자를 보고 입력한다 */
    }
  }

  const half = Math.ceil(entry.digits / 2);
  return (
    <li className={`otp-card ${left <= 5 ? "is-ending" : ""}`}>
      <div className="otp-top">
        <b>{entry.name}</b>
        <button type="button" onClick={onRemove} aria-label={`${entry.name} 삭제`}>
          <Trash2 className="size-4" />
        </button>
      </div>
      <button type="button" className="otp-code" onClick={() => void copy()} aria-label="코드 복사">
        <span>{code ? `${code.slice(0, half)} ${code.slice(half)}` : "··· ···"}</span>
        <small>
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied ? "복사됨" : "복사"}
        </small>
      </button>
      <div className="otp-bar" aria-hidden>
        <i style={{ transform: `scaleX(${left / entry.period})` }} />
      </div>
      <p>{left}초 뒤에 새 코드로 바뀌어요</p>
    </li>
  );
}

/** 2단계 인증 코드 — 마이크로소프트 계정 등에서 받은 비밀 키로 30초마다 바뀌는 코드를 만든다 */
export function UserOtpTab() {
  const [entries, setEntries] = useState<OtpEntry[]>([]);
  const [keep, setKeep] = useState(true);
  const [name, setName] = useState("");
  const [secret, setSecret] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const offset = useRef(0);

  useEffect(() => {
    setEntries(readSaved());
    const tick = () => setNow(Date.now() + offset.current);
    tick();
    void clockOffset().then((d) => {
      offset.current = d;
      tick();
    });
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, []);

  /** 저장된 목록만 고친다 — 저장하지 않기로 한 키는 화면에만 남긴다 */
  function updateSaved(change: (list: OtpEntry[]) => OtpEntry[]) {
    try {
      const next = change(readSaved());
      if (next.length) localStorage.setItem(STORE_KEY, JSON.stringify(next));
      else localStorage.removeItem(STORE_KEY);
      return true;
    } catch {
      return false;
    }
  }

  function add(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseOtpInput(secret);
    if (!parsed) {
      setErr("비밀 키가 올바르지 않아요. 영어와 숫자로 된 키를 그대로 붙여 넣어 주세요.");
      return;
    }
    if (entries.some((x) => x.secret === parsed.secret)) {
      setErr("이미 추가한 키예요.");
      return;
    }
    const entry: OtpEntry = { ...parsed, id: crypto.randomUUID(), name: name.trim() || parsed.name || "Microsoft 계정" };
    setEntries((list) => [entry, ...list]);
    setErr(keep && !updateSaved((list) => [entry, ...list]) ? "이 브라우저에는 저장할 수 없어서 창을 닫으면 사라져요." : null);
    setName("");
    setSecret("");
  }

  function remove(entry: OtpEntry) {
    if (!confirm(`「${entry.name}」을(를) 삭제할까요? 비밀 키를 따로 보관하지 않았다면 이 계정의 코드를 다시 만들 수 없어요.`)) return;
    setEntries((list) => list.filter((x) => x.id !== entry.id));
    updateSaved((list) => list.filter((x) => x.id !== entry.id));
  }

  return (
    <div className="vf-wrap">
      {entries.length > 0 && now > 0 ? (
        <ul className="otp-grid">
          {entries.map((e) => (
            <OtpCard key={e.id} entry={e} now={now} onRemove={() => remove(e)} />
          ))}
        </ul>
      ) : null}

      <form className="otp-form" onSubmit={add} autoComplete="off">
        <h3>
          <KeyRound className="size-4" /> 계정 추가
        </h3>
        <label>
          비밀 키
          <input
            value={secret}
            onChange={(e) => {
              setSecret(e.target.value);
              setErr(null);
            }}
            placeholder="마이크로소프트에서 받은 비밀 키"
            maxLength={500}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
        </label>
        <label>
          이름 (선택)
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="구분할 이름" maxLength={60} />
        </label>
        <label className="otp-keep">
          <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
          이 브라우저에 저장하기 (공용 PC에서는 꺼 주세요)
        </label>
        {err ? <p className="vf-err">{err}</p> : null}
        <button type="submit" disabled={!secret.trim()}>
          <Plus className="size-4" /> 코드 만들기
        </button>
        <p className="otp-note">비밀 키는 DOES 서버로 보내지 않고 이 브라우저에서만 써요. 브라우저 기록을 지우면 함께 사라지니 키를 따로 적어 두세요.</p>
      </form>

      <section className="otp-form otp-guide">
        <h3>마이크로소프트에서 비밀 키 받는 방법</h3>
        <ol>
          <li>
            <a href="https://account.microsoft.com/security" target="_blank" rel="noopener noreferrer">
              마이크로소프트 계정 보안 페이지
            </a>
            에 로그인하고 로그인 방법 관리로 들어가요.
          </li>
          <li>로그인 방법 추가에서 인증 앱 사용을 골라요.</li>
          <li>다른 인증 앱 설정을 누르고, QR 코드 화면에서 바코드를 스캔할 수 없다는 글씨를 눌러요.</li>
          <li>화면에 나온 비밀 키를 위 칸에 붙여 넣고 코드 만들기를 눌러요.</li>
          <li>여기 나온 6자리 코드를 마이크로소프트 화면에 입력하면 끝나요.</li>
        </ol>
      </section>
    </div>
  );
}
