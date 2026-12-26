"use client";

import { useEffect, useSyncExternalStore } from "react";

/** 고객 화면 밝은 · 어두운 테마 — 대시보드에서 고른 값을 상품 상세와 결제 화면도 같이 쓴다 */
const THEME_KEY = "does-dash-theme";
const listeners = new Set<() => void>();
/** 브라우저가 저장을 막아도 이번 방문 동안은 고른 테마를 지킨다 */
let memory: boolean | null = null;

function subscribe(listener: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key !== THEME_KEY) return;
    memory = null;
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function read() {
  if (memory !== null) return memory;
  try {
    return localStorage.getItem(THEME_KEY) === "dark";
  } catch {
    return false;
  }
}

export function saveDarkTheme(dark: boolean) {
  memory = dark;
  try {
    localStorage.setItem(THEME_KEY, dark ? "dark" : "light");
  } catch {
    /* 저장이 막힌 브라우저 */
  }
  listeners.forEach((l) => l());
}

/** 고른 테마를 읽고 html 에 반영한다 */
export function useDarkTheme() {
  const dark = useSyncExternalStore(subscribe, read, () => false);
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("mfa-dark", dark);
    return () => root.classList.remove("mfa-dark");
  }, [dark]);
  return dark;
}
