// Server only: «ព្រឹត្តិការណ៍ពិសេស» (founder, 2/12/2026 — lib/special-event.ts). A super admin's photo captioned /special in
// the bot's private chat becomes a branded poster previewed in «LCA Approval» — published only on ✅ / 🚀.
import { isSpecialCommand, parseSpecialCaption, specialQueuedText } from "@/lib/special-event"

import { logEvent } from "./events"
import { phnomPenhToday } from "./market-sync"
import { scheduleSpecial } from "./scheduled-posts"
import { botDb, botKey, sendText } from "./telegram-bot"

export { isSpecialCommand }

export async function handleSpecialPhoto(chatId: number, fromId: number | undefined, fileId: string, caption: string, messageId: number): Promise<void> {
  if (!fromId) return
  const { data: allowed } = await botDb().rpc("bot_is_super_admin_tg", { p_key: botKey(), p_actor: fromId })
  if (allowed !== true) {
    await sendText(chatId, "ពាក្យបញ្ជានេះសម្រាប់ Super Admin ប៉ុណ្ណោះ។")
    return
  }
  const parsed = parseSpecialCaption(caption)
  if (!parsed.ok) {
    await sendText(chatId, parsed.reason)
    return
  }
  const { kicker, title, subtitle, text } = parsed.event
  const day = phnomPenhToday().day
  const row = await scheduleSpecial(`special-${day}-${chatId}-${messageId}`, { day, file_id: fileId, kicker, title, subtitle, text })
  const cards = row?.previews?.length ?? 0
  logEvent(cards ? "info" : "warn", "scheduled-posts", `SPECIAL «${title}»: ${row ? `previewed to ${cards} chat(s)` : "NOT scheduled"}`)
  await sendText(chatId, row ? specialQueuedText(cards) : "⚠️ បង មិនអាចរៀបចំការផ្សាយនេះបានទេ — សូមសាកម្ដងទៀត។")
}
