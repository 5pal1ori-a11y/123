/**
 * 크리스마스 분위기 (12월 1일~25일, 한국 시간) — DOES 주소에서만 켜진다.
 * 정적으로 만들어진 페이지도 날짜에 맞게 바뀌도록 첫 그리기 전에 브라우저가 <html class="xmas"> 를 붙인다.
 * 색과 장식은 전부 src/app/xmas.css 에 있다. 기간은 season-calendar 의 isChristmasPeriod 와 같다.
 */
export const FESTIVE_CLASS = "xmas";

export const FESTIVE_SCRIPT = `(function(){try{var h=location.hostname;var ok=/(^|\\.)(xn--hq1b35z\\.com|doesmc\\.xyz)$/.test(h)||/^\\/s\\/mfa(\\/|$)/.test(location.pathname);var k=new Date(Date.now()+324e5);if(ok&&k.getUTCMonth()===11&&k.getUTCDate()<=25)document.documentElement.classList.add("${FESTIVE_CLASS}")}catch(e){}})();`;

export function isFestive() {
  return typeof document !== "undefined" && document.documentElement.classList.contains(FESTIVE_CLASS);
}
