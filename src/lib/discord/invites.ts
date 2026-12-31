/**
 * 초대 이벤트 — 손님마다 자기 초대 링크를 만들어 주고, 새 멤버가 들어오면 어느 링크로 왔는지 찾아 초대한 사람에게 센다.
 * /초대이벤트(패널, 기간을 정하면 등수 · 보상 · 마감까지) · /초대랭킹(1시간마다 갱신) · /초대로그(누가 누구를 초대했는지)
 * 데이터는 KV `invites:v1:<서버ID>` 에 둔다. 봇에게 '초대 만들기' · '서버 관리'(초대 목록 보기) 권한이 필요하다.
 */
import { presetCardUrl } from "@/lib/discord/preset-cards";
import {
  actionRow,
  button,
  cid,
  container,
  errorPanel,
  mediaGallery,
  MessageFlags,
  plainEphemeral,
  sectionText,
  separator,
  textDisplay,
  thumbnail,
  v2Ephemeral,
  type DiscordInteraction,
} from "@/lib/discord/components";
import { ASSET_ORIGIN } from "@/lib/domain";
import { appEmoji } from "@/lib/discord/app-emojis";
import { isDiscordAdmin } from "@/lib/discord/handlers";
import { discordRest, editChannelMessage, postChannelMessage } from "@/lib/discord/rest";
import { getShopById, getShopSettings, persistAsync, updateShopSettings } from "@/lib/store";
import type { Shop } from "@/lib/types";
import { kvGetJson, kvPutJson } from "@/lib/world/kv";

type InviteDb = {
  codes: Record<string, { inviter: string; uses: number; createdAt: string }>;
  byUser: Record<string, string>;
  joins: Record<string, { inviter: string; at: string; left?: boolean }>;
  counts: Record<string, { joins: number; left: number }>;
  /** 관리자가 정한 랭킹 기간 (한국 날짜 YYYY-MM-DD, 양 끝 포함). 없으면 전체 기간 */
  period?: { from: string; to: string } | null;
  /** 기간을 정한 초대 이벤트. final = 마감 때 굳힌 최종 순위 */
  event?: InviteEvent | null;
};
type InviteEvent = { from: string; to: string; rewards: string[]; final?: { id: string; n: number }[] };

const kstStart = (day: string) => new Date(`${day}T00:00:00+09:00`).getTime();
const kstEnd = (day: string) => new Date(`${day}T23:59:59.999+09:00`).getTime();

function periodNote(db: InviteDb) {
  return db.period ? `${db.period.from.replaceAll("-", ".")} ~ ${db.period.to.replaceAll("-", ".")} 기간 초대 기준` : "전체 기간 · 실제 남아 있는 인원 기준";
}

const key = (guildId: string) => `invites:v1:${guildId}`;

async function load(guildId: string): Promise<InviteDb> {
  const db = await kvGetJson<InviteDb>(key(guildId));
  return db ?? { codes: {}, byUser: {}, joins: {}, counts: {} };
}
async function save(guildId: string, db: InviteDb) {
  await kvPutJson(key(guildId), db);
}


function realCount(db: InviteDb, userId: string) {
  const c = db.counts[userId];
  return c ? Math.max(0, c.joins - c.left) : 0;
}

/** 이벤트 보상 안내 (DOES 기본값) */
const DEFAULT_REWARDS = [
  "2명 이상 초대 시 자판기 2,000원 충전",
  "5명 이상 초대 시 망토 증정",
  "10명 이상 초대 시 디스코드 랜덤장식 2개 증정",
  "15명 이상 초대 시 자판기 5,000원 충전",
  "20명 이상 초대 시 망토 또는 자판기 7,000원 충전",
  "25명 이상 초대 시 마인크래프트 정품 계정 지급 (밴 유무 랜덤)",
  "30명 이상 초대 시 마인크래프트 풀보증 정품계정 지급 (모든 서버 언밴)",
  "35명 이상 초대 시 자판기 15,000원 충전",
];

