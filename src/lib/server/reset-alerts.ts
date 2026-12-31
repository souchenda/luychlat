// Server only: tells an account's owner on Telegram that someone typed 10 wrong password-reset codes in 24 hours and
// that reset is paused (founder, 30/12/2026 — security audit; supabase/migrations/20270316000000_security_hardening.sql).
import type { Locale } from "@/lib/i18n/dictionaries"

import { logEvent } from "./events"
import { botDb, botKey, sendText, SIGNATURE, tg, tr } from "./telegram-bot"

const UNLOCK_PREFIX = "rl:"

/** The lock alert's «✅ គឺខ្ញុំ — ផ្ញើកូដថ្មី» button: `rl:` and the alert's 32-hex one-time key. */
export const isResetUnlockCallback = (data?: string) => typeof data === "string" && /^rl:[0-9a-f]{32}$/.test(data)

type Callback = { id: string; data?: string; message?: { message_id: number; chat: { id: number; type: string } } }

/** The owner's tap: in their private chat only; the database checks it is the account's linked chat. */
export async function handleResetUnlockCallback(cb: Callback) {
  const chat = cb.message?.chat
  if (!chat || chat.type !== "private" || !isResetUnlockCallback(cb.data)) return void tg("answerCallbackQuery", { callback_query_id: cb.id })
  const { data, error } = await botDb().rpc("bot_reset_unlock", { p_key: botKey(), p_chat_id: chat.id, p_token: cb.data!.slice(UNLOCK_PREFIX.length) })
  const r = (data as { status: string; code?: string; language?: string | null } | null) ?? { status: "gone" }
  const lang: Locale = r.language === "en" || r.language === "zh" ? r.language : "km"
  await tg("answerCallbackQuery", { callback_query_id: cb.id })
  // The button is used once — gone from the alert either way.
  await tg("editMessageReplyMarkup", { chat_id: chat.id, message_id: cb.message!.message_id, reply_markup: { inline_keyboard: [] } })
  if (error || r.status !== "ok" || !r.code) {
    if (error) logEvent("error", "auth", `Reset unlock failed: ${error.message}`)
    return void sendText(chat.id, tr(lang, "bot.resetUnlockGone") + SIGNATURE)
  }
  // As /api/auth/reset sends a code: HTML (the code in bold), never masked.
  const sent = await tg("sendMessage", { chat_id: chat.id, text: `${tr(lang, "bot.resetUnlocked")}\n\n${tr(lang, "bot.resetCode", { code: r.code })}`, parse_mode: "HTML" })
  logEvent(sent.ok ? "info" : "warn", "auth", `Reset lock lifted by the owner's chat; new code delivered to ${sent.ok ? 1 : 0}/1 chat`, { fold: true })
}

const UNREACHABLE = /blocked by the user|user is deactivated|chat not found/i

/** Claims the owners to tell (once a day each), sends, and releases the claim if no chat was reached. */
export async function flushResetLockAlerts() {
  const db = botDb()
  const { data, error } = await db.rpc("bot_reset_lock_alerts_pending", { p_key: botKey() })
  if (error) return void logEvent("warn", "auth", `Reset-lock alerts not read: ${error.message}`, { fold: true })
  const rows = (data as { user_id: string; chat_id: number; language: string | null; unlock_token: string | null }[] | null) ?? []
  if (rows.length === 0) return
  let reached = 0
  for (const r of rows) {
    const lang: Locale = r.language === "en" || r.language === "zh" ? r.language : "km"
    // «✅ គឺខ្ញុំ — ផ្ញើកូដថ្មី» (founder, 31/12/2026): only this chat — the one linked to the account — can lift the lock.
    const button = r.unlock_token
      ? { reply_markup: { inline_keyboard: [[{ text: tr(lang, "bot.resetUnlockButton"), callback_data: `${UNLOCK_PREFIX}${r.unlock_token}` }]] } }
      : {}
    const sent = await sendText(r.chat_id, tr(lang, "bot.resetLocked") + SIGNATURE, button).catch((e: Error) => ({ ok: false, description: e.message }))
    if (sent.ok) reached++
    else if (!UNREACHABLE.test(String((sent as { description?: string }).description ?? ""))) {
      await db.rpc("bot_reset_lock_alert_release", { p_key: botKey(), p_user: r.user_id })
    }
  }
  // A dispatcher says how many chats really received it (CLAUDE.md — never a bare «sent»).
  logEvent(reached ? "info" : "warn", "auth", `Reset-lock alert delivered to ${reached}/${rows.length} owner chat(s)`, { fold: true })
}
