// 디스코드 패널용 GIF: 비단 물결 배경 + 휴대폰 화면이 넘어가는 장면. window.setup(이름) 뒤 window.frame(0~1)
import { silk } from "./silk.js";

const clamp = (v) => Math.min(1, Math.max(0, v));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const ease = (t) => 1 - Math.pow(1 - clamp(t), 4);
const back = (t) => { t = clamp(t); return 1 + 2.6 * Math.pow(t - 1, 3) + 1.6 * Math.pow(t - 1, 2); };
const $ = (q) => document.querySelector(q);
const ic = (d, c = "currentColor", w = 2.4) => `<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  hash: '<path d="M5 9h14M4 15h14M10 4 8 20M16 4l-2 16"/>',
  shield: '<path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>',
  send: '<path d="m3 11 18-8-8 18-2.5-7.5z"/>',
  link: '<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-6-6l-1 1"/><path d="M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 6 6l1-1"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  gem: '<path d="M6 4h12l4 6-10 11L2 10z"/><path d="M2 10h20M9 10l3 11 3-11-3-6z"/>',
  wand: '<path d="m4 20 11-11M14 4v4M12 6h4M19 9v4M17 11h4"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
};
const ring = (id, c) => `<svg viewBox="0 0 100 100" style="width:124px;height:124px"><circle cx="50" cy="50" r="44" fill="none" stroke="#ecebf5" stroke-width="7"/><circle id="${id}" cx="50" cy="50" r="44" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round" stroke-dasharray="276.5" stroke-dashoffset="276.5" transform="rotate(-90 50 50)"/><path id="${id}c" d="m31 51 13 13 26-27" fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="58" stroke-dashoffset="58"/></svg>`;
const drawRing = (id, t) => {
  $(`#${id}`).style.strokeDashoffset = 276.5 * (1 - ease(seg(t, 0, 0.6)));
  $(`#${id}c`).style.strokeDashoffset = 58 * (1 - ease(seg(t, 0.55, 1)));
};

/** 화면들을 왼쪽으로 밀며 넘긴다. at[i] = i 번째 화면이 들어오기 시작하는 때 */
function slides(at, t, d = 0.055) {
  const scr = [...document.querySelectorAll(".scr")];
  const n = scr.length;
  scr.forEach((el, i) => {
    const inn = i === 0 ? 1 : ease(seg(t, at[i], at[i] + d));
    const next = i === n - 1 ? seg(t, 1 - d, 1) : seg(t, at[i + 1], at[i + 1] + d);
    // 마지막 화면 다음에는 첫 화면이 다시 들어온다
    let x = (1 - inn) * 100 - ease(next) * 30;
    let z = i + 1;
    if (i === 0 && t > 1 - d) { x = (1 - ease(seg(t, 1 - d, 1))) * 100; z = 20; }
    el.style.transform = `translateX(${x}%)`;
    el.style.zIndex = z;
    el.style.visibility = i > 0 && inn === 0 ? "hidden" : "visible";
  });
}
const press = (q, t, at) => {
  const b = $(q);
  const k = seg(t, at - 0.03, at) * (1 - seg(t, at, at + 0.03));
  b.style.transform = `scale(${1 - k * 0.05})`;
  const tap = b.querySelector(".tap");
  const a = seg(t, at - 0.035, at + 0.045);
  tap.style.opacity = a > 0 && a < 1 ? Math.sin(a * Math.PI) : 0;
  tap.style.transform = `scale(${0.55 + a * 0.75})`;
};
const TAP = '<span class="tap" style="left:62%;top:55%"></span>';
const pills = (n) => document.querySelectorAll(".pills i").forEach((el, i) => el.classList.toggle("on", i === n));
const bar = (dark) => { $(".bar").style.color = dark ? "#fff" : "#14141a"; };

