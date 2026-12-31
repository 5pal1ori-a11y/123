/**
 * /익명건의함 — 익명 건의만 받는 패널 (GIF, 받을 채널 지정). /건의함 — 익명 건의 · 컨텐츠 추천 패널.
 * 버튼을 누르면 입력 창이 뜨고, 보내면 사이트 관리자 알림과 관리자 로그 채널로 간다.
 * 익명 건의는 누가 썼는지 어디에도 남기지 않는다 (도배 방지용 시간 제한만 메모리에 잠깐 둔다).
 */
import {
  actionRow,
  button,
  cid,
  container,
  errorPanel,
  mediaGallery,
  MessageFlags,
  plainEphemeral,
  separator,
  showModal,
  textDisplay,
  textInput,
  TextInputStyle,
} from "@/lib/discord/components";
import { ASSET_ORIGIN } from "@/lib/domain";
import { postChannelMessage } from "@/lib/discord/rest";
import { isDiscordAdmin } from "@/lib/discord/handlers";
import { rateLimit } from "@/lib/rate-limit";
import { getShopBySlug, getShopSettings, persistAsync, updateShopSettings } from "@/lib/store";

export type SuggestKind = "anon" | "rec";
const KIND_LABEL: Record<SuggestKind, string> = { anon: "익명 건의", rec: "컨텐츠 추천" };

/** 관리자: 채널에 건의함 패널 올리기 */
export async function handleSuggestPanelCommand(shopSlug: string, roles: string[], permissions: string | undefined, channelId: string | undefined) {
  const shop = getShopBySlug(shopSlug);
  if (!shop) return errorPanel("상점을 찾을 수 없어요.");
  if (!isDiscordAdmin(getShopSettings(shop.id), roles, permissions)) return errorPanel("건의함 패널은 관리자만 올릴 수 있어요.", "권한 없음");
  if (!channelId) return errorPanel("채널에서 다시 써 주세요.");
  const posted = await postChannelMessage(
    channelId,
    {
      flags: MessageFlags.IS_COMPONENTS_V2,
      components: [
        container([
          textDisplay("## 건의함"),
          textDisplay("불편한 점이나 바라는 점, 보고 싶은 컨텐츠를 편하게 남겨 주세요."),
          separator(true, 1),
          textDisplay(
            [
              "**익명 건의** · 이름 없이 관리자에게만 전달돼요. 누가 썼는지 남기지 않아요.",
              "**컨텐츠 추천** · 이벤트, 상품, 서버 컨텐츠 아이디어를 추천해 주세요. 채택되면 연락드릴 수 있게 이름이 함께 전달돼요.",
            ].join("\n"),
          ),
          actionRow(
            button({ customId: cid(shop.slug, "sg_open", "anon"), label: "익명 건의" }),
            button({ customId: cid(shop.slug, "sg_open", "rec"), label: "컨텐츠 추천" }),
          ),
        ]),
      ],
      allowed_mentions: { parse: [] },
    },
    shop.id,
  );
  if (!posted.ok) return errorPanel("패널을 올리지 못했어요. 봇이 이 채널에 글을 쓸 수 있는지 확인해 주세요.");
  return plainEphemeral("건의함 패널을 올렸어요.");
}