/** 이벤트 기간에 들어와서 지금도 남아 있는 사람만 센다. 같은 수면 먼저 채운 사람이 위 */
function countBetween(db: InviteDb, from: number, to: number) {
  const per = new Map<string, { n: number; last: number }>();
  for (const j of Object.values(db.joins)) {
    const t = new Date(j.at).getTime();
    if (j.left || !(t >= from && t <= to)) continue;
    const c = per.get(j.inviter) ?? { n: 0, last: 0 };
    per.set(j.inviter, { n: c.n + 1, last: Math.max(c.last, t) });
  }
  return [...per.entries()].sort((a, b) => b[1].n - a[1].n || a[1].last - b[1].last).map(([id, c]) => ({ id, n: c.n }));
}
const eventEnded = (ev: InviteEvent) => Date.now() > kstEnd(ev.to);
const eventRanks = (db: InviteDb, ev: InviteEvent) => ev.final ?? countBetween(db, kstStart(ev.from), kstEnd(ev.to));
/** 마감이 지났으면 순위를 굳힌다 (그 뒤에 누가 나가도 바뀌지 않는다). 바뀐 것이 있으면 true */
function freezeEvent(db: InviteDb) {
  const ev = db.event;
  if (!ev || ev.final || !eventEnded(ev)) return false;
  ev.final = eventRanks(db, ev);
  return true;
}
export async function inviteEventTop(guildId: string) {
  const db = await load(guildId);
  return db.event ? { ended: eventEnded(db.event), top: eventRanks(db, db.event).slice(0, 5) } : null;
}

/** 디스코드 메시지 하나에 넣을 수 있는 글자 수(4,000자) 때문에 패널에는 80명까지, 나머지는 버튼으로 */
const PANEL_RANKS = 80;
const rankLine = (x: { id: string; n: number }, i: number) => `${i < 3 ? `**${i + 1}위**` : `${i + 1}위`} <@${x.id}> ${x.n}명`;

async function datedEventPanel(shop: Shop, db: InviteDb, ev: InviteEvent, guildId: string) {
  const ranks = eventRanks(db, ev);
  const ended = eventEnded(ev);
  const end = Math.floor(kstEnd(ev.to) / 1000);
  const gif = ranks.length
    ? await import("@/lib/discord/rank-image").then((m) => m.inviteEventImageUrl(shop.id, guildId)).catch(() => null)
    : null;
  const rewards = ev.rewards.map((r, i) => (r ? `**${i + 1}위** ${r}` : "")).filter(Boolean);
  const more = ranks.length - PANEL_RANKS;
  const shown = ranks.slice(0, PANEL_RANKS).map(rankLine).join("\n");
  return {
    flags: MessageFlags.IS_COMPONENTS_V2,
    components: [
      container(
        [
          mediaGallery([gif ?? INVITE_GIF]),
          textDisplay(`## 초대 이벤트\n${ended ? "이벤트가 끝났어요. 최종 순위예요." : "내 초대 링크로 친구를 부르면 순위에 올라가요."}`),
          ...(rewards.length ? [separator(true, 1), textDisplay(`### 보상\n${rewards.join("\n")}`)] : []),
          separator(true, 1),
          textDisplay(`### ${ended ? "최종 순위" : "지금 순위"}\n${shown || (ended ? "참여한 사람이 없어요." : "아직 아무도 없어요. 첫 번째로 초대해 보세요!")}${more > 0 ? `\n그 밖에 ${more}명` : ""}`),
          separator(true, 1),
          actionRow(
            ...(ended ? [] : [button({ customId: cid(shop.slug, "inv_create"), label: "내 초대 링크", emoji: appEmoji("does_link") })]),
            button({ customId: cid(shop.slug, "inv_mine"), label: "내 순위", emoji: appEmoji("does_chart") }),
            ...(more > 0 ? [button({ customId: cid(shop.slug, "inv_all", "0"), label: "전체 순위" })] : []),
          ),
          textDisplay(
            ended
              ? `-# <t:${end}:f> 마감. 보상은 티켓으로 받아 가세요.`
              : `-# 시작 <t:${Math.floor(kstStart(ev.from) / 1000)}:d>, 마감 <t:${end}:R>. 기간 안에 들어와서 남아 있는 사람만 셉니다. 10분마다 갱신돼요.`,
          ),
        ],
        0x6a4ff0,
      ),
    ],
    allowed_mentions: { parse: [] as string[] },
  };
}

