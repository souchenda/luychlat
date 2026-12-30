// Server only: tells an account's owner on Telegram that someone typed 10 wrong password-reset codes in 24 hours and
// that reset is paused (founder, 30/12/2026 — security audit; supabase/migrations/20270316000000_security_hardening.sql).
import type { Locale } from "@/lib/i18n/dictionaries"

import { logEvent } from "./events"
import { botDb, botKey, sendText, SIGNATURE, tr } from "./telegram-bot"

const UNREACHABLE = /blocked by the user|user is deactivated|chat not found/i

/** Claims the owners to tell (once a day each), sends, and releases the claim if no chat was reached. */
export async function flushResetLockAlerts() {
  const db = botDb()
  const { data, error } = await db.rpc("bot_reset_lock_alerts_pending", { p_key: botKey() })
  if (error) return void logEvent("warn", "auth", `Reset-lock alerts not read: ${error.message}`, { fold: true })
  const rows = (data as { user_id: string; chat_id: number; language: string | null }[] | null) ?? []
  if (rows.length === 0) return
  let reached = 0
  for (const r of rows) {
    const lang: Locale = r.language === "en" || r.language === "zh" ? r.language : "km"
    const sent = await sendText(r.chat_id, tr(lang, "bot.resetLocked") + SIGNATURE).catch((e: Error) => ({ ok: false, description: e.message }))
    if (sent.ok) reached++
    else if (!UNREACHABLE.test(String((sent as { description?: string }).description ?? ""))) {
      await db.rpc("bot_reset_lock_alert_release", { p_key: botKey(), p_user: r.user_id })
    }
  }
  // A dispatcher says how many chats really received it (CLAUDE.md — never a bare «sent»).
  logEvent(reached ? "info" : "warn", "auth", `Reset-lock alert delivered to ${reached}/${rows.length} owner chat(s)`, { fold: true })
}
