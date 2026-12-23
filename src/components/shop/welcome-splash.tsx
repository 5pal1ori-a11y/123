"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
import { isFestive } from "@/lib/festive";
import { VendixLogo } from "@/components/ui/vendix-logo";

const SEEN_KEY = "does-welcome-seen";
const LOGO_MS = 1300; // 로고가 뒤에서 돌며 날아오는 시간
const HOLD_MS = 2000; // 인사 후 사이트가 나오기까지

/**
 * 첫 방문 인트로 — 로고가 화면 안쪽에서 회전하며 날아와 자리 잡고,
 * "OO님, 어서오세요" 인사 뒤 2초 후 사이트가 나타나요.
 * 브라우저 세션마다 한 번만, 클릭하면 바로 건너뛰어요.
 */
export function WelcomeSplash({ name, ready }: { name: string | null; ready: boolean }) {
  const reduce = useReducedMotion();
  // 서버에서도 그려서 첫 화면에 본문이 비치지 않게 — 이미 본 세션은 아래 스크립트가 바로 숨겨요
  const [show, setShow] = useState(true);
  const [logoDone, setLogoDone] = useState(false);
  const [greetAt, setGreetAt] = useState<number | null>(null);

  // 이번 세션에 처음일 때만
  const decided = useRef(false);
  useIsoLayoutEffect(() => {
    // 개발 모드에서 effect가 두 번 돌아도 한 번만 판단해요
    if (decided.current) return;
    decided.current = true;
    try {
      if (sessionStorage.getItem(SEEN_KEY) === "1") {
        setShow(false);
        return;
      }
      sessionStorage.setItem(SEEN_KEY, "1");
    } catch {
      /* 저장소를 못 쓰면 매번 보여도 괜찮아요 */
    }
  }, []);

  // 로고 애니메이션이 끝나고 사용자 정보가 준비되면 인사 (정보가 늦어도 1.2초 이상은 기다리지 않아요)
  useEffect(() => {
    if (!show || !logoDone || greetAt !== null) return;
    if (ready) {
      setGreetAt(Date.now());
      return;
    }
    const t = window.setTimeout(() => setGreetAt(Date.now()), 1200);
    return () => window.clearTimeout(t);
  }, [show, logoDone, ready, greetAt]);

  // 인사 2초 뒤 사이트 공개
  useEffect(() => {
    if (greetAt === null) return;
    const t = window.setTimeout(() => setShow(false), HOLD_MS);
    return () => window.clearTimeout(t);
  }, [greetAt]);

  // 인트로 동안 뒤 페이지 스크롤 잠금
  useEffect(() => {
    if (!show) return;
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = prev;
    };
  }, [show]);

  const hello = greetAt !== null && isFestive() ? "메리 크리스마스" : "어서오세요";
  const greeting = name ? `${name}님, ${hello}` : hello;

  return (
    <>
    <AnimatePresence>
      {show ? (
        <motion.div
          key="welcome"
          id="welcome-splash"
          className="welcome-splash"
          role="dialog"
          aria-label="환영 인사"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.04, filter: "blur(6px)" }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          onClick={() => setShow(false)}
        >
          <span className="ws-glow" aria-hidden />
          <span className="ws-grid" aria-hidden />

          <div className="ws-stage">
            <motion.div
              className="ws-logo"
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.08, z: -900, rotateY: -720, rotateZ: -25, filter: "blur(10px)" }}
              animate={{ opacity: 1, scale: 1, z: 0, rotateY: 0, rotateZ: 0, filter: "blur(0px)" }}
              transition={reduce ? { duration: 0.3 } : { duration: LOGO_MS / 1000, ease: [0.16, 1, 0.3, 1] }}
              onAnimationComplete={() => setLogoDone(true)}
            >
              <span className="ws-logo-ring" aria-hidden />
              <VendixLogo size={88} priority />
            </motion.div>

            <div className="ws-text">
              <AnimatePresence>
                {greetAt !== null ? (
                  <motion.p
                    key="greet"
                    className="ws-greet"
                    initial={{ opacity: 0, y: 14, filter: "blur(4px)" }}
                    animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                    transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {greeting}
                  </motion.p>
                ) : null}
              </AnimatePresence>
              {greetAt !== null ? (
                <motion.span
                  className="ws-bar"
                  aria-hidden
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: HOLD_MS / 1000, ease: "linear" }}
                />
              ) : null}
            </div>
          </div>

          <span className="ws-skip">화면을 누르면 바로 시작해요</span>
        </motion.div>
      ) : null}
    </AnimatePresence>
    {/* 하이드레이션 전에 실행 — 이미 본 세션이면 인트로를 그리지 않아요 */}
    <script
      dangerouslySetInnerHTML={{
        __html: `try{if(sessionStorage.getItem("${SEEN_KEY}")==="1"){var e=document.getElementById("welcome-splash");if(e)e.style.display="none"}}catch(_){}`,
      }}
    />
    </>
  );
}
