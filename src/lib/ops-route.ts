/**
 * «LCA Ops» (founder, 30/11/2026 — «split the bot? it looks messy, hard to follow»): the system's messages to the founder
 * go to a private Telegram group with one topic per kind, set from inside it with /setopsgroup; his own money (payments,
 * bills) never goes to a group and stays in his private chat with the bot. Unset: the founder's chat, as before.
 * Pure: the server part is lib/server/ops-group.ts; the deploy and website cards read the same row (deploy/*.sh).
 */

export type OpsKind = "deploy" | "alerts" | "reports"

/** The topics the bot opens, in this order (their names as the founder reads them). */
export const OPS_TOPICS: { kind: OpsKind; name: string; color: number }[] = [
  { kind: "deploy", name: "🚀 Deploy និងគេហទំព័រ", color: 0x6fb9f0 },
  { kind: "alerts", name: "🩺 បញ្ហា និងសុខភាព Server", color: 0xff93b2 },
  { kind: "reports", name: "📊 របាយការណ៍", color: 0x8eee98 },
]

export type OpsRoute = { chatId: number; topics: Partial<Record<OpsKind, number>> }
export type Dest = { chat_id: number; message_thread_id?: number }

/** The row from public.bot_ops_route, checked: null unless a group (negative id) with whole-number topics. */
export function opsRouteOf(row: unknown): OpsRoute | null {
  if (!row || typeof row !== "object") return null
  const r = row as { chat_id?: unknown; topics?: unknown }
  const chatId = Number(r.chat_id)
  if (!Number.isSafeInteger(chatId) || chatId >= 0) return null
  const topics: Partial<Record<OpsKind, number>> = {}
  if (r.topics && typeof r.topics === "object") {
    for (const { kind } of OPS_TOPICS) {
      const id = Number((r.topics as Record<string, unknown>)[kind])
      if (Number.isSafeInteger(id) && id > 0) topics[kind] = id
    }
  }
  return { chatId, topics }
}

/** Where a message of this kind goes: the ops group (in its topic when there is one), else the fallback chats. */
export function opsDest(route: OpsRoute | null, kind: OpsKind, fallback: number[]): Dest[] {
  if (!route) return fallback.map((chat_id) => ({ chat_id }))
  const thread = route.topics[kind]
  return [thread ? { chat_id: route.chatId, message_thread_id: thread } : { chat_id: route.chatId }]
}

export const isSetOpsGroupCommand = (command: string) => /^\/setopsgroup(@\w+)?$/i.test(command)

/** The reply in the group once it is set. */
export function opsSetText(title: string, topics: Partial<Record<OpsKind, number>>, forum: boolean): string {
  const lines = [`✅ បង «${title}» ជាកន្លែងសារប្រព័ន្ធហើយ។`]
  if (forum && OPS_TOPICS.every((t) => topics[t.kind])) {
    lines.push("", "សារនីមួយៗទៅតាម Topic របស់វា៖", ...OPS_TOPICS.map((t) => `• ${t.name}`))
  } else if (forum) {
    lines.push("", "⚠️ ខ្ញុំបើក Topic មិនបាន — សូមឱ្យ bot ជា Admin ដែលមានសិទ្ធិ «Manage topics» ហើយផ្ញើ /setopsgroup ម្ដងទៀត។ ពេលនេះសារទៅ General សិន។")
  } else {
    lines.push("", "Group នេះមិនទាន់បើក Topics ទេ៖ សារទាំងអស់មកទីនេះជាមួយគ្នា។ បើចង់បំបែកតាមប្រភេទ៖ Group › Edit › Topics › បើក ហើយផ្ញើ /setopsgroup ម្ដងទៀត។")
  }
  lines.push("", "សារលុយរបស់បង (ប្រាក់ចូល វិក្កយបត្រ) នៅតែក្នុង chat ផ្ទាល់ខ្លួនជាមួយ bot — មិនដែលចូល Group ទេ។")
  return lines.join("\n")
}
