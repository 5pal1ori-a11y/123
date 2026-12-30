/** /템플릿 — 이용약관 · 업체소개 같은 안내 패널을 채널에 올린다 (관리자) */
import {
  actionRow,
  button,
  cid,
  container,
  errorPanel,
  mediaGallery,
  section,
  separator,
  MessageFlags,
  plainEphemeral,
  v2Ephemeral,
  textDisplay,
} from "@/lib/discord/components";
import { postChannelMessage } from "@/lib/discord/rest";
import { isDiscordAdmin } from "@/lib/discord/handlers";
import { getShopBySlug, getShopSettings, getStoreForRead, getUserByDiscordId, resolveUserTier, MFA_SHOP_SLUG } from "@/lib/store";
import { ASSET_ORIGIN, MFA_SITE_ORIGIN } from "@/lib/domain";
import { HIDDEN_TABS } from "@/lib/hidden-features";
import { PREMIUM_PLANS } from "@/lib/premium-plans";

function origin() {
  return (process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://vendix.team").replace(/\/$/, "");
}

/** 등급(누적 충전액 기준)별 할인 — 상점 등급 설정을 그대로 읽어 역할 멘션으로 보여 준다 */
function tierBenefitKids(shopId: string, shopSlug: string) {
  const tiers = getStoreForRead()
    .tiers.filter((t) => t.shopId === shopId)
    .sort((a, b) => a.minTotalCharged - b.minTotalCharged);
  const won = (n: number) => `₩${Math.max(0, Math.round(n)).toLocaleString("ko-KR")}`;
  const line = (t: (typeof tiers)[number]) => {
    const who = t.discordRoleId ? `<@&${t.discordRoleId}>` : `**${t.name}**`;
    const perk = t.discountPercent > 0 ? `모든 상품 **${t.discountPercent}% 할인**` : "기본 등급";
    return `${who} — ${perk}\n-# 누적 충전 ${won(t.minTotalCharged)} 이상`;
  };
  return [
    textDisplay("## 역할별 혜택"),
    textDisplay("누적 충전 금액에 따라 등급 역할이 자동으로 지급되고,\n보유 등급에 따라 모든 상품 할인 혜택을 받을 수 있어요."),
    separator(true, 1),
    textDisplay(tiers.length ? tiers.map(line).join("\n") : "아직 등록된 등급이 없어요. 관리자 페이지 → 등급에서 추가해 주세요."),
    separator(true, 1),
    textDisplay("할인은 웹사이트 계정의 현재 등급 하나를 기준으로 결제할 때 자동 적용돼요."),
    actionRow(button({ customId: cid(shopSlug, "tier_mine"), label: "내 등급 할인" })),
  ];
}

/** 「내 등급 할인」 — 지금 등급 · 할인 · 다음 등급까지 남은 충전 금액 (본인에게만) */
export function handleTierMine(shopSlug: string, discordId: string) {
  const shop = getShopBySlug(shopSlug);
  if (!shop) return errorPanel("상점을 찾을 수 없어요.");
  const user = getUserByDiscordId(shop.id, discordId);
  if (!user) return errorPanel("웹사이트 계정과 디스코드를 먼저 연동해 주세요. 연동하면 등급과 할인을 바로 볼 수 있어요.", "계정 연동 필요");
  const tiers = getStoreForRead()
    .tiers.filter((t) => t.shopId === shop.id)
    .sort((a, b) => a.minTotalCharged - b.minTotalCharged);
  const won = (n: number) => `₩${Math.max(0, Math.round(n)).toLocaleString("ko-KR")}`;
  const cur = resolveUserTier(shop.id, user);
  const next = tiers.find((t) => t.minTotalCharged > user.totalCharged && (!cur || t.minTotalCharged > cur.minTotalCharged));
  const lines = [
    `**지금 등급** ${cur ? (cur.discordRoleId ? `<@&${cur.discordRoleId}>` : cur.name) : "없음"}`,
    `**할인** ${cur && cur.discountPercent > 0 ? `모든 상품 ${cur.discountPercent}%` : "아직 없어요"}`,
    `**누적 충전** ${won(user.totalCharged)}`,
  ];
  const nextLine = next
    ? `다음 등급 ${next.discordRoleId ? `<@&${next.discordRoleId}>` : `**${next.name}**`} 까지 **${won(next.minTotalCharged - user.totalCharged)}** 남았어요\n-# 다음 등급이 되면 할인 ${next.discountPercent}%`
    : "가장 높은 등급이에요. 고마워요!";
  return v2Ephemeral([
    container([textDisplay("## 내 등급 할인"), separator(true, 1), textDisplay(lines.join("\n")), separator(true, 1), textDisplay(nextLine)], 0xfacc15),
  ]);
}

/** /역할혜택 — 등급 역할과 도스플랜 역할의 혜택을 DOES 전용 GIF 와 함께. 공개로 고르면 채널에 패널로 올린다 (관리자) */
export async function handleRolePerksCommand(shopSlug: string, roles: string[], permissions: string | undefined, channelId: string | undefined, pub: boolean) {
  const shop = getShopBySlug(shopSlug);
  if (!shop) return errorPanel("상점을 찾을 수 없어요.");
  const { loadPremiumKeys } = await import("@/lib/premium");
  const planRoles = (await loadPremiumKeys(shop.id).catch(() => null))?.roles;
  const plans = Object.values(PREMIUM_PLANS).map((p) => {
    const role = planRoles?.[p.id];
    const perks = p.perks.filter((x) => !(HIDDEN_TABS.has("dosmarket") && x.includes("도스마켓")));
    return `${role ? `<@&${role}>` : `**${p.name}**`} 월 ₩${p.price.toLocaleString("ko-KR")}\n${perks.map((x) => `- ${x}`).join("\n")}`;
  });
  const [title, intro, line, tiers, ...rest] = tierBenefitKids(shop.id, shop.slug);
  const body = [
    ...(shop.slug === MFA_SHOP_SLUG ? [mediaGallery([`${ASSET_ORIGIN}/brand/role-perks-3d.gif`])] : []),
    title,
    intro,
    line,
    tiers,
    separator(true, 1),
    textDisplay(`### 도스플랜 역할\n${plans.join("\n\n")}`),
    ...rest,
  ];
  const payload = { flags: MessageFlags.IS_COMPONENTS_V2, components: [container(body, 0xfacc15)], allowed_mentions: { parse: [] } };
  if (!pub) return v2Ephemeral([container(body, 0xfacc15)]);
  if (!isDiscordAdmin(getShopSettings(shop.id), roles, permissions)) return errorPanel("채널에 올리는 건 관리자만 할 수 있어요.", "권한 없음");
  if (!channelId) return errorPanel("채널에서 다시 써 주세요.");
  const posted = await postChannelMessage(channelId, payload, shop.id);
  return plainEphemeral(posted.ok ? "역할 혜택 패널을 올렸어요." : "패널을 올리지 못했어요. 봇이 이 채널에 글을 쓸 수 있는지 확인해 주세요.");
}

function cleanUrl(raw: string | undefined, fallback: string) {
  const v = (raw ?? "").trim();
  return /^https?:\/\/\S+$/i.test(v) ? v : fallback;
}

export async function handleTemplateCommand(
  shopSlug: string,
  roles: string[],
  permissions: string | undefined,
  opts: { kind?: string; link1?: string; link2?: string; channelId?: string },
) {
  const shop = getShopBySlug(shopSlug);
  if (!shop) return errorPanel("상점을 찾을 수 없어요.");
  if (!isDiscordAdmin(getShopSettings(shop.id), roles, permissions)) {
    return errorPanel("템플릿 패널은 관리자만 올릴 수 있어요.", "권한 없음");
  }
  const name = shop.name || "DOES";
  // DOES(MFA) 상점은 도스 주소와 도스 이용약관으로 (예전엔 벤딕스 이용약관으로 연결됐다)
  const isDoes = shop.slug === MFA_SHOP_SLUG;
  const home = isDoes ? MFA_SITE_ORIGIN : origin();

  const kids: unknown[] =
    opts.kind === "tiers"
      ? tierBenefitKids(shop.id, shop.slug)
      : opts.kind === "intro"
      ? [
          textDisplay(`## ${name} 업체 소개`),
          separator(true, 1),
          textDisplay(
            [
              "마인크래프트 계정 · 망토 · 디지털 상품을 판매하는 온라인 샵입니다.",
              "구매는 웹에서 진행하고, 결제 후 바로 지급돼요.",
            ].join("\n"),
          ),
          textDisplay(["> · 마인크래프트 계정 · 망토 판매", "> · 상품 자동 지급", "> · 디스코드 티켓 고객지원"].join("\n")),
          separator(true, 1),
          section({
            text: "누구나 안전하게\n상품을 구매할 수 있는 샵입니다.",
            accessory: button({ label: "사이트 바로가기", url: cleanUrl(opts.link1, home) }),
          }),
          separator(true, 1),
          textDisplay("-# Minecraft · Account · Cape"),
        ]
      : [
          ...(isDoes ? [mediaGallery([`${ASSET_ORIGIN}/brand/terms-3d.gif`])] : []),
          textDisplay(`## ${name} 이용약관`),
          separator(true, 1),
          section({
            text: "서비스 이용약관",
            accessory: button({ label: "바로가기", url: cleanUrl(opts.link1, `${home}/${isDoes ? "does-terms" : "terms"}`) }),
          }),
          separator(true, 1),
          section({
            text: "개인정보처리방침",
            accessory: button({ label: "바로가기", url: cleanUrl(opts.link2, `${home}/privacy`) }),
          }),
        ];

  if (!opts.channelId) return errorPanel("채널에서 다시 써 주세요.");
  const posted = await postChannelMessage(
    opts.channelId,
    // 등급혜택은 노란 띠 (예시 이미지와 같게) · 역할 멘션은 표시만 하고 알림은 보내지 않는다
    {
      flags: MessageFlags.IS_COMPONENTS_V2,
      components: [opts.kind === "tiers" ? container(kids, 0xfacc15) : container(kids)],
      allowed_mentions: { parse: [] },
    },
    shop.id,
  );
  if (!posted.ok) return errorPanel("템플릿을 올리지 못했어요. 봇이 이 채널에 글을 쓸 수 있는지 확인해 주세요.");
  return plainEphemeral("템플릿을 생성했습니다.");
}