/** 버튼: 전체 순위 (90명씩) */
export async function handleInviteAll(shop: Shop, interaction: DiscordInteraction, page: number) {
  const guildId = interaction.guild_id;
  const db = guildId ? await load(guildId) : null;
  if (!db?.event) return plainEphemeral("진행 중인 초대 이벤트가 없어요.");
  const ranks = eventRanks(db, db.event);
  const pages = Math.max(1, Math.ceil(ranks.length / 90));
  const p = Math.min(Math.max(0, Math.floor(page)), pages - 1);
  const lines = ranks.slice(p * 90, p * 90 + 90).map((x, i) => rankLine(x, p * 90 + i));
  return v2Ephemeral([
    container([
      textDisplay(`## 전체 순위\n${lines.join("\n") || "아직 아무도 없어요."}`),
      ...(pages > 1
        ? [actionRow(
            ...(p > 0 ? [button({ customId: cid(shop.slug, "inv_all", String(p - 1)), label: "앞 순위" })] : []),
            ...(p < pages - 1 ? [button({ customId: cid(shop.slug, "inv_all", String(p + 1)), label: "다음 순위" })] : []),
          )]
        : []),
    ], 0x6a4ff0),
  ]);
}

const INVITE_GIF = `${ASSET_ORIGIN}/brand/promo-invite.gif`;

function eventPanel(shop: Shop) {
  return {
    flags: MessageFlags.IS_COMPONENTS_V2,
    components: [
      container(
        [
          mediaGallery([INVITE_GIF]),
          textDisplay("## 초대 이벤트\n아래 버튼으로 **내 초대 링크**를 만들어 친구를 초대해 보세요."),
          separator(true, 1),
          textDisplay(`### 보상\n${DEFAULT_REWARDS.map((r) => `> ${r}`).join("\n")}`),
          actionRow(
            button({ customId: cid(shop.slug, "inv_create"), label: "초대 링크 만들기", emoji: appEmoji("does_link") }),
            button({ customId: cid(shop.slug, "inv_mine"), label: "내 초대 확인하기", emoji: appEmoji("does_chart") }),
          ),
          textDisplay("-# 내 링크로 들어온 사람만 세요 · 나간 사람은 빼고 셉니다 · 보상은 티켓으로 받아 가세요"),
        ],
        0x3b82f6,
      ),
    ],
    allowed_mentions: { parse: [] as string[] },
  };
}

/** 시작 · 끝 날짜 (한국 날짜). 잘못 적었으면 안내 문구 */
function parseRange(a?: string, b?: string): { from: string; to: string } | string {
  const day = /^\d{4}-\d{2}-\d{2}$/;
  const from = a?.trim().replace(/[./]/g, "-") ?? "";
  const to = b?.trim().replace(/[./]/g, "-") ?? "";
  if (!day.test(from) || !day.test(to) || Number.isNaN(kstStart(from)) || Number.isNaN(kstStart(to))) return "기간은 시작과 끝을 둘 다 2026-12-01 처럼 적어 주세요.";
  if (kstStart(from) > kstStart(to)) return "시작 날짜가 끝 날짜보다 늦어요.";
  return { from, to };
}

function adminOnly(shop: Shop, actor: { roles: string[] }, perms?: string) {
  return isDiscordAdmin(getShopSettings(shop.id), actor.roles, perms);
}

