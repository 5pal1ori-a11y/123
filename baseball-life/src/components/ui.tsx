'use client';
import clsx from 'clsx';
import React from 'react';

export function Card({ title, right, children, className, pad = true }: { title?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={clsx('rounded-xl border border-line bg-white shadow-[0_1px_2px_rgba(16,24,40,.04)] fade-up', className)}>
      {(title || right) && (
        <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <h2 className="text-[13px] font-semibold tracking-tight text-ink">{title}</h2>
          {right}
        </header>
      )}
      <div className={pad ? 'p-4' : ''}>{children}</div>
    </section>
  );
}

export function Bar({ value, max = 100, color = 'bg-brand', label, right, height = 'h-1.5' }: { value: number; max?: number; color?: string; label?: React.ReactNode; right?: React.ReactNode; height?: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div>
      {(label || right) && (
        <div className="mb-1 flex items-center justify-between text-[12px] text-sub">
          <span>{label}</span>
          <span className="tnum font-medium text-ink">{right}</span>
        </div>
      )}
      <div className={clsx('w-full overflow-hidden rounded-full bg-gray-100', height)}>
        <div className={clsx('h-full rounded-full transition-all duration-500', color)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function RatingBar({ label, value, cap, dim }: { label: string; value: number; cap?: number; dim?: boolean }) {
  const color = value >= 75 ? 'bg-brand' : value >= 55 ? 'bg-emerald-500' : value >= 40 ? 'bg-amber-500' : 'bg-gray-400';
  return (
    <div className={clsx('grid grid-cols-[72px_1fr_34px] items-center gap-2 text-[12.5px]', dim && 'opacity-45')}>
      <span className="text-sub">{label}</span>
      <div className="relative h-2 overflow-hidden rounded-full bg-gray-100">
        {cap !== undefined && cap > value && <div className="absolute inset-y-0 left-0 rounded-full bg-gray-200" style={{ width: `${Math.min(100, cap)}%` }} />}
        <div className={clsx('absolute inset-y-0 left-0 rounded-full transition-all duration-500', color)} style={{ width: `${Math.min(100, value)}%` }} />
      </div>
      <span className="tnum text-right font-semibold">{Math.round(value)}</span>
    </div>
  );
}

export function Badge({ children, tone = 'gray' }: { children: React.ReactNode; tone?: 'gray' | 'green' | 'amber' | 'red' | 'blue' }) {
  const m = { gray: 'bg-gray-100 text-gray-700', green: 'bg-emerald-50 text-emerald-700', amber: 'bg-amber-50 text-amber-700', red: 'bg-red-50 text-red-700', blue: 'bg-blue-50 text-blue-700' }[tone];
  return <span className={clsx('inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium', m)}>{children}</span>;
}

export function Btn({ children, onClick, variant = 'primary', disabled, className, type = 'button', size = 'md' }: { children: React.ReactNode; onClick?: () => void; variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; disabled?: boolean; className?: string; type?: 'button' | 'submit'; size?: 'sm' | 'md' | 'lg' }) {
  const v = { primary: 'bg-brand text-white hover:bg-brand-dark', secondary: 'bg-white text-ink border border-line hover:bg-gray-50', ghost: 'text-sub hover:bg-gray-100', danger: 'bg-bad text-white hover:bg-red-800' }[variant];
  const s = { sm: 'px-2.5 py-1 text-[12px]', md: 'px-3.5 py-2 text-[13px]', lg: 'px-5 py-3 text-[14px]' }[size];
  return (
    <button type={type} disabled={disabled} onClick={onClick} className={clsx('inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-45', v, s, className)}>
      {children}
    </button>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: 'good' | 'bad' | 'warn' }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] text-mute">{label}</div>
      <div className={clsx('tnum truncate text-[18px] font-semibold leading-tight', tone === 'good' && 'text-good', tone === 'bad' && 'text-bad', tone === 'warn' && 'text-warn')}>{value}</div>
      {sub && <div className="text-[11px] text-sub">{sub}</div>}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-1 overflow-x-auto rounded-lg bg-gray-100 p-1">
      {tabs.map((t) => (
        <button key={t.id} onClick={() => onChange(t.id)} className={clsx('whitespace-nowrap rounded-md px-3 py-1.5 text-[12.5px] font-medium transition', value === t.id ? 'bg-white text-ink shadow-sm' : 'text-sub hover:text-ink')}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Table({ head, children, className }: { head: React.ReactNode[]; children: React.ReactNode; className?: string }) {
  return (
    <div className={clsx('overflow-x-auto', className)}>
      <table className="w-full min-w-max text-[12.5px]">
        <thead>
          <tr className="border-b border-line text-left text-[11px] uppercase tracking-wide text-mute">
            {head.map((h, i) => (
              <th key={i} className={clsx('px-2.5 py-2 font-medium', i > 0 && 'text-right')}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="tnum">{children}</tbody>
      </table>
    </div>
  );
}
export const Tr = ({ children, hl, onClick }: { children: React.ReactNode; hl?: boolean; onClick?: () => void }) => (
  <tr onClick={onClick} className={clsx('border-b border-line/60 last:border-0', hl && 'bg-brand-soft/60 font-medium', onClick && 'cursor-pointer hover:bg-gray-50')}>{children}</tr>
);
export const Td = ({ children, left, className }: { children: React.ReactNode; left?: boolean; className?: string }) => <td className={clsx('px-2.5 py-2', !left && 'text-right', className)}>{children}</td>;

export function Spinner({ label = '불러오는 중…' }: { label?: string }) {
  return <div className="flex items-center justify-center gap-2 py-16 text-[13px] text-mute"><span className="h-4 w-4 animate-spin rounded-full border-2 border-gray-300 border-t-brand" />{label}</div>;
}
export function ErrorBox({ message }: { message: string }) {
  return <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">{message}</div>;
}
export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="py-8 text-center text-[13px] text-mute">{children}</div>;
}
export function Select({ value, onChange, children, className }: { value: string; onChange: (v: string) => void; children: React.ReactNode; className?: string }) {
  return <select value={value} onChange={(e) => onChange(e.target.value)} className={clsx('rounded-lg border border-line bg-white px-2.5 py-2 text-[13px] outline-none focus:border-brand', className)}>{children}</select>;
}
export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12px] font-medium text-sub">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-mute">{hint}</span>}
    </label>
  );
}
export const inputCls = 'w-full rounded-lg border border-line bg-white px-3 py-2 text-[13.5px] outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15';

export function Toast({ msg, tone = 'info', onClose }: { msg: string; tone?: 'info' | 'bad' | 'good'; onClose: () => void }) {
  React.useEffect(() => { const t = setTimeout(onClose, 4500); return () => clearTimeout(t); }, [msg, onClose]);
  return (
    <div className={clsx('fixed bottom-20 left-1/2 z-50 w-[min(92vw,420px)] -translate-x-1/2 rounded-xl px-4 py-3 text-[13px] text-white shadow-lg fade-up md:bottom-6', tone === 'bad' ? 'bg-red-700' : tone === 'good' ? 'bg-brand' : 'bg-gray-900')}>
      {msg}
    </div>
  );
}

export function Spark({ data, labels }: { data: number[]; labels: string[] }) {
  const w = 280, h = 90, pad = 6;
  const min = Math.min(...data) - 1, max = Math.max(...data) + 1;
  const pts = data.map((v, i) => `${pad + (i * (w - pad * 2)) / Math.max(1, data.length - 1)},${h - pad - ((v - min) / (max - min)) * (h - pad * 2)}`).join(' ');
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full"><polyline fill="none" stroke="#0b6b3a" strokeWidth="2" points={pts} strokeLinejoin="round" /><polyline fill="rgba(11,107,58,.08)" stroke="none" points={`${pad},${h - pad} ${pts} ${w - pad},${h - pad}`} /></svg>
      <div className="mt-1 flex justify-between text-[11px] text-mute"><span>{labels[0]} · {data[0]}</span><span>{labels[labels.length - 1]} · <b className="text-ink">{data[data.length - 1]}</b></span></div>
    </div>
  );
}
