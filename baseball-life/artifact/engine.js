"use strict";
var BL = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // artifact/entry.ts
  var entry_exports = {};
  __export(entry_exports, {
    ACTION_INFO: () => ACTION_INFO,
    AMATEUR_SLOTS: () => AMATEUR_SLOTS,
    BAT_KEYS: () => BAT_KEYS,
    COMMON_KEYS: () => COMMON_KEYS,
    FIELD_POSITIONS: () => FIELD_POSITIONS,
    GAIN: () => GAIN,
    GROWTH_LABEL: () => GROWTH_LABEL,
    HS_CITIES: () => HS_CITIES,
    HS_COLORS: () => HS_COLORS,
    HS_NAMES: () => HS_NAMES,
    LESSON_COST: () => LESSON_COST,
    MIN_SALARY: () => MIN_SALARY,
    PART_LABEL: () => PART_LABEL,
    PERSONALITY_DESC: () => PERSONALITY_DESC,
    PERSONALITY_LABEL: () => PERSONALITY_LABEL,
    PIT_KEYS: () => PIT_KEYS,
    POSITIONS: () => POSITIONS,
    POSITION_LABEL: () => POSITION_LABEL,
    POSITION_SHORT: () => POSITION_SHORT,
    POS_BIAS: () => POS_BIAS,
    PRO_SLOTS: () => PRO_SLOTS,
    PRO_TEAMS: () => PRO_TEAMS,
    RATING_LABEL: () => RATING_LABEL,
    Rng: () => Rng,
    SEVERITY_LABEL: () => SEVERITY_LABEL,
    TRAINABLE: () => TRAINABLE,
    UNI_NAMES: () => UNI_NAMES,
    addInto: () => addInto,
    ageDeficit: () => ageDeficit,
    ageGrowthMult: () => ageGrowthMult,
    ageOn: () => ageOn,
    amateurQuality: () => amateurQuality,
    amateurSchedule: () => amateurSchedule,
    amateurTourneyRoundDate: () => amateurTourneyRoundDate,
    amateurTourneyStart: () => amateurTourneyStart,
    applyDelta: () => applyDelta,
    avg: () => avg,
    basesText: () => basesText,
    batValue: () => batValue,
    battingTeam: () => battingTeam,
    blockedActions: () => blockedActions,
    boxOf: () => boxOf,
    buildTeam: () => buildTeam,
    clamp: () => clamp,
    currentBatterId: () => currentBatterId,
    currentPitcherId: () => currentPitcherId,
    declineStart: () => declineStart,
    draftDate: () => draftDate,
    effectiveRatings: () => effectiveRatings,
    emptyBat: () => emptyBat,
    emptyPit: () => emptyPit,
    era: () => era,
    fieldingTeam: () => fieldingTeam,
    fmt3: () => fmt3,
    fmtWon: () => fmtWon,
    formMultiplier: () => formMultiplier,
    generatePlayer: () => generatePlayer,
    grade: () => grade,
    injuryChance: () => injuryChance,
    innings: () => innings,
    isAllStarBreak: () => isAllStarBreak,
    isPitcherPos: () => isPitcherPos,
    marketSalary: () => marketSalary,
    newGame: () => newGame,
    newYearDate: () => newYearDate,
    nextConditionFatigue: () => nextConditionFatigue,
    obp: () => obp,
    ops: () => ops,
    overall: () => overall,
    pickStarter: () => pickStarter,
    posFit: () => posFit,
    proAge: () => proAge,
    proPhase: () => proPhase,
    proQuality: () => proQuality,
    proSchedule: () => proSchedule,
    proSeasonStart: () => proSeasonStart,
    randomName: () => randomName,
    ratingsOnly: () => ratingsOnly,
    readiness: () => readiness,
    rollInjury: () => rollInjury,
    rookieBonus: () => rookieBonus,
    roundRobin: () => roundRobin,
    run: () => run,
    salaryDeadline: () => salaryDeadline,
    seasonCloseDate: () => seasonCloseDate,
    simulateGame: () => simulateGame,
    situationHeader: () => situationHeader,
    slg: () => slg,
    toEPlayer: () => toEPlayer,
    trainingGain: () => trainingGain,
    userRole: () => userRole,
    velocityKmh: () => velocityKmh,
    whip: () => whip,
    yearlyDevelopment: () => yearlyDevelopment
  });

  // src/engine/rng.ts
  var Rng = class {
    constructor(state) {
      __publicField(this, "state", state);
      this.state = state >>> 0;
    }
    next() {
      this.state = this.state + 1831565813 >>> 0;
      let t = this.state;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }
    chance(p) {
      return this.next() < p;
    }
    int(min, max) {
      return min + Math.floor(this.next() * (max - min + 1));
    }
    range(min, max) {
      return min + this.next() * (max - min);
    }
    // 표준정규(Box-Muller) * sd + mean
    normal(mean = 0, sd = 1) {
      const u = Math.max(this.next(), 1e-12);
      const v = this.next();
      return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    }
    pick(arr) {
      return arr[Math.floor(this.next() * arr.length)];
    }
    weighted(items, weights) {
      const total = weights.reduce((a, b) => a + b, 0);
      let r = this.next() * total;
      for (let i = 0; i < items.length; i++) {
        r -= weights[i];
        if (r < 0) return items[i];
      }
      return items[items.length - 1];
    }
    shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(this.next() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    }
  };
  var clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // src/engine/types.ts
  var POSITIONS = ["SP", "RP", "CP", "C", "1B", "2B", "3B", "SS", "LF", "CF", "RF"];
  var POSITION_LABEL = {
    SP: "\uC120\uBC1C\uD22C\uC218",
    RP: "\uC911\uAC04\uACC4\uD22C",
    CP: "\uB9C8\uBB34\uB9AC\uD22C\uC218",
    C: "\uD3EC\uC218",
    "1B": "1\uB8E8\uC218",
    "2B": "2\uB8E8\uC218",
    "3B": "3\uB8E8\uC218",
    SS: "\uC720\uACA9\uC218",
    LF: "\uC88C\uC775\uC218",
    CF: "\uC911\uACAC\uC218",
    RF: "\uC6B0\uC775\uC218"
  };
  var POSITION_SHORT = {
    SP: "\uC120\uBC1C",
    RP: "\uC911\uACC4",
    CP: "\uB9C8\uBB34\uB9AC",
    C: "\uD3EC\uC218",
    "1B": "1\uB8E8",
    "2B": "2\uB8E8",
    "3B": "3\uB8E8",
    SS: "\uC720\uACA9",
    LF: "\uC88C\uC775",
    CF: "\uC911\uACAC",
    RF: "\uC6B0\uC775"
  };
  var isPitcherPos = (p) => p === "SP" || p === "RP" || p === "CP";
  var FIELD_POSITIONS = ["C", "1B", "2B", "3B", "SS", "LF", "CF", "RF"];
  var RATING_LABEL = {
    contact: "\uCEE8\uD0DD",
    power: "\uD30C\uC6CC",
    eye: "\uC120\uAD6C\uC548",
    speed: "\uC8FC\uB825",
    defense: "\uC218\uBE44",
    arm: "\uC1A1\uAD6C",
    clutch: "\uD074\uB7EC\uCE58",
    velocity: "\uAD6C\uC18D",
    stuff: "\uAD6C\uC704",
    command: "\uC81C\uAD6C",
    breaking: "\uBCC0\uD654\uAD6C",
    stamina: "\uCCB4\uB825",
    composure: "\uACBD\uAE30 \uC6B4\uC601",
    pressure: "\uC704\uAE30\uAD00\uB9AC",
    mental: "\uBA58\uD0C8",
    durability: "\uB0B4\uAD6C\uC131",
    potential: "\uC7A0\uC7AC\uB825",
    growth: "\uC131\uC7A5 \uC18D\uB3C4"
  };
  var BAT_KEYS = ["contact", "power", "eye", "speed", "defense", "arm", "clutch"];
  var PIT_KEYS = ["velocity", "stuff", "command", "breaking", "stamina", "composure", "pressure"];
  var COMMON_KEYS = ["mental", "durability"];
  var TRAINABLE = [...BAT_KEYS, ...PIT_KEYS, ...COMMON_KEYS];
  var GROWTH_LABEL = { EARLY: "\uC870\uC219\uD615", NORMAL: "\uBCF4\uD1B5\uD615", LATE: "\uB300\uAE30\uB9CC\uC131\uD615" };
  var PERSONALITY_LABEL = {
    DILIGENT: "\uC131\uC2E4\uD615",
    COMPETITIVE: "\uC2B9\uBD80\uC0AC\uD615",
    OPTIMISTIC: "\uB099\uCC9C\uD615",
    CAREFUL: "\uC2E0\uC911\uD615",
    FREE: "\uC790\uC720\uBD84\uBC29\uD615",
    LEADER: "\uB9AC\uB354\uD615"
  };
  var PERSONALITY_DESC = {
    DILIGENT: "\uD6C8\uB828 \uD6A8\uC728 +8%, \uAC10\uB3C5 \uC2E0\uB8B0\uB97C \uCC9C\uCC9C\uD788 \uAFB8\uC900\uD788 \uC313\uB294\uB2E4.",
    COMPETITIVE: "\uD074\uB7EC\uCE58\xB7\uC704\uAE30\uAD00\uB9AC +4, \uC2AC\uB7FC\uD504\uC5D0 \uC57D\uD558\uB2E4.",
    OPTIMISTIC: "\uCEE8\uB514\uC158 \uD68C\uBCF5\uC774 \uBE60\uB974\uACE0 \uC2AC\uB7FC\uD504\uC5D0\uC11C \uC27D\uAC8C \uBC97\uC5B4\uB09C\uB2E4.",
    CAREFUL: "\uBD80\uC0C1 \uD655\uB960 -15%, \uD53C\uB85C \uD68C\uBCF5\uC774 \uBE60\uB974\uB2E4. \uB300\uC2E0 \uC131\uC7A5 \uD3ED\uC774 \uB2E4\uC18C \uC791\uB2E4.",
    FREE: "\uC131\uC7A5 \uD3B8\uCC28\uAC00 \uD06C\uACE0 \uC5B8\uB860\xB7\uD32C \uC774\uBCA4\uD2B8\uAC00 \uC7A6\uB2E4.",
    LEADER: "\uAC10\uB3C5 \uC2E0\uB8B0\uB3C4 \uC0C1\uC2B9\uC774 \uBE60\uB974\uACE0 \uD300 \uBD84\uC704\uAE30\uC5D0 \uAC15\uD558\uB2E4."
  };
  var emptyBat = () => ({ g: 0, pa: 0, ab: 0, h: 0, d2: 0, d3: 0, hr: 0, rbi: 0, r: 0, bb: 0, hbp: 0, so: 0, sb: 0, cs: 0, sf: 0, sh: 0, gidp: 0, e: 0 });
  var emptyPit = () => ({ g: 0, gs: 0, w: 0, l: 0, sv: 0, hd: 0, outs: 0, h: 0, r: 0, er: 0, bb: 0, hbp: 0, so: 0, hr: 0, bf: 0, np: 0, cg: 0 });
  function addInto(target, src) {
    for (const k of Object.keys(src)) {
      const v = src[k];
      if (typeof v === "number") target[k] = (target[k] || 0) + v;
    }
    return target;
  }
  var fmt3 = (v) => Number.isFinite(v) ? v.toFixed(3).replace(/^0\./, ".") : ".000";
  var avg = (b) => b.ab > 0 ? b.h / b.ab : 0;
  var obp = (b) => {
    const d = b.ab + b.bb + b.hbp + b.sf;
    return d > 0 ? (b.h + b.bb + b.hbp) / d : 0;
  };
  var slg = (b) => {
    if (b.ab === 0) return 0;
    const tb = b.h + b.d2 + 2 * b.d3 + 3 * b.hr;
    return tb / b.ab;
  };
  var ops = (b) => obp(b) + slg(b);
  var innings = (outs) => `${Math.floor(outs / 3)}${outs % 3 ? " " + outs % 3 + "/3" : ""}`;
  var era = (p) => p.outs > 0 ? p.er * 27 / p.outs : p.er > 0 ? 99.99 : 0;
  var whip = (p) => p.outs > 0 ? (p.h + p.bb) * 3 / p.outs : 0;

  // src/engine/ratings.ts
  var norm = (w) => {
    const s = Object.values(w).reduce((a, b) => a + (b ?? 0), 0);
    const out = {};
    for (const k of Object.keys(w)) out[k] = (w[k] ?? 0) / s;
    return out;
  };
  var HIT_W = {
    DEFAULT: norm({ contact: 0.26, power: 0.22, eye: 0.12, speed: 0.08, defense: 0.16, arm: 0.07, clutch: 0.05, mental: 0.04 }),
    C: norm({ contact: 0.2, power: 0.14, eye: 0.1, speed: 0.02, defense: 0.26, arm: 0.14, clutch: 0.06, mental: 0.08 }),
    "1B": norm({ contact: 0.3, power: 0.3, eye: 0.14, speed: 0.04, defense: 0.1, arm: 0.02, clutch: 0.06, mental: 0.04 }),
    SS: norm({ contact: 0.2, power: 0.12, eye: 0.1, speed: 0.1, defense: 0.26, arm: 0.12, clutch: 0.05, mental: 0.05 }),
    "2B": norm({ contact: 0.22, power: 0.14, eye: 0.1, speed: 0.1, defense: 0.22, arm: 0.08, clutch: 0.06, mental: 0.08 }),
    CF: norm({ contact: 0.22, power: 0.14, eye: 0.1, speed: 0.16, defense: 0.2, arm: 0.08, clutch: 0.05, mental: 0.05 })
  };
  var PIT_W = {
    SP: norm({ velocity: 0.15, stuff: 0.2, command: 0.18, breaking: 0.15, stamina: 0.14, composure: 0.08, pressure: 0.06, mental: 0.04 }),
    RP: norm({ velocity: 0.2, stuff: 0.24, command: 0.17, breaking: 0.16, stamina: 0.04, composure: 0.06, pressure: 0.09, mental: 0.04 })
  };
  function weighted(r, w) {
    let s = 0;
    for (const k of Object.keys(w)) s += r[k] * (w[k] ?? 0);
    return s;
  }
  function overall(r, pos) {
    if (isPitcherPos(pos)) return weighted(r, pos === "SP" ? PIT_W.SP : PIT_W.RP);
    return weighted(r, HIT_W[pos] ?? HIT_W.DEFAULT);
  }
  var batValue = (r) => r.contact * 0.38 + r.power * 0.32 + r.eye * 0.18 + r.speed * 0.07 + r.clutch * 0.05;
  var velocityKmh = (v) => Math.round(126 + v * 0.32);
  function formMultiplier(f) {
    const m = 0.88 + f.condition * 14e-4 - Math.max(0, f.fatigue - 35) * 3e-3 - (f.returning ?? 0) - (f.slump ?? 0);
    return clamp(m, 0.68, 1.03);
  }
  var NO_SCALE = ["potential", "growth", "durability", "mental"];
  function effectiveRatings(r, f) {
    const m = formMultiplier(f);
    const out = { ...r };
    for (const k of TRAINABLE) if (!NO_SCALE.includes(k)) out[k] = r[k] * m;
    return out;
  }
  function ratingsOnly(s) {
    const { caps: _c, ...r } = s;
    void _c;
    return r;
  }
  function grade(v) {
    if (v >= 90) return "S";
    if (v >= 80) return "A+";
    if (v >= 72) return "A";
    if (v >= 65) return "B+";
    if (v >= 58) return "B";
    if (v >= 50) return "C+";
    if (v >= 42) return "C";
    if (v >= 34) return "D+";
    if (v >= 26) return "D";
    return "E";
  }
  function ageOn(birth, on) {
    let a = on.getUTCFullYear() - birth.getUTCFullYear();
    const m = on.getUTCMonth() - birth.getUTCMonth();
    if (m < 0 || m === 0 && on.getUTCDate() < birth.getUTCDate()) a--;
    return a;
  }

  // src/engine/names.ts
  var SURNAMES = ["\uAE40", "\uC774", "\uBC15", "\uCD5C", "\uC815", "\uAC15", "\uC870", "\uC724", "\uC7A5", "\uC784", "\uD55C", "\uC624", "\uC11C", "\uC2E0", "\uAD8C", "\uD669", "\uC548", "\uC1A1", "\uB958", "\uD64D", "\uC804", "\uACE0", "\uBB38", "\uC591", "\uC190", "\uBC30", "\uBC31", "\uD5C8", "\uC720", "\uB0A8", "\uC2EC", "\uB178", "\uD558", "\uACFD", "\uC131", "\uCC28", "\uC8FC", "\uC6B0", "\uAD6C", "\uBBFC"];
  var SW = [21, 14, 8, 4.5, 4.2, 2.6, 2.6, 2.4, 2.4, 2.3, 2.2, 2, 2, 1.9, 1.9, 1.6, 1.6, 1.5, 1.5, 1.4, 1.4, 1.3, 1.3, 1.2, 1.2, 1.1, 1.1, 1, 1, 0.9, 0.9, 0.8, 0.8, 0.7, 0.7, 0.6, 0.6, 0.5, 0.5, 0.4];
  var FIRST = ["\uBBFC", "\uC11C", "\uB3C4", "\uC608", "\uC2DC", "\uD558", "\uC8FC", "\uC9C0", "\uC900", "\uD604", "\uAC74", "\uC6B0", "\uC2B9", "\uC7AC", "\uD0DC", "\uC740", "\uC720", "\uC815", "\uB3D9", "\uC131", "\uC0C1", "\uC9C4", "\uC601", "\uAC15", "\uCC2C", "\uD615", "\uC885", "\uC724", "\uB300", "\uC138", "\uAE30", "\uC6D0"];
  var SECOND = ["\uC900", "\uC724", "\uC6B0", "\uD638", "\uD6C4", "\uD604", "\uC9C4", "\uBBFC", "\uC11C", "\uD6C8", "\uD601", "\uBE48", "\uC6D0", "\uC131", "\uC7AC", "\uD658", "\uADDC", "\uBC94", "\uC11D", "\uC6B1", "\uC218", "\uACB8", "\uCC2C", "\uC601", "\uC728", "\uD55C", "\uC644", "\uBE48", "\uCCA0", "\uC2DD"];
  function randomName(rng2) {
    return rng2.weighted(SURNAMES, SW) + rng2.pick(FIRST) + rng2.pick(SECOND);
  }
  var PRO_TEAMS = [
    { city: "\uC11C\uC6B8", name: "\uC11C\uC6B8 \uBA54\uD2B8\uB85C \uBE14\uB8E8\uC6E8\uC77C\uC988", short: "\uC11C\uC6B8", color: "#1d4ed8" },
    { city: "\uACE0\uC591", name: "\uACE0\uC591 \uC2A4\uD0C0 \uD638\uD06C\uC2A4", short: "\uACE0\uC591", color: "#0f172a" },
    { city: "\uC778\uCC9C", name: "\uC778\uCC9C \uD558\uBC84 \uC2DC\uAC78\uC2A4", short: "\uC778\uCC9C", color: "#0ea5e9" },
    { city: "\uC218\uC6D0", name: "\uC218\uC6D0 \uC2A4\uCE74\uC774 \uD330\uCEE8\uC2A4", short: "\uC218\uC6D0", color: "#b91c1c" },
    { city: "\uB300\uC804", name: "\uB300\uC804 \uC544\uD06C \uB85C\uCF13\uCE20", short: "\uB300\uC804", color: "#ea580c" },
    { city: "\uB300\uAD6C", name: "\uB300\uAD6C \uB808\uB4DC \uBD88\uC2A4", short: "\uB300\uAD6C", color: "#dc2626" },
    { city: "\uAD11\uC8FC", name: "\uAD11\uC8FC \uADF8\uB9B0 \uB4DC\uB798\uACE4\uC988", short: "\uAD11\uC8FC", color: "#15803d" },
    { city: "\uBD80\uC0B0", name: "\uBD80\uC0B0 \uC624\uC158 \uC2DC\uB77C\uC774\uC5B8\uC988", short: "\uBD80\uC0B0", color: "#1e3a8a" },
    { city: "\uCC3D\uC6D0", name: "\uCC3D\uC6D0 \uC2A4\uD2F8 \uD0C0\uC774\uD0C4\uC2A4", short: "\uCC3D\uC6D0", color: "#475569" },
    { city: "\uC6B8\uC0B0", name: "\uC6B8\uC0B0 \uBE14\uB808\uC774\uC988", short: "\uC6B8\uC0B0", color: "#c2410c" }
  ];
  var HS_NAMES = ["\uD55C\uAC15", "\uCCAD\uC6B4", "\uB300\uC131", "\uBC31\uB9C8", "\uC9C4\uC131", "\uD55C\uBE5B", "\uB3D9\uBA85", "\uC11C\uB9BC", "\uAD11\uBA85", "\uC138\uC885", "\uD0DC\uBC31", "\uD478\uB978", "\uC2E0\uD765", "\uBA85\uC131", "\uC728\uACE1", "\uC0BC\uD638"];
  var HS_CITIES = ["\uC11C\uC6B8", "\uC11C\uC6B8", "\uC778\uCC9C", "\uC218\uC6D0", "\uB300\uC804", "\uB300\uAD6C", "\uAD11\uC8FC", "\uBD80\uC0B0", "\uCC3D\uC6D0", "\uC6B8\uC0B0", "\uCCAD\uC8FC", "\uC804\uC8FC", "\uCD98\uCC9C", "\uC81C\uC8FC", "\uD3EC\uD56D", "\uBAA9\uD3EC"];
  var UNI_NAMES = ["\uD55C\uC6B8", "\uC0C8\uBE5B", "\uCCAD\uC194", "\uBBF8\uB798", "\uAC00\uC628", "\uB204\uB9AC", "\uB2E4\uC19C", "\uD558\uB2AC"];
  var HS_COLORS = ["#2563eb", "#16a34a", "#dc2626", "#9333ea", "#ea580c", "#0891b2", "#ca8a04", "#be185d", "#4d7c0f", "#0f766e", "#7c3aed", "#b45309", "#1d4ed8", "#be123c", "#047857", "#6d28d9"];

  // src/engine/generate.ts
  var POS_BIAS = {
    C: { eye: 2, speed: -10, defense: 8, arm: 10, mental: 4 },
    "1B": { contact: 2, power: 10, eye: 2, speed: -10, defense: -8, arm: -8 },
    "2B": { contact: 2, power: -6, speed: 4, defense: 6 },
    "3B": { power: 6, speed: -2, defense: 2, arm: 6 },
    SS: { contact: -2, power: -8, eye: -2, speed: 6, defense: 12, arm: 8 },
    LF: { contact: 2, power: 6, defense: -2 },
    CF: { power: -2, speed: 10, defense: 8, arm: 2 },
    RF: { power: 6, arm: 10 },
    SP: { stamina: 10, command: 2, composure: 3 },
    RP: { stamina: -14, velocity: 4, stuff: 3 },
    CP: { stamina: -20, velocity: 8, stuff: 8, pressure: 8 }
  };
  function ageDeficit(age, growth) {
    const shift = growth === "EARLY" ? 1.5 : growth === "LATE" ? -1.5 : 0;
    const a = age + shift;
    const tbl = [[17, 18], [18, 16], [19, 14], [20, 11], [21, 8], [22, 6], [23, 4], [24, 2.5], [25, 1.2], [26, 0], [30, 0], [31, 1.5], [32, 3], [33, 4.5], [34, 6], [35, 8], [36, 10.5], [40, 16]];
    if (a <= tbl[0][0]) return tbl[0][1];
    for (let i = 1; i < tbl.length; i++) {
      if (a <= tbl[i][0]) {
        const [x0, y0] = tbl[i - 1];
        const [x1, y1] = tbl[i];
        return y0 + (y1 - y0) * (a - x0) / (x1 - x0);
      }
    }
    return 18;
  }
  var PERSONALITIES = ["DILIGENT", "COMPETITIVE", "OPTIMISTIC", "CAREFUL", "FREE", "LEADER"];
  function generatePlayer(inp) {
    const { rng: rng2, age, position } = inp;
    const growthType = inp.growthType ?? rng2.weighted(["EARLY", "NORMAL", "LATE"], [0.25, 0.55, 0.2]);
    const personality = inp.personality ?? rng2.pick(PERSONALITIES);
    const pitcher = isPitcherPos(position);
    const q = inp.quality - ageDeficit(age, growthType);
    const sd = inp.spread ?? 8;
    const bias = POS_BIAS[position];
    const r = {};
    const rnd = () => rng2.normal(0, sd);
    const hitKeys = ["contact", "power", "eye", "speed", "defense", "arm", "clutch"];
    const pitKeys = ["velocity", "stuff", "command", "breaking", "stamina", "composure", "pressure"];
    const talent = rng2.normal(0, sd * 0.6);
    for (const k of hitKeys) {
      r[k] = pitcher ? clamp(15 + rng2.normal(0, 5) + (k === "speed" ? 10 : 0) + (k === "defense" ? 20 : 0) + (k === "arm" ? 20 : 0), 5, 45) : clamp(q + (bias[k] ?? 0) + talent * 0.5 + rnd(), 10, 99);
    }
    for (const k of pitKeys) {
      r[k] = pitcher ? clamp(q + (bias[k] ?? 0) + talent * 0.5 + rnd(), 10, 99) : clamp(10 + rng2.normal(0, 4), 3, 25);
    }
    r.mental = clamp(q + (bias.mental ?? 0) + 4 + rng2.normal(0, 10), 15, 99);
    r.durability = clamp(55 + rng2.normal(0, 14), 20, 95);
    r.growth = clamp(55 + rng2.normal(0, 16), 15, 95);
    if (personality === "COMPETITIVE") {
      r.clutch = clamp(r.clutch + 4, 0, 99);
      r.pressure = clamp(r.pressure + 4, 0, 99);
    }
    const ovr = overall(r, position);
    const potential = clamp(inp.potential ?? ovr + Math.max(0, ageDeficit(age, growthType)) * 1.1 + rng2.normal(3, 5), ovr + 1, 99);
    r.potential = potential;
    const caps = {};
    for (const k of TRAINABLE) {
      const isBat = hitKeys.includes(k);
      const relevant = pitcher ? !isBat || false : isBat || k === "mental" || k === "durability";
      if (k === "mental" || k === "durability") {
        caps[k] = clamp(Math.max(r[k] + 4, potential + (k === "mental" ? 4 : 0) + rng2.normal(0, 8)), r[k], 99);
        continue;
      }
      caps[k] = relevant ? clamp(Math.max(r[k] + 2, potential + (bias[k] ?? 0) + rng2.normal(0, 6)), r[k], 99) : r[k] + 3;
    }
    const hand = rng2.chance(0.28) ? "L" : "R";
    const bats = pitcher ? rng2.chance(0.15) ? "L" : hand === "L" ? "L" : "R" : rng2.weighted(["R", "L", "S"], [0.58, 0.32, 0.1]);
    const h = Math.round(rng2.normal(pitcher ? 183 : 179, 5.2));
    const bmi = rng2.normal(24.5, 1.8);
    const w = Math.round(bmi * (h / 100) ** 2 + (position === "1B" || position === "C" ? 5 : 0));
    return {
      name: randomName(rng2),
      heightCm: clamp(h, 165, 198),
      weightKg: clamp(w, 62, 120),
      bats,
      throwsHand: pitcher ? hand : rng2.chance(0.07) ? "L" : "R",
      position,
      personality,
      growthType,
      ratings: { ...r, caps }
    };
  }
  var PRO_SLOTS = [
    ...Array(5).fill({ pos: "SP", level: "ONE" }),
    ...Array(6).fill({ pos: "RP", level: "ONE" }),
    { pos: "CP", level: "ONE" },
    { pos: "C", level: "ONE" },
    { pos: "C", level: "ONE" },
    { pos: "1B", level: "ONE" },
    { pos: "1B", level: "ONE" },
    { pos: "2B", level: "ONE" },
    { pos: "2B", level: "ONE" },
    { pos: "3B", level: "ONE" },
    { pos: "3B", level: "ONE" },
    { pos: "SS", level: "ONE" },
    { pos: "SS", level: "ONE" },
    { pos: "LF", level: "ONE" },
    { pos: "LF", level: "ONE" },
    { pos: "CF", level: "ONE" },
    { pos: "CF", level: "ONE" },
    { pos: "RF", level: "ONE" },
    { pos: "RF", level: "ONE" },
    ...Array(5).fill({ pos: "SP", level: "TWO" }),
    ...Array(4).fill({ pos: "RP", level: "TWO" }),
    { pos: "C", level: "TWO" },
    { pos: "C", level: "TWO" },
    { pos: "1B", level: "TWO" },
    { pos: "2B", level: "TWO" },
    { pos: "3B", level: "TWO" },
    { pos: "SS", level: "TWO" },
    { pos: "LF", level: "TWO" },
    { pos: "CF", level: "TWO" },
    { pos: "RF", level: "TWO" }
  ];
  function proAge(rng2, level) {
    const t = rng2.next();
    if (level === "TWO") return t < 0.7 ? rng2.int(19, 23) : rng2.int(24, 29);
    return t < 0.1 ? rng2.int(19, 21) : t < 0.38 ? rng2.int(22, 25) : t < 0.68 ? rng2.int(26, 29) : t < 0.92 ? rng2.int(30, 33) : rng2.int(34, 38);
  }
  function proQuality(rng2, level) {
    return level === "ONE" ? rng2.normal(55, 6.5) : rng2.normal(46, 5);
  }
  function amateurQuality(rng2, kind) {
    return kind === "HS" ? rng2.normal(51, 6.5) : rng2.normal(54, 6);
  }
  var AMATEUR_SLOTS = ["SP", "SP", "SP", "RP", "RP", "CP", "C", "C", "1B", "2B", "2B", "3B", "SS", "SS", "LF", "CF", "CF", "RF"];

  // src/engine/lineup.ts
  var IF = ["1B", "2B", "3B", "SS"];
  var OF = ["LF", "CF", "RF"];
  function posFit(player, target) {
    if (player === target) return 1;
    if (target === "C" || player === "C") return target === "C" ? 0.55 : 0.8;
    if (IF.includes(player) && IF.includes(target)) return target === "1B" ? 0.96 : 0.9;
    if (OF.includes(player) && OF.includes(target)) return 0.93;
    if (target === "1B") return 0.9;
    return 0.84;
  }
  function toEPlayer(p) {
    return { id: p.id, name: p.name, pos: p.pos, bats: p.bats, throws: p.throws, r: effectiveRatings(p.ratings, p.form), isUser: p.isUser };
  }
  var score = (p, pos) => {
    const base = overall(p.ratings, pos) * posFit(p.pos, pos);
    const form = (p.form.condition - 70) * 0.04 - Math.max(0, p.form.fatigue - 50) * 0.08;
    const fav = p.isUser ? (p.trust - 50) * 0.08 : (p.trust - 50) * 0.02;
    return base + form + fav;
  };
  function pickStarter(roster, gameNo, rotationSize = 5) {
    const sps = roster.filter((p) => p.pos === "SP" && p.healthy).sort((a, b) => score(b, "SP") - score(a, "SP")).slice(0, rotationSize);
    if (!sps.length) {
      const any = roster.filter((p) => isPitcherPos(p.pos) && p.healthy).sort((a, b) => a.form.fatigue - b.form.fatigue);
      return any[0];
    }
    const ordered = [...sps].sort((a, b) => a.id.localeCompare(b.id));
    for (let k = 0; k < ordered.length; k++) {
      const c = ordered[(gameNo + k) % ordered.length];
      if (c.form.fatigue <= 42) return c;
    }
    return [...ordered].sort((a, b) => a.form.fatigue - b.form.fatigue)[0];
  }
  function buildTeam(info, roster, gameNo, rotationSize = 5) {
    let healthy = roster.filter((p) => p.healthy);
    if (healthy.length < 13 || !healthy.some((p) => isPitcherPos(p.pos))) {
      const rest = roster.filter((p) => !p.healthy).sort((a, b) => a.form.fatigue - b.form.fatigue);
      healthy = [...healthy, ...rest.slice(0, Math.max(0, 14 - healthy.length))];
      if (!healthy.some((p) => isPitcherPos(p.pos))) {
        const pit = rest.find((p) => isPitcherPos(p.pos));
        if (pit && !healthy.includes(pit)) healthy.push(pit);
      }
    }
    const starter = pickStarter(healthy, gameNo, rotationSize);
    const hitters = healthy.filter((p) => !isPitcherPos(p.pos) && p.form.fatigue <= 92);
    const used = /* @__PURE__ */ new Set();
    const assign = {};
    for (const pos of ["C", "SS", "CF", "2B", "3B", "RF", "LF", "1B"]) {
      const cand = hitters.filter((h) => !used.has(h.id)).sort((a, b) => score(b, pos) - score(a, pos))[0];
      if (cand) {
        assign[pos] = cand;
        used.add(cand.id);
      }
    }
    for (const pos of FIELD_POSITIONS) {
      if (!assign[pos]) {
        const any = healthy.find((p) => !used.has(p.id) && p.id !== starter.id);
        if (any) {
          assign[pos] = any;
          used.add(any.id);
        }
      }
    }
    const fielders = FIELD_POSITIONS.map((pos) => ({ pos, p: assign[pos] }));
    const sorted = [...fielders].sort((a, b) => batValue(b.p.ratings) - batValue(a.p.ratings));
    const ord = [sorted[3], sorted[2], sorted[0], sorted[1], sorted[4], sorted[5], sorted[6], sorted[7]];
    const lineup = ord.map((o) => ({ pid: o.p.id, pos: o.pos }));
    lineup.push({ pid: starter.id, pos: "P" });
    const bench = healthy.filter((p) => !isPitcherPos(p.pos) && !used.has(p.id)).map((p) => p.id);
    const bullpenPl = healthy.filter((p) => isPitcherPos(p.pos) && p.id !== starter.id && p.form.fatigue <= 58);
    const roles = {};
    for (const p of healthy) if (isPitcherPos(p.pos)) roles[p.id] = p.pos;
    const players = {};
    for (const p of healthy) players[p.id] = toEPlayer(p);
    return {
      setup: { id: info.id, name: info.name, short: info.short, lineup, bench, bullpen: bullpenPl.map((p) => p.id), roles },
      players,
      startingPitcher: starter.id
    };
  }

  // src/engine/game.ts
  function newGame(setup) {
    var _a;
    const mk = (t) => ({
      id: t.id,
      name: t.name,
      short: t.short,
      lineup: t.lineup.map((l) => ({ ...l })),
      bench: [...t.bench],
      bullpen: [...t.bullpen],
      roles: { ...t.roles },
      idx: 0,
      pitcher: t.lineup.find((l) => l.pos === "P").pid,
      removed: []
    });
    const s = {
      rng: setup.seed >>> 0,
      players: setup.players,
      teams: [mk(setup.away), mk(setup.home)],
      inning: 1,
      half: 0,
      outs: 0,
      balls: 0,
      strikes: 0,
      bases: [null, null, null],
      charged: [null, null, null],
      unearned: [false, false, false],
      score: [0, 0],
      line: [[], []],
      bat: {},
      pit: {},
      used: [],
      pcount: {},
      entered: {},
      leftLead: {},
      candW: [null, null],
      candL: [null, null],
      starter: [mkP(setup.away), mkP(setup.home)],
      maxInnings: setup.maxInnings ?? 12,
      allowTie: setup.allowTie ?? true,
      userId: setup.userId,
      autoPA: false,
      autoAll: false,
      paStarted: false,
      pitchNo: 0,
      finished: false,
      logOn: setup.log ?? false,
      log: [],
      inningRuns: 0,
      paPitches: 0,
      side: {}
    };
    s.teams.forEach((t, ti) => {
      for (const id of [...t.lineup.map((l) => l.pid), ...t.bench, ...t.bullpen]) s.side[id] = ti;
    });
    for (const t of s.teams) {
      for (const l of t.lineup) touch(s, l.pid);
      const sp = t.pitcher;
      (_a = s.pit)[sp] ?? (_a[sp] = emptyPit());
      s.pit[sp].gs = 1;
      s.entered[sp] = { inning: 1, lead: 0, outs: 0, role: "SP" };
    }
    s.line[0].push(0);
    return s;
  }
  function mkP(t) {
    return t.lineup.find((l) => l.pos === "P").pid;
  }
  function touch(s, id) {
    var _a;
    if (!s.used.includes(id)) {
      s.used.push(id);
      (_a = s.bat)[id] ?? (_a[id] = emptyBat());
      s.bat[id].g = 1;
    }
  }
  function pl(s, id) {
    return s.players[id];
  }
  var rng = (s) => {
    const r = new Rng(s.rng);
    return { r, save: () => {
      s.rng = r.state;
    } };
  };
  function say(s, k, t) {
    if (s.logOn) s.log.push([k, t]);
  }
  var battingTeam = (s) => s.teams[s.half];
  var fieldingTeam = (s) => s.teams[1 - s.half];
  var currentBatterId = (s) => battingTeam(s).lineup[battingTeam(s).idx].pid;
  var currentPitcherId = (s) => fieldingTeam(s).pitcher;
  function basesText(s) {
    const [a, b, c] = s.bases.map((x) => !!x);
    if (a && b && c) return "\uB9CC\uB8E8";
    if (!a && !b && !c) return "\uC8FC\uC790 \uC5C6\uC74C";
    return [a ? "1" : "", b ? "2" : "", c ? "3" : ""].filter(Boolean).join("\xB7") + "\uB8E8 \uC8FC\uC790";
  }
  function situationHeader(s) {
    return `[${s.inning}\uD68C ${s.half === 0 ? "\uCD08" : "\uB9D0"} / ${s.outs}\uC544\uC6C3 / ${basesText(s)}]`;
  }
  function fielderAt(s, pos) {
    const t = fieldingTeam(s);
    const slot = t.lineup.find((l) => l.pos === pos) ?? t.lineup[0];
    return pl(s, slot.pid);
  }
  function pitchLimit(s, id) {
    const p = pl(s, id);
    const role = s.entered[id]?.role ?? "SP";
    if (role === "SP") return 62 + p.r.stamina * 0.55;
    if (role === "CP") return 20 + p.r.stamina * 0.35;
    return 24 + p.r.stamina * 0.45;
  }
  function fadedPitcher(s, id) {
    const p = pl(s, id).r;
    const over = (s.pcount[id] ?? 0) / pitchLimit(s, id);
    const f = over > 0.7 ? 1 - Math.min(0.3, (over - 0.7) * 0.55) : 1;
    return { ...p, stuff: p.stuff * f, command: p.command * f, velocity: p.velocity * (0.5 + 0.5 * f), breaking: p.breaking * f };
  }
  function leverage(s) {
    const diff = Math.abs(s.score[0] - s.score[1]);
    const late = s.inning >= 7 ? 1 : s.inning >= 5 ? 0.6 : 0.3;
    const close = diff <= 1 ? 1 : diff <= 3 ? 0.6 : 0.15;
    const risp = s.bases[1] || s.bases[2] ? 1 : s.bases[0] ? 0.6 : 0.4;
    return clamp(late * close * risp, 0.05, 1);
  }
  function userRole(s) {
    if (s.finished || !s.userId || s.autoAll || s.autoPA) return null;
    if (currentBatterId(s) === s.userId) return "BAT";
    if (currentPitcherId(s) === s.userId) return "PITCH";
    return null;
  }
  function run(s, dec, stopAtUser = true) {
    if (dec?.auto === "GAME") s.autoAll = true;
    let first = true;
    let guard = 0;
    while (!s.finished && guard++ < 2e4) {
      if (!s.paStarted) startPA(s);
      if (!s.paStarted || s.finished) continue;
      const role = stopAtUser ? userRole(s) : null;
      if (role && !(first && dec && (dec.bat || dec.pitch || dec.auto))) return "DECISION";
      if (role && first && dec?.auto === "PA") s.autoPA = true;
      playPitch(s, first ? dec : void 0);
      first = false;
    }
    return s.finished ? "END" : "DECISION";
  }
  function startPA(s) {
    s.paStarted = true;
    s.autoPA = false;
    managerMoves(s);
    const b = pl(s, currentBatterId(s));
    const p = pl(s, currentPitcherId(s));
    say(s, "hdr", situationHeader(s));
    say(s, "hdr", `\uD0C0\uC790: ${b.name}${b.isUser ? " \u2605" : ""} (${b.bats === "S" ? "\uC591\uD0C0" : b.bats === "L" ? "\uC88C\uD0C0" : "\uC6B0\uD0C0"})  /  \uD22C\uC218: ${p.name}${p.isUser ? " \u2605" : ""} (${p.throws === "L" ? "\uC88C\uD22C" : "\uC6B0\uD22C"}) \xB7 ${s.pcount[p.id] ?? 0}\uAD6C`);
    tryStolenBase(s);
  }
  function bullpenPick(s, t, high, closer) {
    const avail = t.bullpen.filter((id) => !t.removed.includes(id) && id !== t.pitcher);
    if (!avail.length) return null;
    if (closer) {
      const c = avail.find((id) => t.roles[id] === "CP");
      if (c) return c;
    }
    const scored = avail.map((id) => ({ id, v: overall(pl(s, id).r, "RP") + (t.roles[id] === "CP" && !closer ? -8 : 0) }));
    scored.sort((a, b) => b.v - a.v);
    return high ? scored[0].id : scored[scored.length - 1].id;
  }
  function bringPitcher(s, t, id, reason) {
    var _a;
    const old = t.pitcher;
    t.removed.push(old);
    t.bullpen = t.bullpen.filter((x) => x !== id);
    const ti = s.teams.indexOf(t);
    const lead = s.score[ti] - s.score[1 - ti];
    s.leftLead[old] = lead > 0;
    t.pitcher = id;
    const slot = t.lineup.find((l) => l.pos === "P");
    if (slot) slot.pid = id;
    touch(s, id);
    (_a = s.pit)[id] ?? (_a[id] = emptyPit());
    s.pit[id].g += 1;
    const role = t.roles[id] ?? "RP";
    s.entered[id] = { inning: s.inning, lead, outs: s.outs, role: role === "SP" ? "RP" : role };
    say(s, "sub", `\u26BE [\uD22C\uC218 \uAD50\uCCB4] ${t.short} \u2014 ${pl(s, old).name} \u2192 ${pl(s, id).name} (${reason})`);
  }
  function managerMoves(s) {
    const ft = fieldingTeam(s);
    const bt = battingTeam(s);
    const fi = 1 - s.half;
    const lead = s.score[fi] - s.score[1 - fi];
    const rg = rng(s);
    const cur = ft.pitcher;
    const curPl = pl(s, cur);
    const slotP = ft.lineup.find((l) => l.pos === "P");
    const pc = s.pcount[cur] ?? 0;
    const limit = pitchLimit(s, cur);
    const line = s.pit[cur] ?? emptyPit();
    const role = s.entered[cur]?.role ?? "SP";
    const startOfInning = s.outs === 0 && s.balls === 0 && s.strikes === 0 && !s.bases.some(Boolean) && s.pitchNo === 0;
    void startOfInning;
    let reason = null;
    let pick = null;
    const closeLate = s.inning >= 8 && lead > 0 && lead <= 3;
    const nonPitcherInSlot = !isPitcherPos(pl(s, slotP.pid).pos);
    if (nonPitcherInSlot) {
      reason = "\uB300\uD0C0 \uC774\uD6C4 \uAD50\uCCB4";
      pick = bullpenPick(s, ft, Math.abs(lead) <= 2 && s.inning >= 6, s.inning >= 9 && lead > 0 && lead <= 3);
    } else {
      if (pc >= limit) {
        reason = "\uD22C\uAD6C \uC218 \uC81C\uD55C";
      } else if (role === "SP" && (line.er >= 6 || line.er >= 4 && pc > limit * 0.65 || line.h + line.bb >= 11 && pc > 70)) reason = "\uB09C\uC870";
      else if (role !== "SP" && (s.inningRuns >= 3 || line.er >= 3 && pc > 10)) reason = "\uB09C\uC870";
      else if (role === "RP" && s.outs === 0 && s.balls === 0 && s.strikes === 0 && s.entered[cur].inning < s.inning && pc > 12) reason = "\uC774\uB2DD \uAD50\uCCB4";
      else if (s.inning >= 9 && role !== "CP" && lead > 0 && lead <= 3 && ft.bullpen.some((id) => ft.roles[id] === "CP") && s.outs === 0 && !s.bases.some(Boolean)) reason = "\uB9C8\uBB34\uB9AC \uB4F1\uD310";
      else if (s.inning === 8 && role === "SP" && lead > 0 && lead <= 3 && pc > limit * 0.82 && s.outs === 0) reason = "\uBD88\uD39C \uAC00\uB3D9";
      if (reason) pick = bullpenPick(s, ft, closeLate || Math.abs(lead) <= 2 || s.inning <= 6, s.inning >= 9 && lead > 0 && lead <= 3 && !s.bases.some(Boolean));
    }
    if (reason && pick) {
      if (curPl.isUser && reason === "\uC774\uB2DD \uAD50\uCCB4") {
      } else bringPitcher(s, ft, pick, reason);
    }
    const slot = bt.lineup[bt.idx];
    const bid = slot.pid;
    const bp = pl(s, bid);
    const bi = s.half;
    const battingLead = s.score[bi] - s.score[1 - bi];
    const lateClose = s.inning >= 7 && battingLead <= 1 && battingLead >= -3;
    const benchHit = bt.bench.filter((id) => !isPitcherPos(pl(s, id).pos) && id !== s.userId || id === s.userId && !isPitcherPos(pl(s, id).pos));
    if (benchHit.length && !s.autoPA) {
      const best = [...benchHit].sort((a, b) => batValue(pl(s, b).r) - batValue(pl(s, a).r))[0];
      const isP = slot.pos === "P";
      const curBV = batValue(bp.r);
      const bestBV = batValue(pl(s, best).r);
      const should = isP && (s.inning >= 6 && battingLead <= 1 || s.inning >= 5 && (s.bases[1] || s.bases[2]) && s.outs < 2 && battingLead >= -2 && ft.pitcher !== bid) && !bp.isUser || !isP && lateClose && bestBV - curBV > 14 && (s.bases[1] || s.bases[2] || s.inning >= 8) && !bp.isUser && rg.r.chance(0.55);
      if (should) {
        bt.bench = bt.bench.filter((x) => x !== best);
        slot.pid = best;
        touch(s, best);
        say(s, "sub", `\u{1F3CF} [\uB300\uD0C0] ${bt.short} \u2014 ${bp.name} \uB300\uC2E0 ${pl(s, best).name}`);
        bt.removed.push(bid);
      }
    }
    if (s.inning >= 8 && Math.abs(battingLead) <= 1 && s.outs < 2) {
      const runnerBase = s.bases[1] ? 1 : s.bases[0] ? 0 : -1;
      if (runnerBase >= 0) {
        const rid = s.bases[runnerBase];
        const rp = pl(s, rid);
        const cand = bt.bench.filter((id) => !isPitcherPos(pl(s, id).pos) && pl(s, id).pos !== "C").sort((a, b) => pl(s, b).r.speed - pl(s, a).r.speed)[0];
        if (cand && rp.r.speed < 48 && pl(s, cand).r.speed >= 62 && !rp.isUser && rg.r.chance(0.6)) {
          bt.bench = bt.bench.filter((x) => x !== cand);
          const sl = bt.lineup.find((l) => l.pid === rid);
          if (sl) sl.pid = cand;
          s.bases[runnerBase] = cand;
          touch(s, cand);
          bt.removed.push(rid);
          say(s, "sub", `\u{1F3C3} [\uB300\uC8FC\uC790] ${bt.short} \u2014 ${rp.name} \uB300\uC2E0 ${pl(s, cand).name}`);
        }
      }
    }
    rg.save();
  }
  function tryStolenBase(s) {
    var _a, _b;
    const { r, save } = rng(s);
    const diff = s.score[s.half] - s.score[1 - s.half];
    if (s.inning >= 8 && Math.abs(diff) > 3) {
      save();
      return;
    }
    let from = -1;
    if (s.bases[0] && !s.bases[1]) from = 0;
    if (from < 0) {
      save();
      return;
    }
    const rid = s.bases[from];
    const runner = pl(s, rid);
    const attempt = clamp((runner.r.speed - 50) * 75e-4, 0, 0.26) * (s.outs === 2 ? 0.8 : 1);
    if (!r.chance(attempt)) {
      save();
      return;
    }
    const catcher = fielderAt(s, "C");
    const pit = pl(s, currentPitcherId(s));
    const success = clamp(0.72 + (runner.r.speed - 50) * 45e-4 - (catcher.r.arm - 50) * 42e-4 - (pit.r.command - 50) * 6e-4, 0.35, 0.93);
    const stat = s.bat[rid];
    if (r.chance(success)) {
      s.bases[from + 1] = rid;
      s.charged[from + 1] = s.charged[from];
      s.unearned[from + 1] = s.unearned[from];
      s.bases[from] = null;
      s.charged[from] = null;
      s.unearned[from] = false;
      stat.sb++;
      say(s, "res", `\u{1F4A8} ${runner.name}, ${from + 2}\uB8E8 \uB3C4\uB8E8 \uC131\uACF5!`);
    } else {
      s.bases[from] = null;
      s.charged[from] = null;
      s.unearned[from] = false;
      stat.cs++;
      s.outs++;
      (_a = s.pit)[_b = currentPitcherId(s)] ?? (_a[_b] = emptyPit());
      s.pit[currentPitcherId(s)].outs++;
      say(s, "res", `\u{1F9E4} ${runner.name}, ${from + 2}\uB8E8 \uB3C4\uB8E8 \uC2E4\uD328 \u2014 \uD3EC\uC218 ${catcher.name}\uC758 \uC815\uD655\uD55C \uC1A1\uAD6C\uB85C \uC544\uC6C3!`);
      if (s.outs >= 3) endHalf(s, true);
    }
    save();
  }
  var PITCH_NAMES = ["\uC9C1\uAD6C", "\uC2AC\uB77C\uC774\uB354", "\uCEE4\uBE0C", "\uCCB4\uC778\uC9C0\uC5C5"];
  function choosePitch(r, p) {
    const fb = clamp(0.58 - (p.breaking - 50) * 2e-3, 0.4, 0.7);
    const t = r.next();
    const base = velocityKmh(p.velocity);
    if (t < fb) return { name: PITCH_NAMES[0], kmh: Math.round(base + r.normal(0, 1.4)) };
    const o = r.weighted([1, 2, 3], [0.42, 0.28, 0.3]);
    const off = o === 1 ? 8 : o === 2 ? 17 : 12;
    return { name: PITCH_NAMES[o], kmh: Math.round(base - off + r.normal(0, 1.6)) };
  }
  function playPitch(s, dec) {
    var _a;
    const { r, save } = rng(s);
    const batter = pl(s, currentBatterId(s));
    const pid = currentPitcherId(s);
    const pitcher = pl(s, pid);
    const P = fadedPitcher(s, pid);
    const B = { ...batter.r };
    const lev = leverage(s);
    const cl = (B.clutch - 50) * 0.1 * lev;
    B.contact += cl;
    B.power += cl;
    const pr = (P.pressure - 50) * 0.1 * lev;
    P.stuff += pr;
    P.command += pr * 0.5;
    const bh = batter.bats === "S" ? pitcher.throws === "L" ? "R" : "L" : batter.bats;
    const platoon = bh !== pitcher.throws ? 2.5 : -2;
    B.contact += platoon;
    B.eye += platoon * 0.6;
    let ba = "normal";
    let pa = "normal";
    const userBat = batter.isUser && !s.autoAll && !s.autoPA ? dec?.bat : void 0;
    const userPit = pitcher.isUser && !s.autoAll && !s.autoPA ? dec?.pitch : void 0;
    if (userBat) ba = userBat;
    else ba = aiBatApproach(s, batter, r);
    if (userPit) pa = userPit;
    const power = pa === "power";
    if (power) {
      P.velocity += 6;
      P.stuff += 4;
      P.command -= 6;
    }
    s.pcount[pid] = (s.pcount[pid] ?? 0) + (power ? 1 : 1);
    (_a = s.pit)[pid] ?? (_a[pid] = emptyPit());
    s.pit[pid].np++;
    if (power) s.pcount[pid] += 0.4;
    s.pitchNo++;
    s.paPitches++;
    if (ba === "bunt") {
      resolveBunt(s, r, batter, pitcher, P);
      save();
      return;
    }
    const pt = choosePitch(r, P);
    let pz = 0.465 + (P.command - 50) * 17e-4;
    if (s.balls === 3) pz += 0.2;
    else if (s.balls === 2 && s.strikes < 2) pz += 0.06;
    if (s.strikes === 2 && s.balls <= 1) pz -= 0.13;
    if (s.balls === 0 && s.strikes === 0) pz += 0.04;
    if (pa === "attack") pz += 0.1;
    else if (pa === "waste") pz -= 0.17;
    else if (pa === "corner") pz -= 0.04;
    pz = clamp(pz, 0.2, 0.85);
    const inZone = r.chance(pz);
    const two = s.strikes === 2;
    let swing;
    if (inZone) {
      swing = 0.655 + (B.contact - 50) * 6e-4 + (two ? 0.2 : 0) + (s.balls === 3 && s.strikes < 2 ? -0.42 : 0) + (s.balls === 0 && s.strikes === 0 ? -0.06 : 0);
      if (ba === "patient" && !two) swing -= 0.2;
      else if (ba === "contact") swing += 0.04;
      else if (ba === "power") swing += 0.02;
    } else {
      swing = 0.265 - (B.eye - 50) * 44e-4 + (P.stuff + P.breaking - 100) * 6e-4 + (two ? 0.11 : 0) + (s.balls === 3 ? -0.2 : 0);
      if (pa === "waste") swing += 0.06;
      else if (pa === "corner") swing += 0.02;
      if (ba === "patient") swing -= 0.12;
      else if (ba === "power") swing += 0.03;
    }
    swing = clamp(swing, 0.02, 0.97);
    const num = s.paPitches;
    const desc = `${pt.name} ${pt.kmh}km/h`;
    const pitchLabel = (txt) => say(s, "pitch", `${num}\uAD6C: ${desc} \u2014 ${txt}`);
    if (s.bases.some(Boolean) && r.chance(36e-4 * (1.4 - P.command / 100))) {
      pitchLabel("\uD3ED\uD22C! \uACF5\uC774 \uB4A4\uB85C \uBE60\uC84C\uB2E4");
      advanceAllOne(s, true);
      ballCount(s, "ball", true);
      save();
      return;
    }
    if (!r.chance(swing)) {
      if (!inZone && r.chance(35e-4 * (1.3 - P.command / 100) + 15e-4)) {
        pitchLabel("\uBAB8\uC5D0 \uB9DE\uB294 \uACF5!");
        finishPA(s, { t: "HBP" });
        save();
        return;
      }
      const calledStrike = inZone ? r.chance(0.955 - (B.eye - 50) * 6e-4) : r.chance(0.045 + (P.command - 50) * 6e-4);
      if (calledStrike) {
        pitchLabel("\uC2A4\uD2B8\uB77C\uC774\uD06C (\uB8E8\uD0B9)");
        strikeCount(s, true);
      } else {
        pitchLabel("\uBCFC");
        ballCount(s, "ball");
      }
      save();
      return;
    }
    let cp = inZone ? 0.845 + (B.contact - 50) * 24e-4 - (P.stuff - 50) * 19e-4 - (P.velocity - 50) * 13e-4 - (P.breaking - 50) * 1e-3 : 0.605 + (B.contact - 50) * 36e-4 - (P.stuff - 50) * 21e-4 - (P.breaking - 50) * 16e-4;
    if (ba === "contact") cp += 0.05;
    else if (ba === "power") cp -= 0.045;
    if (pa === "corner") cp -= 0.02;
    else if (pa === "power") cp -= 0.025;
    if (two) cp += 0.02;
    cp = clamp(cp, inZone ? 0.55 : 0.22, inZone ? 0.975 : 0.88);
    if (!r.chance(cp)) {
      pitchLabel("\uD5DB\uC2A4\uC719");
      strikeCount(s, false);
      save();
      return;
    }
    const foul = 0.43 + (two ? 0.05 : 0) + (inZone ? 0 : 0.12) - (B.contact - 50) * 12e-4;
    if (r.chance(foul)) {
      pitchLabel("\uD30C\uC6B8");
      foulBall(s);
      save();
      return;
    }
    pitchLabel("\uD0C0\uACA9!");
    resolveInPlay(s, r, batter, pitcher, P, B, inZone, ba);
    save();
  }
  function aiBatApproach(s, b, r) {
    const bt = battingTeam(s);
    const lead = s.score[s.half] - s.score[1 - s.half];
    const isP = bt.lineup[bt.idx].pos === "P";
    if (s.outs < 2 && s.bases[0] && !s.bases[1] && s.balls + s.strikes === 0) {
      if (isP && r.chance(0.55)) return "bunt";
      if (!isP && s.inning >= 7 && lead <= 0 && lead >= -1 && b.r.contact < 48 && b.r.power < 45 && r.chance(0.45)) return "bunt";
    }
    if (s.outs < 2 && s.bases[1] && !s.bases[2] && isP && r.chance(0.45) && s.balls + s.strikes === 0) return "bunt";
    return "normal";
  }
  function strikeCount(s, looking) {
    s.strikes++;
    if (s.strikes >= 3) {
      const b = currentBatterId(s);
      finishPA(s, { t: "SO", looking, id: b });
    }
  }
  function ballCount(s, _k, wild = false) {
    void wild;
    s.balls++;
    if (s.balls >= 4) finishPA(s, { t: "BB" });
  }
  function foulBall(s) {
    if (s.strikes < 2) s.strikes++;
  }
  function advanceAllOne(s, safe) {
    void safe;
    if (s.bases[2]) {
      scoreRunner(s, 2, null);
    }
    if (s.bases[1]) {
      moveRunner(s, 1, 2);
    }
    if (s.bases[0]) {
      moveRunner(s, 0, 1);
    }
  }
  function moveRunner(s, from, to) {
    s.bases[to] = s.bases[from];
    s.charged[to] = s.charged[from];
    s.unearned[to] = s.unearned[from];
    s.bases[from] = null;
    s.charged[from] = null;
    s.unearned[from] = false;
  }
  function scoreRunner(s, base, rbiBy) {
    var _a;
    const rid = s.bases[base];
    const ch = s.charged[base];
    const un = s.unearned[base];
    s.bases[base] = null;
    s.charged[base] = null;
    s.unearned[base] = false;
    const ti = s.half;
    const before = [s.score[0], s.score[1]];
    s.score[ti]++;
    s.line[ti][s.line[ti].length - 1]++;
    s.inningRuns++;
    s.bat[rid].r++;
    if (rbiBy) s.bat[rbiBy].rbi++;
    if (ch) {
      (_a = s.pit)[ch] ?? (_a[ch] = emptyPit());
      s.pit[ch].r++;
      if (!un) s.pit[ch].er++;
    }
    const wasAhead = before[ti] > before[1 - ti];
    const nowAhead = s.score[ti] > s.score[1 - ti];
    if (nowAhead && !wasAhead) {
      s.candW[ti] = s.teams[ti].pitcher;
      s.candL[1 - ti] = ch ?? s.teams[1 - ti].pitcher;
      s.candW[1 - ti] = null;
      s.candL[ti] = null;
    } else if (s.score[0] === s.score[1]) {
      s.candW = [null, null];
      s.candL = [null, null];
    }
  }
  function addOut(s, n = 1) {
    var _a;
    const pid = currentPitcherId(s);
    (_a = s.pit)[pid] ?? (_a[pid] = emptyPit());
    s.pit[pid].outs += n;
    s.outs += n;
  }
  function finishPA(s, e) {
    var _a;
    const bt = battingTeam(s);
    const bid = currentBatterId(s);
    const b = pl(s, bid);
    const pid = currentPitcherId(s);
    const bl = s.bat[bid];
    const pl_ = (_a = s.pit)[pid] ?? (_a[pid] = emptyPit());
    bl.pa++;
    pl_.bf++;
    let forced = [false, false, false];
    void forced;
    const rbiOnScore = (base, rbi = true) => scoreRunner(s, base, rbi ? bid : null);
    switch (e.t) {
      case "SO":
        bl.ab++;
        bl.so++;
        pl_.so++;
        say(s, "res", `\uACB0\uACFC: ${e.looking ? "\uB8E8\uD0B9 \uC0BC\uC9C4 \uC544\uC6C3!" : "\uD5DB\uC2A4\uC719 \uC0BC\uC9C4 \uC544\uC6C3!"} ${b.name} \uC0BC\uC9C4`);
        addOut(s);
        break;
      case "BB":
      case "HBP": {
        if (e.t === "BB") {
          bl.bb++;
          pl_.bb++;
        } else {
          bl.hbp++;
          pl_.hbp++;
        }
        if (s.bases[0]) {
          if (s.bases[1]) {
            if (s.bases[2]) rbiOnScore(2);
            moveRunner(s, 1, 2);
          }
          moveRunner(s, 0, 1);
        }
        s.bases[0] = bid;
        s.charged[0] = pid;
        s.unearned[0] = false;
        say(s, "res", e.t === "BB" ? `\uACB0\uACFC: \uBCFC\uB137! ${b.name} \uCD9C\uB8E8` : `\uACB0\uACFC: \uBAB8\uC5D0 \uB9DE\uB294 \uACF5 \u2014 ${b.name} 1\uB8E8 \uCD9C\uB8E8`);
        break;
      }
      case "OUT":
        bl.ab++;
        addOut(s);
        say(s, "res", `\uACB0\uACFC: ${e.text}`);
        break;
      case "SF":
        bl.sf++;
        bl.rbi += 0;
        addOut(s);
        say(s, "res", `\uACB0\uACFC: ${e.text}`);
        break;
      case "SH":
        bl.sh++;
        addOut(s);
        say(s, "res", `\uACB0\uACFC: ${e.text}`);
        break;
      case "DP":
        bl.ab++;
        bl.gidp++;
        say(s, "res", `\uACB0\uACFC: ${e.text}`);
        break;
      case "E": {
        bl.ab++;
        say(s, "res", `\uACB0\uACFC: ${e.text}`);
        break;
      }
      case "H": {
        bl.ab++;
        bl.h++;
        pl_.h++;
        if (e.bases === 2) bl.d2++;
        if (e.bases === 3) bl.d3++;
        if (e.bases === 4) {
          bl.hr++;
          pl_.hr++;
        }
        say(s, "res", `\uACB0\uACFC: ${e.text}`);
        break;
      }
    }
    endPA(s);
  }
  function endPA(s) {
    const bt = battingTeam(s);
    bt.idx = (bt.idx + 1) % 9;
    s.balls = 0;
    s.strikes = 0;
    s.paPitches = 0;
    s.paStarted = false;
    s.autoPA = false;
    if (s.outs >= 3) {
      endHalf(s, false);
      return;
    }
    checkWalkOff(s);
  }
  function checkWalkOff(s) {
    if (s.half === 1 && s.inning >= 9 && s.score[1] > s.score[0]) {
      s.finished = true;
      finalize(s);
    }
  }
  function endHalf(s, midPA) {
    void midPA;
    const t = s.half;
    const pitcher = s.teams[1 - t].pitcher;
    say(s, "inn", `\u2500\u2500 ${s.inning}\uD68C ${t === 0 ? "\uCD08" : "\uB9D0"} \uC885\uB8CC \xB7 ${s.teams[0].short} ${s.score[0]} : ${s.score[1]} ${s.teams[1].short} \u2500\u2500`);
    s.outs = 0;
    s.balls = 0;
    s.strikes = 0;
    s.paPitches = 0;
    s.bases = [null, null, null];
    s.charged = [null, null, null];
    s.unearned = [false, false, false];
    s.paStarted = false;
    s.autoPA = false;
    s.inningRuns = 0;
    void pitcher;
    if (t === 0) {
      if (s.inning >= 9 && s.score[1] > s.score[0]) {
        s.finished = true;
        finalize(s);
        return;
      }
      s.half = 1;
      s.line[1].push(0);
    } else {
      if (s.inning >= 9 && s.score[0] !== s.score[1]) {
        s.finished = true;
        finalize(s);
        return;
      }
      if (s.inning >= s.maxInnings) {
        if (s.score[0] === s.score[1] && !s.allowTie) {
          if (s.inning >= s.maxInnings + 6) {
            s.finished = true;
            finalize(s);
            return;
          }
        } else {
          s.finished = true;
          finalize(s);
          return;
        }
      }
      s.inning++;
      s.half = 0;
      s.line[0].push(0);
    }
    s.teams[s.half].idx = s.teams[s.half].idx;
  }
  function resolveBunt(s, r, b, p, P) {
    var _a, _b;
    const num = s.paPitches;
    void P;
    say(s, "pitch", `${num}\uAD6C: \uBC88\uD2B8 \uC790\uC138!`);
    const skill = clamp(0.68 + (b.r.contact - 40) * 35e-4, 0.45, 0.88);
    const t = r.next();
    if (t < 0.17) {
      if (s.strikes === 2) {
        say(s, "pitch", "   \uBC88\uD2B8 \uD30C\uC6B8 \u2014 \uC2A4\uB9AC\uBC88\uD2B8 \uC544\uC6C3");
        strikeCount(s, false);
        return;
      }
      say(s, "pitch", "   \uBC88\uD2B8 \uD30C\uC6B8");
      s.strikes++;
      return;
    }
    if (t < 0.17 + 0.07 + (b.r.speed - 50) * 2e-3 && b.r.speed > 55) {
      const bid = b.id;
      sacAdvance(s, bid);
      s.bases[0] = bid;
      s.charged[0] = p.id;
      s.unearned[0] = false;
      s.bat[bid].ab++;
      s.bat[bid].h++;
      s.bat[bid].pa++;
      (_a = s.pit)[_b = p.id] ?? (_a[_b] = emptyPit());
      s.pit[p.id].bf++;
      s.pit[p.id].h++;
      say(s, "res", `\uACB0\uACFC: \uBC88\uD2B8 \uC548\uD0C0! ${b.name}\uC758 \uBE60\uB978 \uBC1C`);
      endPA(s);
      return;
    }
    if (r.chance(skill)) {
      const bid = b.id;
      sacAdvance(s, bid);
      finishPA(s, { t: "SH", text: `\uD76C\uC0DD\uBC88\uD2B8 \uC131\uACF5 \u2014 ${b.name} \uC544\uC6C3, \uC8FC\uC790 \uC9C4\uB8E8` });
      return;
    }
    if (s.bases[0] && r.chance(0.35) && s.outs < 2) {
      say(s, "res", "\uACB0\uACFC: \uBC88\uD2B8 \uBCD1\uC0B4\uD0C0\uC131 \uD0C0\uAD6C!");
      const rid = s.bases[0];
      void rid;
      s.bases[0] = null;
      s.charged[0] = null;
      s.unearned[0] = false;
      addOut(s, 2);
      s.bat[b.id].gidp++;
      finishPA(s, { t: "DP", text: "\uBC88\uD2B8 \uC2E4\uD328 \u2014 \uBCD1\uC0B4!" });
      return;
    }
    finishPA(s, { t: "OUT", text: `\uBC88\uD2B8 \uB72C\uACF5 \u2014 ${b.name} \uC544\uC6C3` });
  }
  function sacAdvance(s, bid) {
    void bid;
    if (s.bases[2]) {
    }
    if (s.bases[1] && !s.bases[2]) moveRunner(s, 1, 2);
    if (s.bases[0]) {
      if (!s.bases[1]) moveRunner(s, 0, 1);
    }
  }
  var DIR_LF = ["\uC88C\uC775\uC218", "\uC88C\uCE21"];
  function resolveInPlay(s, r, b, p, P, B, inZone, ba) {
    var _a, _b;
    const mod = ba === "power" ? 1 : 0;
    let hr = 0.0235 + (B.power - 50) * 17e-4 + mod * 0.013 - (P.stuff - 50) * 6e-4 - (P.velocity - 50) * 3e-4 - (ba === "contact" ? 0.01 : 0);
    if (!inZone) hr *= 0.55;
    hr = clamp(hr, 2e-3, 0.22);
    if (r.chance(hr)) {
      const dir = r.pick(["\uC88C\uCE21", "\uC88C\uC911\uAC04", "\uC911\uC559", "\uC6B0\uC911\uAC04", "\uC6B0\uCE21"]);
      const n = 1 + s.bases.filter(Boolean).length;
      for (let i = 2; i >= 0; i--) if (s.bases[i]) scoreRunner(s, i, b.id);
      s.bat[b.id].r++;
      s.score[s.half]++;
      s.line[s.half][s.line[s.half].length - 1]++;
      s.inningRuns++;
      s.bat[b.id].rbi++;
      const ch = p.id;
      s.pit[ch].r++;
      s.pit[ch].er++;
      const ti = s.half;
      const prevScore = s.score[ti] - 1;
      const wasAhead = prevScore > s.score[1 - ti];
      if (s.score[ti] > s.score[1 - ti] && !wasAhead) {
        s.candW[ti] = s.teams[ti].pitcher;
        s.candL[1 - ti] = ch;
        s.candW[1 - ti] = null;
        s.candL[ti] = null;
      } else if (s.score[0] === s.score[1]) {
        s.candW = [null, null];
        s.candL = [null, null];
      }
      finishPA(s, { t: "H", bases: 4, text: `${dir} \uB2F4\uC7A5\uC744 \uB118\uC5B4\uAC00\uB294 ${n === 1 ? "\uC194\uB85C" : n === 2 ? "2\uC810" : n === 3 ? "3\uC810" : "\uB9CC\uB8E8"} \uD648\uB7F0!! ${b.name}` });
      return;
    }
    const gw = 0.44 - (B.power - 50) * 5e-4 - (ba === "power" ? 0.04 : 0) + (ba === "contact" ? 0.03 : 0);
    const lw = 0.21 + (B.contact - 50) * 6e-4;
    const fw = 0.31 + (B.power - 50) * 6e-4 + (ba === "power" ? 0.05 : 0);
    const type = r.weighted(["G", "L", "F", "P"], [gw, lw, fw, 0.04]);
    const spdMul = B.speed - 50;
    const fieldPos = type === "G" ? r.weighted(["SS", "2B", "3B", "1B", "C"], [0.29, 0.26, 0.22, 0.2, 0.03]) : type === "P" ? r.pick(["SS", "2B", "3B", "1B", "C"]) : r.weighted(["LF", "CF", "RF"], [0.31, 0.38, 0.31]);
    const fielder = fielderAt(s, fieldPos);
    const D = fielder.r.defense;
    const chaseMul = inZone ? 0 : 0.03;
    let hitP;
    if (type === "G") hitP = 0.232 + (B.contact - 50) * 16e-4 + spdMul * 13e-4 - (D - 50) * 16e-4 - (P.stuff - 50) * 8e-4;
    else if (type === "L") hitP = 0.676 + (B.contact - 50) * 16e-4 - (D - 50) * 6e-4 - (P.stuff - 50) * 6e-4;
    else if (type === "F") hitP = 0.2 + (B.power - 50) * 16e-4 + (B.contact - 50) * 6e-4 - (D - 50) * 16e-4;
    else hitP = 0.015;
    hitP = clamp(hitP - chaseMul, 0.02, 0.93);
    const place = (() => {
      if (type === "G") return fieldPos === "1B" ? "1\uB8E8\uC120\uC0C1" : fieldPos === "3B" ? "3\uB8E8\uC120\uC0C1" : fieldPos === "SS" ? "\uC720\uACA9\uC218 \uCABD" : fieldPos === "2B" ? "2\uB8E8\uC218 \uCABD" : "\uD22C\uC218 \uC55E";
      return DIR_LF.includes(fieldPos === "LF" ? "\uC88C\uC775\uC218" : "") ? "\uC88C\uC775\uC218 \uCABD" : fieldPos === "CF" ? "\uC911\uACAC\uC218 \uCABD" : "\uC6B0\uC775\uC218 \uCABD";
    })();
    void place;
    const posKo = { C: "\uD3EC\uC218", "1B": "1\uB8E8\uC218", "2B": "2\uB8E8\uC218", "3B": "3\uB8E8\uC218", SS: "\uC720\uACA9\uC218", LF: "\uC88C\uC775\uC218", CF: "\uC911\uACAC\uC218", RF: "\uC6B0\uC775\uC218" };
    if (r.chance(hitP)) {
      const gap = type === "F" || type === "L";
      const speedF = clamp(0.55 + spdMul / 55, 0.15, 1.6);
      let w1, w2, w3;
      if (type === "G") {
        w1 = 0.955;
        w2 = 0.04;
        w3 = 5e-3 * speedF;
      } else if (type === "L") {
        w1 = 0.7;
        w2 = 0.28;
        w3 = 0.02 * speedF;
      } else {
        w1 = 0.42;
        w2 = 0.49;
        w3 = 0.09 * speedF;
      }
      const kind = r.weighted([1, 2, 3], [w1, w2, w3]);
      const infield = type === "G" && kind === 1 && fieldPos !== "C" && r.chance(0.16 + spdMul * 4e-3);
      const text = hitText(r, kind, type, fieldPos, infield, gap, posKo);
      hitAdvance(s, r, b, kind, type === "G" || infield, fieldPos, text, infield);
      return;
    }
    const errP = clamp((type === "G" ? 0.034 : type === "L" ? 4e-3 : type === "F" ? 9e-3 : 0.01) - (D - 50) * 4e-4, 2e-3, 0.07);
    if (r.chance(errP)) {
      (_a = s.bat)[_b = fielder.id] ?? (_a[_b] = emptyBat());
      s.bat[fielder.id].e++;
      const runners = s.bases.map((x, i) => x ? i : -1).filter((x) => x >= 0).sort((a, c) => c - a);
      for (const base of runners) {
        if (base === 2) {
          s.unearned[2] = true;
          scoreRunnerNoRbi(s, 2);
        } else {
          moveRunner(s, base, base + 1);
          s.unearned[base + 1] = true;
        }
      }
      s.bases[0] = b.id;
      s.charged[0] = p.id;
      s.unearned[0] = true;
      finishPA(s, { t: "E", text: `${posKo[fieldPos]} ${fielder.name}\uC758 \uC2E4\uCC45! ${b.name} \uCD9C\uB8E8` });
      return;
    }
    outPlay(s, r, b, type, fieldPos, fielder, posKo[fieldPos]);
  }
  function hitText(r, kind, type, fieldPos, infield, gap, posKo) {
    const outfield = fieldPos === "LF" || fieldPos === "CF" || fieldPos === "RF";
    const side = fieldPos === "LF" ? "\uC88C" : fieldPos === "RF" ? "\uC6B0" : "\uC911";
    if (kind === 1) {
      if (infield) return `${posKo[fieldPos]} \uC55E \uB0B4\uC57C\uC548\uD0C0!`;
      if (!outfield) return fieldPos === "SS" || fieldPos === "3B" ? "\uC88C\uC804 \uC548\uD0C0!" : "\uC6B0\uC804 \uC548\uD0C0!";
      return `${side}\uC804 \uC548\uD0C0!`;
    }
    if (kind === 2) {
      if (!outfield) return fieldPos === "3B" ? "3\uB8E8\uC120\uC0C1\uC744 \uD0C0\uACE0 \uBE60\uC9C0\uB294 2\uB8E8\uD0C0!" : "1\uB8E8\uC120\uC0C1\uC744 \uD0C0\uACE0 \uBE60\uC9C0\uB294 2\uB8E8\uD0C0!";
      if (gap && r.chance(0.5)) return `${side === "\uC88C" ? "\uC88C\uC911\uAC04" : side === "\uC6B0" ? "\uC6B0\uC911\uAC04" : r.pick(["\uC88C\uC911\uAC04", "\uC6B0\uC911\uAC04"])} \uAC00\uB974\uB294 2\uB8E8\uD0C0!`;
      return side === "\uC911" ? "\uC911\uACAC\uC218 \uD0A4\uB97C \uB118\uAE30\uB294 2\uB8E8\uD0C0!" : `${side}\uC775\uC120\uC0C1 2\uB8E8\uD0C0!`;
    }
    return `${side === "\uC88C" ? "\uC88C\uC911\uAC04" : side === "\uC6B0" ? "\uC6B0\uC911\uAC04" : "\uC911\uC559"} \uAC00\uB974\uB294 3\uB8E8\uD0C0!! \uBE60\uB978 \uBC1C\uB85C 3\uB8E8\uAE4C\uC9C0!`;
  }
  function scoreRunnerNoRbi(s, base) {
    scoreRunner(s, base, null);
  }
  function hitAdvance(s, r, b, kind, ground, fieldPos, text, infield) {
    const arm = fielderAt(s, ground ? "SS" : fieldPos === "C" ? "CF" : fieldPos).r.arm;
    const bid = b.id;
    if (s.bases[2]) scoreRunner(s, 2, bid);
    if (s.bases[1]) {
      const sp = pl(s, s.bases[1]).r.speed;
      let goHome = kind >= 2 ? true : r.chance(clamp(0.6 + (sp - 50) * 4e-3 - (arm - 50) * 3e-3, 0.2, 0.92)) && !infield && !ground;
      if (ground && kind === 1) goHome = r.chance(0.35 + (sp - 50) * 3e-3);
      if (goHome) {
        if (kind === 1 && !ground && r.chance(0.06 + (arm - 50) * 8e-4)) {
          const rid = s.bases[1];
          s.bases[1] = null;
          s.charged[1] = null;
          s.unearned[1] = false;
          addOut(s);
          say(s, "res", `\u{1F9E4} ${pl(s, rid).name}, \uD648\uC5D0\uC11C \uD130\uCE58\uC544\uC6C3!`);
        } else scoreRunner(s, 1, bid);
      } else moveRunner(s, 1, 2);
    }
    if (s.bases[0]) {
      const sp = pl(s, s.bases[0]).r.speed;
      if (kind === 3) scoreRunner(s, 0, bid);
      else if (kind === 2) {
        if (r.chance(clamp(0.42 + (sp - 50) * 5e-3 - (arm - 50) * 3e-3, 0.1, 0.9))) scoreRunner(s, 0, bid);
        else moveRunner(s, 0, 2);
      } else {
        const to3 = !s.bases[2] && !ground && r.chance(clamp(0.27 + (sp - 50) * 4e-3 - (arm - 50) * 3e-3, 0.05, 0.6));
        if (to3 && !s.bases[2]) moveRunner(s, 0, 2);
        else if (!s.bases[1]) moveRunner(s, 0, 1);
      }
    }
    const pid = currentPitcherId(s);
    s.bases[kind - 1] = bid;
    s.charged[kind - 1] = pid;
    s.unearned[kind - 1] = false;
    finishPA(s, { t: "H", bases: kind, text, infield });
  }
  function outPlay(s, r, b, type, fieldPos, fielder, posKo) {
    const bid = b.id;
    if (type === "G") {
      if (s.bases[0] && s.outs < 2) {
        const dp = clamp(0.48 + (fielder.r.defense - 50) * 3e-3 - (b.r.speed - 50) * 45e-4 + (fielderAt(s, "2B").r.arm - 50) * 1e-3, 0.12, 0.82);
        if (r.chance(dp)) {
          const rid = s.bases[0];
          void rid;
          s.bases[0] = null;
          s.charged[0] = null;
          s.unearned[0] = false;
          addOut(s, 2);
          if (s.outs < 3) {
            if (s.bases[2]) scoreRunner(s, 2, null);
            if (s.bases[1]) moveRunner(s, 1, 2);
          }
          finishPA(s, { t: "DP", text: `${posKo} \uB545\uBCFC \u2014 \uBCD1\uC0B4\uD0C0! ${b.name}` });
          return;
        }
      }
      const name = fieldPos === "C" ? "\uD22C\uC218 \uC55E \uB545\uBCFC" : `${posKo} \uB545\uBCFC`;
      let scored = false;
      if (s.outs < 2) {
        if (s.bases[2] && r.chance(0.62 + (pl(s, s.bases[2]).r.speed - 50) * 3e-3)) {
          scoreRunner(s, 2, bid);
          scored = true;
        }
        if (s.bases[1] && !s.bases[2]) moveRunner(s, 1, 2);
        if (s.bases[0] && !s.bases[1]) moveRunner(s, 0, 1);
      }
      void scored;
      finishPA(s, { t: "OUT", text: `${name} \uC544\uC6C3${scored ? " (\uD0C0\uC810)" : ""}` });
      return;
    }
    if (type === "F") {
      const deep = r.chance(0.4 + (b.r.power - 50) * 3e-3);
      if (deep && s.outs < 2 && s.bases[2]) {
        const sfRun = r.chance(clamp(0.88 + (pl(s, s.bases[2]).r.speed - 50) * 2e-3 - (fielder.r.arm - 50) * 2e-3, 0.5, 0.97));
        if (sfRun) {
          scoreRunner(s, 2, bid);
          if (s.bases[1] && r.chance(0.3)) moveRunner(s, 1, 2);
          finishPA(s, { t: "SF", text: `${posKo} \uD76C\uC0DD\uD50C\uB77C\uC774! 3\uB8E8 \uC8FC\uC790 \uD648\uC778` });
          return;
        }
        finishPA(s, { t: "OUT", text: `${posKo} \uD50C\uB77C\uC774 \uC544\uC6C3 \u2014 3\uB8E8 \uC8FC\uC790\uB294 \uBB36\uC600\uB2E4` });
        return;
      }
      if (deep && s.outs < 2 && s.bases[1] && !s.bases[2] && r.chance(0.35 + (pl(s, s.bases[1]).r.speed - 50) * 4e-3)) moveRunner(s, 1, 2);
      finishPA(s, { t: "OUT", text: `${posKo} ${deep ? "\uD07C\uC9C1\uD55C " : ""}\uD50C\uB77C\uC774 \uC544\uC6C3` });
      return;
    }
    if (type === "L") {
      finishPA(s, { t: "OUT", text: `${posKo} \uC815\uBA74 \uB77C\uC778\uB4DC\uB77C\uC774\uBE0C \uC544\uC6C3` });
      return;
    }
    finishPA(s, { t: "OUT", text: `${posKo} \uCABD \uB192\uC774 \uB72C \uD0C0\uAD6C \u2014 \uB72C\uACF5 \uC544\uC6C3` });
  }
  function finalize(s) {
    const [a, h] = s.score;
    const d = { w: null, l: null, sv: null, hd: [] };
    say(s, "inn", `\u2550\u2550 \uACBD\uAE30 \uC885\uB8CC ${s.teams[0].name} ${a} : ${h} ${s.teams[1].name} \u2550\u2550`);
    if (a !== h) {
      const wi = a > h ? 0 : 1;
      let w = s.candW[wi];
      const starter = s.starter[wi];
      if (w === starter) {
        const sp = s.pit[starter];
        if (sp && sp.outs < 15) {
          const order = Object.keys(s.pit).filter((id) => s.teams[wi].removed.includes(id) || s.teams[wi].pitcher === id).filter((id) => id !== starter);
          w = order[0] ?? w;
        }
      }
      d.w = w ?? s.teams[wi].pitcher;
      d.l = s.candL[1 - wi] ?? s.teams[1 - wi].pitcher;
      const last = s.teams[wi].pitcher;
      const en = s.entered[last];
      const margin = Math.abs(a - h);
      if (last !== d.w && last !== starter && en && en.lead > 0 && (en.lead <= 3 || s.pit[last].outs >= 9) && s.pit[last].outs >= 1 && margin >= 1) d.sv = last;
      for (const id of [...s.teams[wi].removed]) {
        if (id === starter || id === d.w) continue;
        const e = s.entered[id];
        if (e && e.lead > 0 && e.lead <= 3 && s.leftLead[id] && (s.pit[id]?.outs ?? 0) >= 1 && e.inning >= 6 && id !== d.sv) d.hd.push(id);
      }
      if (d.w && s.pit[d.w]) s.pit[d.w].w = 1;
      if (d.l && s.pit[d.l]) s.pit[d.l].l = 1;
      if (d.sv && s.pit[d.sv]) s.pit[d.sv].sv = 1;
      for (const id of d.hd) if (s.pit[id]) s.pit[id].hd = 1;
      const st = s.pit[starter];
      const losingSide = 1 - wi;
      void losingSide;
    }
    for (const wi of [0, 1]) {
      const st = s.starter[wi];
      const lastP = s.teams[wi].pitcher;
      if (st === lastP && s.pit[st]) s.pit[st].cg = 1;
    }
    s.decisions = d;
  }
  function boxOf(s) {
    const names = {};
    const pos = {};
    for (const id of s.used) {
      names[id] = s.players[id].name;
      pos[id] = s.players[id].pos;
    }
    for (const id of Object.keys(s.pit)) {
      names[id] = s.players[id].name;
      pos[id] = s.players[id].pos;
    }
    return {
      score: s.score,
      line: s.line,
      innings: s.inning,
      bat: s.bat,
      pit: s.pit,
      decisions: s.decisions ?? { w: null, l: null, sv: null, hd: [] },
      teams: [{ id: s.teams[0].id, name: s.teams[0].name, short: s.teams[0].short }, { id: s.teams[1].id, name: s.teams[1].name, short: s.teams[1].short }],
      names,
      pos,
      side: s.side
    };
  }
  function simulateGame(setup) {
    const s = newGame(setup);
    s.autoAll = true;
    run(s, void 0, false);
    return s;
  }

  // src/engine/progression.ts
  var ACTION_INFO = {
    BATTING: { label: "\uD0C0\uACA9 \uD6C8\uB828", desc: "\uCEE8\uD0DD\xB7\uD30C\uC6CC\xB7\uC120\uAD6C\uC548\uC744 \uD0A4\uC6C1\uB2C8\uB2E4. (\uD0C0\uC790 \uC911\uC2EC)", weights: { contact: 0.42, power: 0.3, eye: 0.22, clutch: 0.06 }, fatigue: [8, 14, 22], risk: 1 },
    PITCHING: { label: "\uD22C\uAD6C \uD6C8\uB828", desc: "\uAD6C\uC18D\xB7\uAD6C\uC704\xB7\uC81C\uAD6C\xB7\uBCC0\uD654\uAD6C\uB97C \uD0A4\uC6C1\uB2C8\uB2E4. (\uD22C\uC218 \uC911\uC2EC, \uC57C\uC218\uB294 \uD6A8\uACFC \uBBF8\uBBF8)", weights: { velocity: 0.2, stuff: 0.24, command: 0.24, breaking: 0.22, composure: 0.06, pressure: 0.04 }, fatigue: [10, 17, 27], risk: 1.35 },
    FIELDING: { label: "\uC218\uBE44 \uD6C8\uB828", desc: "\uC218\uBE44\uC640 \uC1A1\uAD6C\uB97C \uD0A4\uC6C1\uB2C8\uB2E4.", weights: { defense: 0.62, arm: 0.3, speed: 0.08 }, fatigue: [7, 12, 19], risk: 0.9 },
    WEIGHT: { label: "\uC6E8\uC774\uD2B8 \uD2B8\uB808\uC774\uB2DD", desc: "\uD30C\uC6CC\xB7\uAD6C\uC18D\xB7\uCCB4\uB825\xB7\uB0B4\uAD6C\uC131. \uD53C\uB85C\uC640 \uBD80\uC0C1 \uC704\uD5D8\uC774 \uD07D\uB2C8\uB2E4.", weights: { power: 0.3, velocity: 0.22, stamina: 0.2, durability: 0.18, speed: 0.1 }, fatigue: [10, 18, 29], risk: 1.5 },
    RUNNING: { label: "\uB7EC\uB2DD", desc: "\uC8FC\uB825\uACFC \uCCB4\uB825, \uB0B4\uAD6C\uC131\uC744 \uD0A4\uC6C1\uB2C8\uB2E4.", weights: { speed: 0.36, stamina: 0.42, durability: 0.22 }, fatigue: [8, 15, 24], risk: 1.2 },
    REST: { label: "\uD734\uC2DD", desc: "\uD53C\uB85C\uB97C \uD06C\uAC8C \uD68C\uBCF5\uD558\uACE0 \uCEE8\uB514\uC158\uC744 \uB04C\uC5B4\uC62C\uB9BD\uB2C8\uB2E4. \uB2A5\uB825\uCE58\uB294 \uC131\uC7A5\uD558\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4.", weights: {}, fatigue: [0, 0, 0], risk: 0 },
    REHAB: { label: "\uC7AC\uD65C", desc: "\uBD80\uC0C1 \uD68C\uBCF5\uC744 \uC55E\uB2F9\uAE41\uB2C8\uB2E4. \uBD80\uC0C1\uC774 \uC5C6\uC73C\uBA74 \uAC00\uBCBC\uC6B4 \uD68C\uBCF5 \uD6C8\uB828\uC785\uB2C8\uB2E4.", weights: { durability: 0.5, mental: 0.1 }, fatigue: [2, 4, 7], risk: 0.1 },
    LESSON: { label: "\uAC1C\uC778 \uB808\uC2A8", desc: "\uC120\uD0DD\uD55C \uB2A5\uB825\uCE58\uB97C \uC9D1\uC911 \uC9C0\uB3C4\uBC1B\uC2B5\uB2C8\uB2E4. (\uB808\uC2A8\uBE44 30\uB9CC\uC6D0)", weights: {}, fatigue: [8, 12, 17], risk: 0.8 }
  };
  var LESSON_COST = 30;
  var INTENSITY = { 1: 0.65, 2: 1, 3: 1.32 };
  var PHYSICAL = ["power", "velocity", "stamina", "speed", "durability"];
  function ageGrowthMult(age, g) {
    const a = age + (g === "EARLY" ? 2 : g === "LATE" ? -2 : 0);
    if (a <= 19) return 1.35;
    if (a <= 21) return 1.25;
    if (a <= 23) return 1.1;
    if (a <= 26) return 0.95;
    if (a <= 29) return 0.7;
    if (a <= 32) return 0.45;
    return 0.25;
  }
  var declineStart = (g) => g === "EARLY" ? 29 : g === "NORMAL" ? 31 : 33;
  function readiness(condition, fatigue) {
    return clamp(0.55 + condition * 5e-3 - Math.max(0, fatigue - 50) * 6e-3, 0.3, 1.1);
  }
  var GAIN = 0.075;
  function trainingGain(st, plan, rng2) {
    const info = ACTION_INFO[plan.action];
    const delta = {};
    const inten = INTENSITY[plan.intensity];
    const fatigueDelta = info.fatigue[plan.intensity - 1] * (st.personality === "CAREFUL" ? 0.93 : 1);
    if (plan.action === "REST") return { delta, fatigueDelta: 0, note: "\uCDA9\uBD84\uD55C \uD734\uC2DD" };
    let weights = info.weights;
    let lessonBoost = 1;
    if (plan.action === "LESSON") {
      const t = plan.target ?? "contact";
      weights = { [t]: 0.8, mental: 0.1 };
      lessonBoost = 2.1;
    }
    const pers = (st.personality === "DILIGENT" ? 1.08 : 1) * (st.personality === "CAREFUL" ? 0.95 : 1) * (st.personality === "FREE" ? rng2.range(0.8, 1.25) : 1);
    const nut = plan.nutrition ?? "BALANCED";
    const ready = readiness(st.condition, st.fatigue);
    const gm = 0.6 + st.ratings.growth / 100 * 0.8;
    const am = ageGrowthMult(st.age, st.growthType);
    for (const k of Object.keys(weights)) {
      const w = weights[k];
      const cur = st.ratings[k];
      const cap = st.ratings.caps[k] ?? cur;
      const room = clamp((cap - cur) / 12, 0, 1);
      if (room <= 0) continue;
      const nutMul = PHYSICAL.includes(k) ? nut === "PROTEIN" ? 1.15 : nut === "LIGHT" ? 0.93 : 1 : 1;
      const g = GAIN * w * inten * lessonBoost * pers * ready * gm * am * room * nutMul * rng2.range(0.7, 1.3);
      delta[k] = g;
    }
    const note = plan.action === "LESSON" ? `\uAC1C\uC778 \uB808\uC2A8 \u2014 ${plan.target ?? ""}` : info.label;
    return { delta, fatigueDelta, note };
  }
  function applyDelta(r, delta) {
    const out = { ...r, caps: { ...r.caps } };
    for (const k of Object.keys(delta)) {
      const cap = out.caps[k] ?? 99;
      out[k] = clamp(out[k] + (delta[k] ?? 0), 1, Math.min(99, Math.max(cap, out[k])));
    }
    return out;
  }
  function nextConditionFatigue(st, plan, addedFatigue, extraFatigue, rng2, injured) {
    const nut = plan.nutrition ?? "BALANCED";
    const nutRec = nut === "LIGHT" ? 1.1 : nut === "PROTEIN" ? 1.04 : 1;
    const persRec = st.personality === "CAREFUL" ? 1.12 : st.personality === "OPTIMISTIC" ? 1.06 : 1;
    const base = plan.action === "REST" ? plan.intensity === 1 ? 20 : plan.intensity === 2 ? 26 : 30 : plan.action === "REHAB" ? 12 : 10.5;
    const rec = base * nutRec * persRec * (injured && plan.action !== "REST" ? 1 : 1);
    const fatigue = clamp(st.fatigue + addedFatigue + extraFatigue - rec, 0, 100);
    const target = 88 - fatigue * 0.55 + (st.morale - 60) * 0.12 + (plan.action === "REST" ? 6 : 0) + rng2.normal(0, 5);
    const condition = clamp(Math.round(0.5 * st.condition + 0.5 * target), 10, 100);
    let morale = st.morale + (60 - st.morale) * 0.03 + (plan.action === "REST" ? 0.5 : 0);
    if (st.personality === "OPTIMISTIC") morale += 0.3;
    return { condition, fatigue: Math.round(fatigue * 10) / 10, morale: clamp(morale, 0, 100) };
  }
  function yearlyDevelopment(r, age, g, pos, rng2, trainingFactor) {
    const out = { ...r, caps: { ...r.caps } };
    const am = ageGrowthMult(age, g);
    const gm = 0.6 + r.growth / 100 * 0.8;
    const dec = declineStart(g);
    for (const k of TRAINABLE) {
      const cap = out.caps[k] ?? out[k];
      const cur = out[k];
      if (age < dec) {
        const gain = Math.max(0, cap - cur) * 0.085 * am * gm * trainingFactor * rng2.range(0.6, 1.4);
        out[k] = clamp(cur + gain, 1, 99);
      }
      if (age >= dec - 1) {
        const yrs = age - (dec - 1);
        const physical = PHYSICAL.includes(k);
        const base = physical ? 0.55 + yrs * 0.38 : 0.12 + yrs * 0.16;
        const dur = 1.2 - out.durability / 220;
        out[k] = clamp(cur - base * dur * rng2.range(0.6, 1.4) * (1.1 - trainingFactor * 0.15), 1, 99);
      }
    }
    out.potential = clamp(Math.max(overall(out, pos), r.potential - (age >= 24 ? 1.2 : 0.2)), 1, 99);
    return out;
  }
  var PART_LABEL = { SHOULDER: "\uC5B4\uAE68", ELBOW: "\uD314\uAFC8\uCE58", WRIST: "\uC190\uBAA9", BACK: "\uD5C8\uB9AC", HAMSTRING: "\uD584\uC2A4\uD2B8\uB9C1", KNEE: "\uBB34\uB98E", ANKLE: "\uBC1C\uBAA9" };
  var SEVERITY_LABEL = ["", "\uACBD\uBBF8", "\uC911\uAC04", "\uC911\uC99D", "\uC218\uC220"];
  var PIT_PARTS = [["SHOULDER", 28], ["ELBOW", 28], ["WRIST", 4], ["BACK", 12], ["HAMSTRING", 8], ["KNEE", 8], ["ANKLE", 6]];
  var BAT_PARTS = [["SHOULDER", 11], ["ELBOW", 6], ["WRIST", 15], ["BACK", 18], ["HAMSTRING", 22], ["KNEE", 14], ["ANKLE", 14]];
  function injuryChance(args) {
    const fat = 1 + Math.pow(Math.max(0, args.fatigue - 25) / 40, 2) * 2.2;
    const dur = 1.35 - args.durability * 65e-4;
    const age = args.age >= 33 ? 1.35 : args.age >= 30 ? 1.15 : 1;
    const pers = args.personality === "CAREFUL" ? 0.85 : 1;
    return clamp(args.base * fat * dur * age * pers, 0, 0.25);
  }
  function rollInjury(rng2, pos, fatigue, pitchesBias = 0) {
    const pitcher = isPitcherPos(pos);
    const tbl = pitcher ? PIT_PARTS : BAT_PARTS;
    const part = rng2.weighted(tbl.map((t) => t[0]), tbl.map((t) => t[1] + (pitchesBias > 0 && (t[0] === "SHOULDER" || t[0] === "ELBOW") ? 6 : 0)));
    const sev = clamp(rng2.weighted([1, 2, 3, 4], [58, 28, 11, 3]) + (fatigue > 70 && rng2.chance(0.35) ? 1 : 0), 1, 4);
    const days = sev === 1 ? rng2.int(3, 10) : sev === 2 ? rng2.int(14, 35) : sev === 3 ? rng2.int(45, 110) : rng2.int(150, 330) + (part === "ELBOW" && pitcher ? 90 : 0);
    const names = {
      SHOULDER: ["\uC5B4\uAE68 \uADFC\uC721 \uC5FC\uC99D", "\uC5B4\uAE68 \uD68C\uC804\uADFC\uAC1C \uBD80\uBD84 \uC190\uC0C1", "\uC5B4\uAE68 \uAD00\uC808\uC640\uC21C \uC190\uC0C1"],
      ELBOW: ["\uD314\uAFC8\uCE58 \uC5FC\uC99D", "\uD314\uAFC8\uCE58 \uC778\uB300 \uBD80\uBD84 \uC190\uC0C1", "\uD314\uAFC8\uCE58 \uB0B4\uCE21\uCE21\uBD80\uC778\uB300 \uD30C\uC5F4"],
      WRIST: ["\uC190\uBAA9 \uD1B5\uC99D", "\uC190\uBAA9 \uC778\uB300 \uC5FC\uC88C", "\uC190\uBAA9 \uACE8\uC808"],
      BACK: ["\uD5C8\uB9AC \uADFC\uC721\uD1B5", "\uD5C8\uB9AC \uB514\uC2A4\uD06C \uC99D\uC0C1", "\uD5C8\uB9AC \uCD94\uAC04\uD310 \uC190\uC0C1"],
      HAMSTRING: ["\uD584\uC2A4\uD2B8\uB9C1 \uBB49\uCE68", "\uD584\uC2A4\uD2B8\uB9C1 \uBD80\uBD84 \uD30C\uC5F4", "\uD584\uC2A4\uD2B8\uB9C1 \uC644\uC804 \uD30C\uC5F4"],
      KNEE: ["\uBB34\uB98E \uC5FC\uC88C", "\uBB34\uB98E \uC5F0\uACE8 \uC190\uC0C1", "\uBB34\uB98E \uC804\uBC29\uC2ED\uC790\uC778\uB300 \uD30C\uC5F4"],
      ANKLE: ["\uBC1C\uBAA9 \uC5FC\uC88C", "\uBC1C\uBAA9 \uC778\uB300 \uC190\uC0C1", "\uBC1C\uBAA9 \uACE8\uC808"]
    };
    const text = names[part][Math.min(sev, 3) - 1] ?? names[part][2];
    return { part, severity: sev, days, text: sev === 4 ? `${text} \u2014 \uC218\uC220 \uD544\uC694` : text };
  }
  function blockedActions(part, severity) {
    if (severity >= 3) return ["BATTING", "PITCHING", "FIELDING", "WEIGHT", "RUNNING", "LESSON"];
    const base = {
      SHOULDER: ["PITCHING", "LESSON"],
      ELBOW: ["PITCHING", "LESSON"],
      WRIST: ["BATTING", "LESSON"],
      BACK: ["WEIGHT", "LESSON"],
      HAMSTRING: ["RUNNING", "FIELDING", "LESSON"],
      KNEE: ["RUNNING", "WEIGHT", "LESSON"],
      ANKLE: ["RUNNING", "FIELDING", "LESSON"]
    };
    const b = [...base[part]];
    if (severity >= 2) {
      const extra = {
        SHOULDER: ["WEIGHT", "BATTING", "FIELDING"],
        ELBOW: ["WEIGHT", "BATTING", "FIELDING"],
        WRIST: ["PITCHING", "FIELDING", "WEIGHT"],
        BACK: ["BATTING", "PITCHING", "RUNNING", "FIELDING"],
        HAMSTRING: ["WEIGHT"],
        KNEE: ["FIELDING"],
        ANKLE: []
      };
      b.push(...extra[part]);
    }
    return Array.from(new Set(b));
  }

  // src/engine/calendar.ts
  var DAYMS = 864e5;
  var utc = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
  var add = (d, n) => new Date(d.getTime() + n * DAYMS);
  function roundRobin(ids) {
    const n = ids.length;
    const arr = [...ids];
    const rounds = [];
    for (let r = 0; r < n - 1; r++) {
      const pairs = [];
      for (let i = 0; i < n / 2; i++) pairs.push([arr[i], arr[n - 1 - i]]);
      rounds.push(pairs);
      arr.splice(1, 0, arr.pop());
    }
    return rounds;
  }
  var proSeasonStart = (year) => utc(year, 3, 28);
  var isAllStarBreak = (d) => d.getUTCMonth() === 6 && d.getUTCDate() >= 13 && d.getUTCDate() <= 16;
  function proSchedule(year, teamIds) {
    const rr = roundRobin(teamIds);
    const out = [];
    let date = proSeasonStart(year);
    let round = 0;
    const total = 16 * rr.length;
    while (round < total) {
      const dow = date.getUTCDay();
      if (dow !== 1 && !isAllStarBreak(date)) {
        const cycle = Math.floor(round / rr.length);
        const r = round % rr.length;
        rr[r].forEach(([a, b], i) => {
          const flip = (cycle + r + i) % 2 === 0;
          out.push({ date, home: flip ? a : b, away: flip ? b : a, round });
        });
        round++;
      }
      date = add(date, 1);
    }
    return out;
  }
  function amateurSchedule(year, teamIds, doubleRound) {
    const ids = teamIds.length % 2 ? [...teamIds, "__bye"] : [...teamIds];
    const rr = roundRobin(ids);
    const rounds = doubleRound ? [...rr, ...rr.map((r) => r.map(([a, b]) => [b, a]))] : rr;
    let date = utc(year, 3, 13);
    while (date.getUTCDay() !== 6) date = add(date, 1);
    const out = [];
    rounds.forEach((pairs, idx) => {
      const d = add(date, idx * 7);
      for (const [a, b] of pairs) if (a !== "__bye" && b !== "__bye") out.push({ date: d, home: a, away: b, round: idx });
    });
    return out;
  }
  var amateurTourneyStart = (year) => utc(year, 7, 10);
  var amateurTourneyRoundDate = (year, round) => add(amateurTourneyStart(year), round * 4);
  var draftDate = (year) => utc(year, 9, 15);
  var seasonCloseDate = (year) => utc(year, 11, 1);
  var salaryDeadline = (year) => utc(year, 12, 20);
  var newYearDate = (year) => utc(year, 1, 1);
  function proPhase(date, postStage, regularDone) {
    const m = date.getUTCMonth() + 1;
    const d = date.getUTCDate();
    if (postStage && postStage !== "NONE" && postStage !== "DONE") return "\uD3EC\uC2A4\uD2B8\uC2DC\uC98C";
    if (m >= 11 || m === 1 || m === 12) return m === 1 ? "\uBE44\uC2DC\uC98C(\uAC1C\uC778\uD6C8\uB828)" : "\uBE44\uC2DC\uC98C";
    if (m === 2 || m === 3 && d < 28) return "\uC2A4\uD504\uB9C1\uCEA0\uD504";
    if (regularDone) return postStage === "DONE" ? "\uBE44\uC2DC\uC98C" : "\uD3EC\uC2A4\uD2B8\uC2DC\uC98C \uB300\uAE30";
    return "\uC815\uADDC\uC2DC\uC98C";
  }

  // src/engine/contracts.ts
  var MIN_SALARY = 3e3;
  function marketSalary(ovr, age, perf = 0) {
    const v = ovr + perf - (age >= 35 ? 4 : age >= 33 ? 2 : 0);
    const s = MIN_SALARY * Math.exp((v - 44) * 0.13);
    return clamp(Math.round(s / 100) * 100, MIN_SALARY, 4e5);
  }
  function rookieBonus(round, pickInRound) {
    const overall2 = (round - 1) * 10 + pickInRound;
    if (overall2 <= 10) return Math.round((3e4 - (overall2 - 1) * 2200) / 100) * 100;
    if (overall2 <= 30) return Math.round((9e3 - (overall2 - 11) * 250) / 100) * 100;
    return Math.max(2e3, Math.round((4e3 - (overall2 - 31) * 30) / 100) * 100);
  }
  var fmtWon = (manwon) => {
    if (manwon >= 1e4) {
      const eok = manwon / 1e4;
      return `${Number.isInteger(eok) ? eok : eok.toFixed(1)}\uC5B5\uC6D0`;
    }
    return `${manwon.toLocaleString()}\uB9CC\uC6D0`;
  };
  return __toCommonJS(entry_exports);
})();