/** /초대이벤트 — 패널을 채널에 올린다 */
export async function handleInviteEventCommand(
  shop: Shop,
  actor: { roles: string[] },
  perms: string | undefined,
  channelId?: string,
  guildId?: string,
  opt?: { from?: string; to?: string; rewards: string[] },
) {
  if (!adminOnly(shop, actor, perms)) return errorPanel("관리자만 올릴 수 있어요.", "권한 없음");
  if (!channelId) return errorPanel("채널에서 다시 써 주세요.");
  if (opt?.from || opt?.to || opt?.rewards.some(Boolean)) {
    if (!guildId) return errorPanel("서버 채널에서 다시 써 주세요.");
    const range = parseRange(opt.from, opt.to);
    if (typeof range === "string") return errorPanel(range);
    if (kstEnd(range.to) < Date.now()) return errorPanel("끝 날짜가 이미 지났어요.");
    const db = await load(guildId);
    db.event = { ...range, rewards: opt.rewards };
    await save(guildId, db);
    const sent = await postChannelMessage(channelId, await datedEventPanel(shop, db, db.event, guildId), shop.id);
    const id = sent.ok ? (sent.json as { id?: string } | null)?.id : null;
    if (!id) return errorPanel("패널을 올리지 못했어요. 봇이 이 채널에 글을 쓸 수 있는지 확인해 주세요.");
    // 이벤트 패널은 하나만 갱신한다 (예전 이벤트 패널은 마지막 모습으로 남는다)
    const rest = (getShopSettings(shop.id).inviteRankPanels ?? []).filter((p) => !p.event || p.guildId !== guildId).slice(-4);
    updateShopSettings(shop.id, { inviteRankPanels: [...rest, { channelId, messageId: String(id), guildId, event: true }] });
    await persistAsync();
    return plainEphemeral("초대 이벤트를 시작했어요. 순위는 10분마다 갱신되고 마감되면 최종 순위로 바뀌어요. 봇에게 **초대 만들기 · 서버 관리** 권한이 있어야 초대를 셀 수 있어요.");
  }
  const posted = await postChannelMessage(channelId, eventPanel(shop), shop.id);
  if (!posted.ok) return errorPanel("패널을 올리지 못했어요. 봇이 이 채널에 글을 쓸 수 있는지 확인해 주세요.");
  return plainEphemeral("초대 이벤트 패널을 올렸어요. 봇에게 **초대 만들기 · 서버 관리** 권한이 있어야 초대를 셀 수 있어요.");
}

/** 버튼: 내 초대 링크 만들기 (이미 있으면 그 링크를 다시 보여 준다) */
export async function handleInviteCreate(shop: Shop, interaction: DiscordInteraction, userId: string) {
  const guildId = interaction.guild_id;
  const channelId = interaction.channel_id;
  if (!guildId || !channelId) return plainEphemeral("서버에서만 쓸 수 있어요.");
  const db = await load(guildId);
  const have = db.byUser[userId];
  if (have && db.codes[have]) {
    return v2Ephemeral([
      container([
        textDisplay(`## 내 초대 링크\nhttps://discord.gg/${have}`),
        textDisplay(`지금까지 **${realCount(db, userId)}명** 초대했어요.\n-# 이 링크를 친구에게 보내 주세요 · 링크는 만료되지 않아요`),
      ], 0x3b82f6),
    ]);
  }
  const r = await discordRest("POST", `/channels/${channelId}/invites`, { max_age: 0, max_uses: 0, unique: true, temporary: false }, shop.id);
  const code = r.ok ? (r.json as { code?: string } | null)?.code : null;
  if (!code) return plainEphemeral("초대 링크를 만들지 못했어요. 봇에게 이 채널의 '초대 만들기' 권한이 있는지 관리자에게 알려 주세요.");
  db.codes[code] = { inviter: userId, uses: 0, createdAt: new Date().toISOString() };
  db.byUser[userId] = code;
  await save(guildId, db);
  return v2Ephemeral([
    container([
      textDisplay(`## 내 초대 링크가 만들어졌어요\nhttps://discord.gg/${code}`),
      textDisplay("-# 이 링크로 들어온 친구가 나에게 세어져요 · 링크는 만료되지 않아요"),
    ], 0x22c55e),
  ]);
}

