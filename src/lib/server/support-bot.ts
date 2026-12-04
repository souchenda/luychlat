// Server only: «ក្រុមជំនួយ អេប លុយឆ្លាត» — the support team bot (founder, 3/12/2026 — lib/support-bot.ts). The first-steps
// messages, the «💬 សួរក្រុមជំនួយ» questions, the tickets to the founder and the team's answers to the member.
// Every run logs how many chats it really reached (never a bare «sent»).
import { loginLabel } from "@/lib/auth-identifier"
import {
  firstStepsAction,
  firstStepsHour,
  firstStepsKeyboard,
  firstStepsText,
  helpPromptText,
  howToText,
  supportReplyText,
  ticketAlertText,
  ticketResultText,
  type BotLang,
  type FirstStage,
  type TicketResult,
} from "@/lib/support-bot"

import { founderChats } from "./admin-routes"
import { appUrl } from "./community-bulletin"
import { logEvent } from "./events"
import { phnomPenhToday } from "./market-sync"
import { botDb, botKey, sendText, tg } from "./telegram-bot"

const lang = (l: unknown): BotLang => (l === "en" ? "en" : "km")

/** Telegram's final answers for a private chat: the member blocked the bot, or the chat / account is gone. */
export const unreachable = (description: string | undefined) => /blocked by the user|user is deactivated|chat not found/i.test(description ?? "")

/** The members due a first-steps message now (09:00–19:59 only); a send that fails is released and tried again. */
export async function firstStepsTick(): Promise<void> {
  if (!firstStepsHour(phnomPenhToday().hour)) return
  const db = botDb()
  const { data, error } = await db.rpc("bot_first_steps_due", { p_key: botKey() })
  if (error) return void logEvent("error", "support-bot", `First steps not read: ${error.message}`, { fold: true })
  const rows = (data as { user_id: string; chat_id: number; language: string; display_name: string | null; stage: FirstStage }[] | null) ?? []
  if (rows.length === 0) return
  let reached = 0
  let blocked = 0
  for (const r of rows) {
    const l = lang(r.language)
    const res = await sendText(r.chat_id, firstStepsText(r.stage, r.display_name, l), { reply_markup: firstStepsKeyboard(l) }).catch(() => null)
    if (res?.ok) reached += 1
    // A member who blocked the bot (or deleted the chat) is not asked again; any other failure is tried on the next run.
    else if (unreachable(res?.description)) blocked += 1
    else await db.rpc("bot_first_steps_release", { p_key: botKey(), p_user_id: r.user_id, p_stage: r.stage })
  }
  logEvent(reached + blocked === rows.length ? "info" : "warn", "support-bot", `First steps: ${reached} of ${rows.length} member chat(s) reached${blocked ? `, ${blocked} blocked the bot (not retried)` : ""}`, { fold: true })
}

type Callback = { id: string; data?: string; message?: { message_id: number; chat: { id: number; type: string } } }

/** 🎙️ / 📸 → how it works; 💬 → the question prompt (a reply to it becomes a ticket). */
export async function handleFirstStepsCallback(cb: Callback, locale: string): Promise<void> {
  const action = firstStepsAction(cb.data)
  const chat = cb.message?.chat
  await tg("answerCallbackQuery", { callback_query_id: cb.id })
  if (!action || !chat || chat.type !== "private") return
  const l = lang(locale)
  if (action !== "help") return void (await sendText(chat.id, howToText(action, l)))
  const sent = await tg<{ message_id: number }>("sendMessage", {
    chat_id: chat.id,
    text: helpPromptText(l),
    reply_markup: { force_reply: true, input_field_placeholder: l === "en" ? "Your question…" : "សំណួររបស់បង…" },
  })
  if (sent.ok && sent.result) await botDb().rpc("bot_support_prompt", { p_key: botKey(), p_chat_id: chat.id, p_message_id: sent.result.message_id })
}

/** A reply to the question prompt → a ticket. False when the message isn't one (the bot handles it as usual). */
export async function handleSupportReply(chatId: number, replyTo: number, text: string, locale: string): Promise<boolean> {
  const { data, error } = await botDb().rpc("bot_support_from_reply", { p_key: botKey(), p_chat_id: chatId, p_message_id: replyTo, p_text: text })
  if (error) {
    logEvent("error", "support-bot", `Question not saved: ${error.message}`, { fold: true })
    // Never let a question fall through to the entry reader («កាហ្វេ 8000 មិនចូល» is no expense): say so and stop here.
    await sendText(chatId, lang(locale) === "en" ? "⚠️ Sorry, your question could not be saved — please try again in a minute." : "⚠️ សុំទោស សំណួររបស់បងមិនទាន់រក្សាទុកបានទេ — សូមសាកម្ដងទៀតក្នុងមួយនាទី។")
    return true
  }
  if (data !== "ok" && data !== "short" && data !== "limit") return false
  await sendText(chatId, ticketResultText(data as TicketResult, lang(locale)))
  // Straight to the founder, not a minute later.
  if (data === "ok") await flushSupport()
  return true
}

/** New tickets → the founder's private chat (a member's words never go to a group); answers → the member's chat. */
export async function flushSupport(): Promise<void> {
  const db = botDb()
  const { data: pending, error } = await db.rpc("bot_support_pending", { p_key: botKey() })
  if (error) logEvent("error", "support-bot", `Support tickets not read: ${error.message}`, { fold: true })
  const tickets = (pending as { id: string; category: string; message: string; via: string; display_name: string | null; email: string | null }[] | null) ?? []
  if (tickets.length) {
    const chats = await founderChats()
    const url = (await appUrl()) ?? "https://app.luychlat.com"
    for (const t of tickets) {
      const text = ticketAlertText({ name: t.display_name, account: loginLabel(t.email) || "", category: t.category, message: t.message, via: t.via === "bot" ? "bot" : "app", url })
      let reached = 0
      // Straight to Telegram (HTML): the founder reads the member's own words, unmasked, in his private chat only.
      for (const chat of chats) if ((await tg("sendMessage", { chat_id: chat, text, parse_mode: "HTML", disable_web_page_preview: true })).ok) reached += 1
      // Claimed by bot_support_pending; released when nobody was reached, so it is tried again.
      if (!reached) await db.rpc("bot_support_release", { p_key: botKey(), p_id: t.id, p_what: "ticket" })
      logEvent(reached ? "info" : "warn", "support-bot", `Support ticket to the founder: ${reached} chat(s) reached`, { fold: true })
    }
  }
  const { data: replies, error: replyError } = await db.rpc("bot_support_replies_pending", { p_key: botKey() })
  if (replyError) return void logEvent("error", "support-bot", `Support answers not read: ${replyError.message}`, { fold: true })
  for (const r of (replies as { id: string; chat_id: number; language: string; reply: string }[] | null) ?? []) {
    const res = await sendText(r.chat_id, supportReplyText(r.reply, lang(r.language))).catch(() => null)
    if (!res?.ok && !unreachable(res?.description)) await db.rpc("bot_support_release", { p_key: botKey(), p_id: r.id, p_what: "reply" })
    logEvent(res?.ok ? "info" : "warn", "support-bot", `Support answer to a member: ${res?.ok ? 1 : 0} chat reached`, { fold: true })
  }
}