/** 관리자: 익명 건의만 받는 패널 (GIF). 받을 채널을 고르면 앞으로 들어오는 건의를 그 채널에 올린다 */
export async function handleAnonPanelCommand(shopSlug: string, roles: string[], permissions: string | undefined, channelId: string | undefined, target: string | null) {
  const shop = getShopBySlug(shopSlug);
  if (!shop) return errorPanel("상점을 찾을 수 없어요.");
  const settings = getShopSettings(shop.id);
  if (!isDiscordAdmin(settings, roles, permissions)) return errorPanel("익명 건의함은 관리자만 올릴 수 있어요.", "권한 없음");
  if (!channelId) return errorPanel("채널에서 다시 써 주세요.");
  const posted = await postChannelMessage(
    channelId,
    {
      flags: MessageFlags.IS_COMPONENTS_V2,
      components: [
        container(
          [
            mediaGallery([`${ASSET_ORIGIN}/brand/promo-suggest.gif`]),
            textDisplay("## 익명 건의함\n불편한 점이나 바라는 점을 편하게 남겨 주세요."),
            separator(true, 1),
            textDisplay("누가 썼는지 관리자에게도 보이지 않아요.\n답변이 필요한 문의는 티켓으로 보내 주세요."),
            actionRow(button({ customId: cid(shop.slug, "sg_open", "anon"), label: "익명으로 건의하기" })),
          ],
          0x6a4ff0,
        ),
      ],
      allowed_mentions: { parse: [] },
    },
    shop.id,
  );
  if (!posted.ok) return errorPanel("패널을 올리지 못했어요. 봇이 이 채널에 글을 쓸 수 있는지 확인해 주세요.");
  if (target) {
    updateShopSettings(shop.id, { suggestChannelId: target });
    await persistAsync();
  }
  const to = target ?? settings.suggestChannelId ?? settings.discordAdminLogChannelId;
  return plainEphemeral(`익명 건의함을 올렸어요. 건의는 관리자 페이지 알림${to ? `과 <#${to}>` : ""}에 와요.`);
}

/** 버튼 → 입력 창 */
export function handleSuggestOpen(shopSlug: string, kind: string) {
  const k: SuggestKind = kind === "rec" ? "rec" : "anon";
  return showModal({
    customId: cid(shopSlug, "sg_modal", k),
    title: KIND_LABEL[k],
    inputs: [
      textInput({
        customId: "title",
        label: k === "rec" ? "추천 제목" : "건의 제목",
        placeholder: k === "rec" ? "예: 주말 망토 이벤트" : "예: 충전 확인이 늦어요",
        required: true,
        maxLength: 80,
      }),
      textInput({
        customId: "body",
        label: "내용",
        style: TextInputStyle.PARAGRAPH,
        placeholder: k === "rec" ? "어떤 컨텐츠인지, 왜 좋을지 적어 주세요" : "편하게 적어 주세요. 이름은 남지 않아요",
        required: true,
        minLength: 5,
        maxLength: 1500,
      }),
    ],
  });
}

/** 입력 창 제출 → 관리자 알림 · 로그 채널 */
export async function handleSuggestSubmit(shopSlug: string, kind: string, discordId: string, username: string, title: string, body: string) {
  const shop = getShopBySlug(shopSlug);
  if (!shop) return plainEphemeral("상점을 찾을 수 없어요.");
  const k: SuggestKind = kind === "rec" ? "rec" : "anon";
  if (!title.trim() || body.trim().length < 5) return plainEphemeral("제목과 내용을 적어 주세요.");
  // 도배 방지: 한 사람 2분에 한 번 · 하루 10번 (메모리에만, 익명 건의 작성자는 저장하지 않음)
  const a = rateLimit(`suggest:${shop.id}:${discordId}`, 1, 120_000);
  const b = rateLimit(`suggest-day:${shop.id}:${discordId}`, 10, 86_400_000);
  if (!a.ok || !b.ok) return plainEphemeral("조금 뒤에 다시 보내 주세요.");

  const who = k === "rec" ? `${username} (<@${discordId}>)` : "익명";
  const { pushAdminNotification } = await import("@/lib/store-ext");
  pushAdminNotification(shop.id, "suggestion", `${KIND_LABEL[k]}: ${title.slice(0, 80)}`, `${body.slice(0, 1500)}${k === "rec" ? `\n\n보낸 사람: ${username}` : ""}`, {
    kind: k,
    ...(k === "rec" ? { discordId } : {}),
  });
  await persistAsync();

  const s = getShopSettings(shop.id);
  const channelId = s.suggestChannelId ?? s.discordAdminLogChannelId;
  if (channelId) {
    await postChannelMessage(
      channelId,
      {
        flags: MessageFlags.IS_COMPONENTS_V2,
        components: [
          container(
            [
              textDisplay(`## ${KIND_LABEL[k]}`),
              textDisplay(`**${title.slice(0, 80)}**`),
              separator(true, 1),
              textDisplay(body.slice(0, 1500)),
              separator(true, 1),
              textDisplay(`-# 보낸 사람 ${who} · <t:${Math.floor(Date.now() / 1000)}:f>`),
            ],
            k === "rec" ? 0x22c55e : 0x7257e8,
          ),
        ],
        allowed_mentions: { parse: [] },
      },
      shop.id,
    ).catch(() => null);
  }
  return plainEphemeral(k === "rec" ? "추천을 보냈어요. 고마워요!" : "익명으로 건의를 보냈어요. 이름은 남지 않아요.");
}