/** 버튼: 내 초대 확인하기 */
export async function handleInviteMine(interaction: DiscordInteraction, userId: string) {
  const guildId = interaction.guild_id;
  if (!guildId) return plainEphemeral("서버에서만 쓸 수 있어요.");
  const db = await load(guildId);
  const c = db.counts[userId] ?? { joins: 0, left: 0 };
  const ranking = rankList(db);
  const pos = ranking.findIndex((x) => x.id === userId);
  const evRanks = db.event ? eventRanks(db, db.event) : [];
  const evPos = evRanks.findIndex((x) => x.id === userId);
  const code = db.byUser[userId];
  const recent = Object.entries(db.joins)
    .filter(([, j]) => j.inviter === userId)
    .sort((a, b) => b[1].at.localeCompare(a[1].at))
    .slice(0, 8)
    .map(([mid, j]) => `> <@${mid}>${j.left ? " · 나감" : ""} · <t:${Math.floor(new Date(j.at).getTime() / 1000)}:R>`);
  return v2Ephemeral([
    container([
      textDisplay(`## 내 초대 현황\n**${Math.max(0, c.joins - c.left)}명** 초대 중${pos >= 0 ? ` · 랭킹 **${pos + 1}위**` : ""}`),
      textDisplay(`-# 들어온 사람 ${c.joins}명 · 나간 사람 ${c.left}명`),
      ...(db.event ? [textDisplay(evPos >= 0 ? `초대 이벤트 **${evPos + 1}위**, 기간 안에 **${evRanks[evPos]!.n}명**` : "초대 이벤트 기간에 초대한 사람은 아직 없어요.")] : []),
      ...(recent.length ? [separator(true, 1), textDisplay(`### 최근 초대\n${recent.join("\n")}`)] : []),
      textDisplay(code ? `-# 내 링크 https://discord.gg/${code}` : "-# 아직 내 초대 링크가 없어요 · '초대 링크 만들기'를 눌러 주세요"),
    ], 0x3b82f6),
  ]);
}

