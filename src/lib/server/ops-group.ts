// Server only: «LCA Ops» (founder, 30/11/2026 — lib/ops-route.ts). /setopsgroup inside a private group: a super admin
// makes it the home of the system's messages; with Topics on, the bot opens one topic per kind. opsDests() is where every
// system message goes — the ops group when set, else the chats the caller used before (nothing is lost before setup).
import { type Dest, type OpsKind, OPS_TOPICS, opsDest, opsRouteOf, opsSetText, type OpsRoute } from "@/lib/ops-route"

import { founderChats } from "./admin-routes"
import { logEvent } from "./events"
import { botDb, botKey, sendText, tg } from "./telegram-bot"

let cache: { route: OpsRoute | null; at: number } | null = null

/** The ops group and its topics (read at most once a minute); null when not set or not readable. */
export async function opsRoute(): Promise<OpsRoute | null> {
  if (cache && Date.now() - cache.at < 60_000) return cache.route
  const { data, error } = await botDb().rpc("bot_ops_route", { p_key: botKey() })
  // A read failure keeps the last known route (never a system message lost to a blip); none yet → the fallback.
  if (error) return cache?.route ?? null
  cache = { route: opsRouteOf(data), at: Date.now() }
  return cache.route
}

/** Is this chat the ops group (never left by the «no pool linked» sweep). */
export const isOpsChat = async (chatId: number) => (await opsRoute())?.chatId === chatId

/** Where a system message of this kind goes; `fallback` is who received it before (default: the founder's chat). */
export async function opsDests(kind: OpsKind, fallback: () => Promise<number[]> = founderChats): Promise<Dest[]> {
  const route = await opsRoute()
  return opsDest(route, kind, route ? [] : await fallback())
}

/** /setopsgroup: a super admin only; opens the topics (reusing this group's when it was set before), saves, replies. */
export async function handleSetOpsGroup(chatId: number, fromId: number | undefined, title: string | undefined, forum: boolean): Promise<void> {
  if (!fromId) return
  const { data: allowed } = await botDb().rpc("bot_is_super_admin_tg", { p_key: botKey(), p_actor: fromId })
  if (allowed !== true) {
    await sendText(chatId, "ពាក្យបញ្ជានេះសម្រាប់ Super Admin ប៉ុណ្ណោះ។")
    return
  }
  cache = null
  const before = await opsRoute()
  const topics: Partial<Record<OpsKind, number>> = before?.chatId === chatId ? { ...before.topics } : {}
  if (forum) {
    for (const t of OPS_TOPICS) {
      if (topics[t.kind]) continue
      const r = await tg<{ message_thread_id: number }>("createForumTopic", { chat_id: chatId, name: t.name, icon_color: t.color })
      if (r.ok && r.result?.message_thread_id) topics[t.kind] = r.result.message_thread_id
      else logEvent("warn", "ops-group", `Topic «${t.kind}» not opened: ${r.description ?? "?"}`)
    }
  }
  const { error } = await botDb().rpc("bot_set_ops_chat", { p_key: botKey(), p_chat_id: chatId, p_actor: fromId, p_topics: topics })
  if (error) {
    logEvent("error", "ops-group", `Ops group not saved: ${error.message}`)
    await sendText(chatId, "មិនអាចរក្សាទុកបានទេ — សូមសាកម្ដងទៀត។")
    return
  }
  cache = null
  logEvent("info", "ops-group", `Ops group set: ${chatId}${title ? ` (${title})` : ""} · topics ${Object.keys(topics).join(", ") || "none"}`)
  await sendText(chatId, opsSetText(title || "LCA Ops", topics, forum))
  // A first message in each topic, so the founder sees where each kind lands.
  for (const t of OPS_TOPICS) {
    const thread = topics[t.kind]
    if (thread) await tg("sendMessage", { chat_id: chatId, message_thread_id: thread, text: `${t.name} — សារប្រភេទនេះនឹងមកទីនេះ។`, disable_notification: true }).catch(() => null)
  }
}