const SCENES = {
  verify: {
    pal: "violet", title: "인증하기", sub: "버튼 한 번이면 모든 채널이 열려요", pills: ["누르기", "승인", "완료"],
    html: `
      <div class="scr dark"><h2>인증하기</h2><small>아래 버튼을 눌러<br>인증을 시작해 주세요</small>
        <div class="big" style="background:#3a3560">${ic(I.shield, "#b9a8ff", 1.8).replace("<svg", '<svg style="width:72px"')}</div>
        <div class="btn" id="b1" style="margin-top:20px">인증하기${TAP}</div></div>
      <div class="scr"><h2 class="center" style="margin-top:4px">DOES에 연결할까요?</h2>
        <div class="row" style="margin-top:20px">${ic(I.user, "#6a4ff0")}내 프로필 확인</div>
        <div class="row">${ic(I.hash, "#6a4ff0")}서버 입장</div>
        <div class="btn" id="b2" style="margin-top:22px">승인${TAP}</div></div>
      <div class="scr center"><div class="big" style="margin-top:28px">${ring("r", "#6a4ff0")}</div><h2 id="done">인증 완료</h2><small>환영해요!</small></div>
      <div class="scr dark"><h2>DOES</h2><small>채널이 열렸어요</small><div style="height:10px"></div>
        ${["공지사항", "구매하기", "재고현황", "이용후기", "이벤트"].map((c) => `<div class="row ch"><span style="position:relative;width:22px;height:22px"><span class="l" style="position:absolute;inset:0">${ic(I.lock)}</span><span class="h" style="position:absolute;inset:0">${ic(I.hash)}</span></span>${c}</div>`).join("")}</div>`,
    at: [0, 0.22, 0.44, 0.68],
    draw(t) {
      press("#b1", t, 0.18); press("#b2", t, 0.4);
      drawRing("r", seg(t, 0.47, 0.6));
      $("#done").style.opacity = seg(t, 0.56, 0.6);
      document.querySelectorAll(".ch").forEach((el, i) => {
        const k = seg(t, 0.74 + i * 0.025, 0.78 + i * 0.025);
        el.style.color = k > 0.5 ? "#f2f3f5" : "#80848e";
        el.querySelector(".l").style.opacity = 1 - k; el.querySelector(".h").style.opacity = k;
        el.style.transform = `translateX(${Math.sin(k * Math.PI) * 7}px)`;
      });
      pills(t < 0.22 ? 0 : t < 0.44 ? 1 : 2);
      bar(t < 0.25 || (t > 0.71));
    },
  },
  suggest: {
    pal: "violet", title: "익명 건의함", sub: "누가 썼는지 남지 않아요", pills: ["적기", "보내기", "전달"],
    html: `
      <div class="scr"><h2>익명 건의</h2><small>편하게 적어 주세요</small>
        <div class="field"><span id="type"></span><span id="caret" style="display:inline-block;width:2px;height:20px;background:#6a4ff0;vertical-align:-3px;margin-left:1px"></span></div>
        <div class="btn" id="b1" style="margin-top:16px">보내기${TAP}</div></div>
      <div class="scr center" style="overflow:hidden"><div style="position:relative;height:190px;margin-top:8px">
        <div id="mail" style="position:absolute;left:50%;top:0;width:104px;margin-left:-52px;color:#6a4ff0">${ic('<rect x="3" y="5" width="18" height="14" rx="1.5" fill="#fff"/><path d="m4 7 8 6 8-6"/>', "#6a4ff0", 1.6)}</div>
        <div style="position:absolute;left:50%;bottom:0;margin-left:-84px;width:168px;height:100px;border-radius:16px;background:#6a4ff0;box-shadow:0 -7px 0 #4d34c9"><div style="width:104px;height:9px;border-radius:9px;background:#2a1a7a;margin:12px auto"></div><div style="color:#fff;font-size:24px;margin-top:12px">건의함</div></div></div>
        <h2 style="margin-top:22px">보내는 중</h2></div>
      <div class="scr center"><div class="big" style="margin-top:28px">${ring("r", "#6a4ff0")}</div><h2 id="done">잘 전달됐어요</h2><small>보낸 사람 익명</small></div>`,
    at: [0, 0.42, 0.68],
    draw(t) {
      const s = "이런 이벤트가 있으면 좋겠어요!";
      $("#type").textContent = [...s].slice(0, Math.round(seg(t, 0.05, 0.31) * s.length)).join("");
      $("#caret").style.opacity = t < 0.33 && Math.floor(t * 40) % 2 === 0 ? 1 : 0.15;
      press("#b1", t, 0.38);
      const k = seg(t, 0.48, 0.62);
      $("#mail").style.transform = `translateY(${ease(seg(k, 0, 0.35)) * -4 + Math.pow(seg(k, 0.35, 1), 2) * 118}px) scale(${1 - seg(k, 0.35, 1) * 0.2})`;
      $("#mail").style.clipPath = `inset(0 0 ${Math.max(0, seg(k, 0.6, 1) * 100)}% 0)`;
      drawRing("r", seg(t, 0.71, 0.84));
      $("#done").style.opacity = seg(t, 0.8, 0.84);
      pills(t < 0.36 ? 0 : t < 0.68 ? 1 : 2);
      bar(false);
    },
  },
  invite: {
    pal: "violet", title: "초대 이벤트", sub: "친구를 부르고 보상을 받아 가세요", pills: ["링크 만들기", "초대", "보상"],
    html: `
      <div class="scr"><h2>초대 이벤트</h2><small>내 링크로 친구를 불러요</small>
        <div class="big" style="background:#efecff">${ic(I.link, "#6a4ff0", 2).replace("<svg", '<svg style="width:68px"')}</div>
        <div class="btn" id="b1" style="margin-top:20px">내 초대 링크${TAP}</div></div>
      <div class="scr"><h2>초대한 친구</h2><div class="center" style="font-size:66px;line-height:1.1;margin:10px 0 2px;color:#6a4ff0"><span id="cnt">0</span><span style="font-size:28px;color:#14141a">명</span></div>
        ${["새 친구가 들어왔어요", "새 친구가 들어왔어요", "새 친구가 들어왔어요"].map((x) => `<div class="row fr" style="font-size:17px;padding:0 11px">${ic(I.user, "#6a4ff0")}${x}</div>`).join("")}</div>
      <div class="scr center"><div class="big" id="gift" style="margin-top:30px;background:#6a4ff0">${ic('<rect x="4" y="11" width="16" height="9" rx="1"/><path d="M3 7.5h18V11H3zM12 7.5V20M12 7.5C8 7.5 7 3 9.500 3S12 7.500 12 7.500s0-4.500 2.500-4.500 1.500 4.500-2.500 4.500z"/>', "#fff", 1.7).replace("<svg", '<svg style="width:74px"')}</div><h2>보상 도착</h2><small>순위 안에 들면 받아요</small></div>`,
    at: [0, 0.27, 0.68],
    draw(t) {
      press("#b1", t, 0.22);
      let n = 0;
      document.querySelectorAll(".fr").forEach((el, i) => {
        const k = seg(t, 0.35 + i * 0.09, 0.4 + i * 0.09);
        if (k > 0.3) n = i + 1;
        el.style.opacity = k; el.style.transform = `translateY(${(1 - ease(k)) * 24}px)`;
      });
      $("#cnt").textContent = n;
      const g = back(seg(t, 0.71, 0.79));
      $("#gift").style.transform = `scale(${0.4 + g * 0.6}) rotate(${Math.sin(seg(t, 0.8, 0.9) * Math.PI * 4) * 7}deg)`;
      pills(t < 0.27 ? 0 : t < 0.68 ? 1 : 2);
      bar(false);
    },
  },
  link: {
    pal: "green", title: "DOES", sub: "마크 계정부터 프로필 장식까지", pills: ["고르기", "결제", "받기"],
    html: `
      <div class="scr"><h2>상품 선택</h2><div style="height:4px"></div>
        ${[["gem", "마크 계정"], ["bolt", "서버부스트"], ["wand", "프로필 장식"]].map(([i, n], k) => `<div class="row" id="p${k}">${ic(I[i], "#23854f")}${n}<em></em></div>`).join("")}
        <div class="btn" id="b1" style="margin-top:18px;background:#23854f">구매하기${TAP}</div></div>
      <div class="scr center"><div class="big" style="margin-top:28px">${ring("r", "#23854f")}</div><h2 id="done">결제 완료</h2><small>포인트로 바로 결제</small></div>
      <div class="scr"><h2>상품이 도착했어요</h2><small>이용 내역에서 바로 확인</small>
        <div class="field center" style="min-height:0;padding:22px 6px;font-size:21px;letter-spacing:1px" id="code"></div>
        <div class="row" style="margin-top:12px">${ic(I.shield, "#23854f")}30일 보증</div></div>`,
    at: [0, 0.4, 0.68],
    draw(t) {
      [0, 1, 2].forEach((i) => {
        const on = i === (t < 0.1 ? -1 : t < 0.19 ? 2 : t < 0.27 ? 1 : 0) || (t > 0.94 && i === -1);
        const el = $(`#p${i}`);
        el.style.background = on ? "#dff3e6" : "#f2f2f6";
        const em = el.querySelector("em");
        em.style.background = on ? "#23854f" : "transparent"; em.style.borderColor = on ? "#23854f" : "#cfcfd9";
        em.innerHTML = on ? ic(I.check, "#fff", 4) : "";
      });
      press("#b1", t, 0.36);
      drawRing("r", seg(t, 0.44, 0.58)); $("#done").style.opacity = seg(t, 0.54, 0.58);
      const n = Math.round(seg(t, 0.72, 0.84) * 12);
      $("#code").textContent = "••••-••••-••••".slice(0, n + Math.floor(n / 5)) || " ";
      pills(t < 0.4 ? 0 : t < 0.68 ? 1 : 2);
      bar(false);
    },
  },
};

let cur;
window.setup = (name, bare) => {
  cur = SCENES[name];
  silk($("canvas"), cur.pal);
  $(".copy").innerHTML = bare ? "" : `<h1>${[...cur.title].map((c) => `<span>${c === " " ? "&nbsp;" : c}</span>`).join("")}</h1><p>${cur.sub}</p><div class="pills">${cur.pills.map((p) => `<i>${p}</i>`).join("")}</div>`;
  $(".glass").innerHTML = `<div class="bar" style="z-index:40"><b>9:41</b><u></u><b><svg width="24" height="12" viewBox="0 0 24 12"><rect x=".7" y=".7" width="20" height="10.600" rx="3" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="2.600" y="2.600" width="13" height="6.800" rx="1.500" fill="currentColor"/><path d="M22.500 4v4" stroke="currentColor" stroke-width="1.600"/></svg></b></div>${cur.html}`;
};
window.frame = (t) => { slides(cur.at, t); cur.draw(t); };
window.__ready = document.fonts.load("40px Site").then(() => true);