function rankList(db: InviteDb) {
  if (db.period) {
    // 기간 랭킹: 그 기간에 들어와서 지금도 남아 있는 사람만 센다
    const from = kstStart(db.period.from);
    const to = kstEnd(db.period.to);
    const per = new Map<string, number>();
    for (const j of Object.values(db.joins)) {
      const t = new Date(j.at).getTime();
      if (j.left || !(t >= from && t <= to)) continue;
      per.set(j.inviter, (per.get(j.inviter) ?? 0) + 1);
    }
    return [...per.entries()].map(([id, n]) => ({ id, n, joins: n })).sort((a, b) => b.n - a.n);
  }
  return Object.entries(db.counts)
    .map(([id, c]) => ({ id, n: Math.max(0, c.joins - c.left), joins: c.joins }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || b.joins - a.joins);
}

/** 게이트웨이: 새 멤버 → 초대 링크 사용 횟수가 늘어난 링크를 찾아 초대한 사람에게 센다 */
export async function onMemberJoin(shopId: string, guildId: string, memberId: string, avatar?: string | null) {
  const db = await load(guildId);
  freezeEvent(db);
  const tracked = Object.keys(db.codes);
  let inviter: string | null = null;
  if (tracked.length) {
    const r = await discordRest("GET", `/guilds/${guildId}/invites`, undefined, shopId);
    const list = r.ok && Array.isArray(r.json) ? (r.json as { code: string; uses?: number }[]) : [];
    const live = new Map(list.map((i) => [i.code, i.uses ?? 0]));
    for (const code of tracked) {
      const now = live.get(code);
      if (now === undefined) continue;
      if (now > db.codes[code]!.uses && !inviter) inviter = db.codes[code]!.inviter;
      db.codes[code]!.uses = now;
    }
  }
  const already = db.joins[memberId];
  if (inviter && inviter !== memberId) {
    if (already && !already.left && already.inviter === inviter) {
      // 이미 센 사람 (중복)
    } else {
      if (already?.left) {
        const prev = db.counts[already.inviter];
        if (prev) prev.left = Math.max(0, prev.left - (already.inviter === inviter ? 1 : 0));
      }
      const c = (db.counts[inviter] ??= { joins: 0, left: 0 });
      if (!(already?.left && already.inviter === inviter)) c.joins += 1;
      db.joins[memberId] = { inviter, at: new Date().toISOString() };
    }
  }
  await save(guildId, db);
  await postInviteLog(shopId, memberId, avatar ?? null, inviter && inviter !== memberId ? inviter : null, inviter ? realCount(db, inviter) : 0);
  return inviter;
}

/** 게이트웨이: 멤버가 나감 → 초대한 사람의 인원에서 뺀다 */
export async function onMemberLeave(guildId: string, memberId: string) {
  const db = await load(guildId);
  const j = db.joins[memberId];
  if (!j || j.left) return;
  freezeEvent(db);
  j.left = true;
  const c = db.counts[j.inviter];
  if (c) c.left += 1;
  await save(guildId, db);
}

function avatarUrl(userId: string, avatar: string | null) {
  if (avatar) return `https://cdn.discordapp.com/avatars/${userId}/${avatar}.${avatar.startsWith("a_") ? "gif" : "png"}?size=256`;
  return "https://cdn.discordapp.com/embed/avatars/0.png";
}

async function postInviteLog(shopId: string, memberId: string, avatar: string | null, inviter: string | null, count: number) {
  const ch = getShopSettings(shopId).inviteLogChannelId;
  if (!ch) return;
  const now = Math.floor(Date.now() / 1000);
  const slug = getShopById(shopId)?.slug;
  const card =
    inviter && slug
      ? await import("@/lib/discord/rank-image")
          .then((m) =>
            m.cardImageUrl(slug, {
              theme: "blue",
              eyebrow: "NEW INVITE",
              title: "새 멤버가 왔어요",
              people: [
                { id: inviter, label: "초대한 사람" },
                { id: memberId, label: "새 멤버" },
              ],
              chips: [`초대 ${count}명째`],
            }),
          )
          .catch(() => null)
      : null;
  if (card) {
    await postChannelMessage(
      ch,
      {
        flags: MessageFlags.IS_COMPONENTS_V2,
        components: [container([mediaGallery([card]), textDisplay(`-# <@${inviter}> 님이 <@${memberId}> 님을 초대했어요 · <t:${now}:R>`)], 0x38bdf8)],
        allowed_mentions: { parse: [] },
      },
      shopId,
    ).catch(() => null);
    return;
  }
  await postChannelMessage(
    ch,
    {
      flags: MessageFlags.IS_COMPONENTS_V2,
      components: [
        container(
          [
            sectionText({
              text: inviter
                ? `### ${appEmoji("does_party")} 새 멤버가 왔어요\n<@${inviter}> 님이 <@${memberId}> 님을 초대했어요!\n-# <@${inviter}> 님의 초대 **${count}명** · <t:${now}:R>`
                : `### ${appEmoji("does_user")} 새 멤버가 왔어요\n<@${memberId}> 님이 들어왔어요\n-# 초대한 사람을 찾지 못했어요 (개인 초대 링크가 아닌 경로) · <t:${now}:R>`,
              accessory: thumbnail(avatarUrl(memberId, avatar)),
            }),
          ],
          inviter ? 0x22c55e : 0x6b7280,
        ),
      ],
      allowed_mentions: { parse: [] },
    },
    shopId,
  ).catch(() => null);
}

/** /초대로그 채널 */
export async function handleInviteLogCommand(shop: Shop, actor: { roles: string[] }, perms: string | undefined, channelId: string | null) {
  if (!adminOnly(shop, actor, perms)) return errorPanel("관리자만 정할 수 있어요.", "권한 없음");
  if (!channelId) return errorPanel("채널을 골라 주세요.");
  updateShopSettings(shop.id, { inviteLogChannelId: channelId });
  await persistAsync();
  return plainEphemeral(`앞으로 누가 누구를 초대했는지 <#${channelId}> 에 올려요.`);
}

/** 초대 랭킹 이미지용 — 상위 10명 · 참여 인원 · 총 초대 수 */
export async function inviteRankData(guildId: string) {
  const all = rankList(await load(guildId));
  return { top: all.slice(0, 10), participants: all.length, total: all.reduce((a, x) => a + x.n, 0) };
}

async function rankPanel(shop: Shop, db: InviteDb, guildId: string) {
  // 순위 전체를 이미지 한 장으로 (이미지 워커가 없으면 아래 글자판)
  const url = rankList(db).length
    ? await import("@/lib/discord/rank-image").then((m) => m.inviteRankImageUrl(shop.id, guildId)).catch(() => null)
    : null;
  if (url) {
    const now = Math.floor(Date.now() / 1000);
    return {
      flags: MessageFlags.IS_COMPONENTS_V2,
      components: [container([mediaGallery([url]), textDisplay(`-# 1시간마다 갱신 · ${periodNote(db)} · 마지막 갱신 <t:${now}:R>`)], 0xf59e0b)],
      allowed_mentions: { parse: [] as string[] },
    };
  }
  return rankPanelText(shop.name, db);
}

function rankPanelText(shopName: string, db: InviteDb) {
  const medals = [appEmoji("does_crown"), appEmoji("does_trophy"), appEmoji("does_medal")];
  const top = rankList(db).slice(0, 10);
  const max = top[0]?.n || 1;
  const lines = top.map((x, i) => {
    const bar = "▰".repeat(Math.max(1, Math.round((x.n / max) * 10))) + "▱".repeat(10 - Math.max(1, Math.round((x.n / max) * 10)));
    return `${medals[i] ?? `**${i + 1}위**`} <@${x.id}> · **${x.n}명**\n\`${bar}\``;
  });
  const now = Math.floor(Date.now() / 1000);
  return {
    flags: MessageFlags.IS_COMPONENTS_V2,
    components: [
      container(
        [
          mediaGallery([presetCardUrl("invite-rank")]),
          textDisplay(`## ${shopName} 초대 랭킹`),
          separator(true, 1),
          textDisplay(lines.length ? lines.join("\n") : "아직 초대한 사람이 없어요. 초대 이벤트 패널에서 링크를 만들어 보세요!"),
          separator(true, 1),
          textDisplay(`-# 1시간마다 갱신 · ${periodNote(db)} · 마지막 갱신 <t:${now}:R>`),
        ],
        0xf59e0b,
      ),
    ],
    allowed_mentions: { parse: [] as string[] },
  };
}

/** /초대랭킹 — 랭킹판을 올리고 1시간마다 고쳐 쓴다 */
export async function handleInviteRankCommand(
  shop: Shop,
  actor: { roles: string[] },
  perms: string | undefined,
  channelId?: string,
  guildId?: string,
  range?: { from?: string; to?: string },
) {
  if (!adminOnly(shop, actor, perms)) return errorPanel("관리자만 올릴 수 있어요.", "권한 없음");
  if (!channelId || !guildId) return errorPanel("서버 채널에서 다시 써 주세요.");
  const db = await load(guildId);
  // 기간: 시작 · 끝을 둘 다 넣으면 그 기간 랭킹, 둘 다 비우면 전체 기간
  if (range?.from || range?.to) {
    const r = parseRange(range.from, range.to);
    if (typeof r === "string") return errorPanel(r);
    db.period = r;
  } else db.period = null;
  await save(guildId, db);
  const posted = await postChannelMessage(channelId, await rankPanel(shop, db, guildId), shop.id);
  const id = posted.ok ? (posted.json as { id?: string } | null)?.id : null;
  if (!id) return errorPanel("랭킹판을 올리지 못했어요. 봇이 이 채널에 글을 쓸 수 있는지 확인해 주세요.");
  const panels = [...(getShopSettings(shop.id).inviteRankPanels ?? []), { channelId, messageId: String(id), guildId }].slice(-5);
  updateShopSettings(shop.id, { inviteRankPanels: panels });
  await persistAsync();
  return plainEphemeral("초대 랭킹판을 올렸어요. 1시간마다 자동으로 갱신돼요.");
}

/** 크론: 랭킹판은 1시간, 이벤트 패널은 돌 때마다(10분) 갱신 */
export async function refreshInviteRanks(shopId: string, only: "event" | "rank") {
  const panels = getShopSettings(shopId).inviteRankPanels ?? [];
  const shop = getShopById(shopId);
  if (!panels.some((p) => Boolean(p.event) === (only === "event")) || !shop) return { panels: 0 };
  const alive: typeof panels = [];
  for (const p of panels) {
    if (Boolean(p.event) !== (only === "event")) {
      alive.push(p);
      continue;
    }
    const db = await load(p.guildId);
    if (p.event) {
      if (!db.event) continue;
      if (freezeEvent(db)) await save(p.guildId, db);
      const r = await editChannelMessage(p.channelId, p.messageId, await datedEventPanel(shop, db, db.event, p.guildId), shopId).catch(() => null);
      // 최종 순위까지 올렸거나 메시지가 지워졌으면 그만 고친다
      if (!(r?.ok && db.event.final) && r?.status !== 404) alive.push(p);
      continue;
    }
    const r = await editChannelMessage(p.channelId, p.messageId, await rankPanel(shop, db, p.guildId), shopId).catch(() => null);
    if (r?.ok || (r && r.status !== 404)) alive.push(p);
  }
  if (alive.length !== panels.length) {
    updateShopSettings(shopId, { inviteRankPanels: alive });
    await persistAsync();
  }
  return { panels: alive.length };
}
