// Server only: the nightly report before midnight (founder, 19/10/2026) — at 23:30 Cambodia time (or as soon as the
// server is up inside 23:30–23:59), once a day, to «LCA Approval» (else the marketing chat, else the founder's chat):
// the server's health, today's new members and approvals. Counts only.
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

import { MORNING_BRIEFING, morningBriefingText, nightlyReportDay, nightlyReportText } from "@/lib/nightly-report"
import { dailyScorecard, parseRoadmap, summaryParts } from "@/lib/roadmap-scorecard"
import { checkActions, curate, paginate } from "@/lib/report-standard"
import { isSunday, searchConsoleLine } from "@/lib/search-console"
import { waitingCards } from "./waiting-cards"
import { logEvent } from "./events"
import { diskFreeGb, findIssues, takeSample } from "./health-watchdog"
import { phnomPenhToday } from "./market-sync"
import { searchConsoleWeek } from "./search-console"
import { botDb, botKey, tg } from "./telegram-bot"
import { claimDaily } from "@/lib/server/claim-daily"
import { opsDests } from "@/lib/server/ops-group"
import { founderFixes } from "@/lib/server/function-watch"

export async function nightlyReportTick() {
  const now = phnomPenhToday()
  await morningBriefingTick(now)
  const day = nightlyReportDay(now.day, now.hour, now.minute)
  if (!day) return
  const { data: claimed } = await claimDaily("nightly-report", day)
  if (claimed !== true) return
  await sendNightlyReport(day)
}

/** The one-off morning briefing to the founder's chat (MORNING_BRIEFING), once. */
async function morningBriefingTick(now: { day: string; hour: number; minute: number }) {
  const minute = now.hour * 60 + now.minute
  if (now.day !== MORNING_BRIEFING.day || minute < MORNING_BRIEFING.fromMinute || minute >= MORNING_BRIEFING.untilMinute) return
  const { data: claimed } = await claimDaily("morning-briefing", now.day)
  if (claimed !== true) return
  const sample = await takeSample()
  const text = morningBriefingText({ healthy: findIssues([sample]).length === 0, diskFreeGb: diskFreeGb() })
  let sent = 0
  for (const dest of await opsDests("reports")) if ((await tg("sendMessage", { ...dest, text })).ok) sent++
  logEvent(sent ? "info" : "warn", "nightly-report", `Morning briefing ${now.day} sent to ${sent} chat(s)`)
}

/** Builds and sends the card; the number of chats that received it is logged (never a silent «sent»). */
/** Builds and sends the card; the number of chats that received it is logged (never a silent «sent»). */
export async function sendNightlyReport(day: string): Promise<number> {
  const sample = await takeSample()
  const { data } = await botDb().rpc("bot_nightly_stats", { p_key: botKey(), p_day: day })
  const stats = (data as { new_users?: number; approvals?: number; by_approver?: { name?: string | null; count?: number }[] } | null) ?? {}
  // What only the founder can fix and is still broken (founder, 29/12/2026 — the Facebook token dead for 19 days while the
  // report said «Healthy»): 🟠 on the health line, and its step under 🎯.
  const fixes = founderFixes()
  const issues = [...findIssues([sample]), ...fixes.map((f) => f.label.split(" — ")[0])]
  const { data: prog } = await botDb().rpc("bot_member_progress", { p_key: botKey(), p_day: day })
  const p = prog as { members?: number; active_week?: number; not_started?: number; helped_today?: number; open_questions?: number } | null
  // The executive summary (founder, 21/10/2026 — lib/report-standard.ts): 3–5 highlights from ROADMAP.md items finished
  // today and the exact count of today's other commits, one health line, then only the founder's actions.
  const card = await taskScorecard(day)
  // Sunday: one line on last week in Google Search, once the founder has put the key on the server.
  const gsc = isSunday(day) ? await searchConsoleWeek(day) : null
  const text = nightlyReportText({
    day,
    healthy: issues.length === 0,
    issues,
    diskFreeGb: diskFreeGb(),
    diskPct: sample.disk_pct,
    ramPct: sample.ram_pct,
    ramTotalGb: sample.ram_total_gb,
    newUsers: Number(stats.new_users ?? 0),
    approvals: Number(stats.approvals ?? 0),
    staff: (stats.by_approver ?? []).map((p) => ({ name: p.name?.trim() || "—", count: Number(p.count ?? 0) })),
    dockerOk: sample.db_ms !== null,
    webhookOk: !sample.webhook_error,
    ...(p
      ? { progress: { members: Number(p.members ?? 0), activeWeek: Number(p.active_week ?? 0), notStarted: Number(p.not_started ?? 0), helpedToday: Number(p.helped_today ?? 0), openQuestions: Number(p.open_questions ?? 0) } }
      : {}),
    ...card,
    ...(fixes.length ? { actions: [...fixes.map((f) => f.action), ...(card.actions ?? [])] } : {}),
    ...(gsc ? { google: searchConsoleLine(day, gsc) } : {}),
  })
  const pages = paginate(text)
  let sent = 0
  // «LCA Ops» › 📊 when set (founder, 30/11/2026), else the founder's private chat — never «LCA Approval» (an approval
  // queue, founder 20/10/2026). A chat counts as reached only when every part arrived.
  for (const dest of await opsDests("reports")) {
    let all = true
    for (const page of pages) {
      const res = await tg("sendMessage", { ...dest, text: page, disable_web_page_preview: true })
      if (res.ok) continue
      all = false
      logEvent("error", "nightly-report", `Nightly report not delivered: ${res.description ?? "?"}`, { fold: true })
      break
    }
    if (all) sent++
  }
  logEvent(sent ? "info" : "warn", "nightly-report", `Nightly report ${day} (${pages.length} part(s)) sent to ${sent} chat(s)`)
  return sent
}

type Card = { highlights?: string[]; patches?: number; actions?: string[]; scheduled?: string[]; others?: { verify: number; external: number; engineering: number }; note?: string }

/** Today's highlights, other commits and the founder's actions; when they cannot be read, the report says so. */
async function taskScorecard(day: string): Promise<Card> {
  const file = path.join(process.cwd(), "ROADMAP.md")
  if (!existsSync(file)) {
    logEvent("warn", "nightly-report", "Daily summary: ROADMAP.md is not in the image", { fold: true })
    return { note: "⚠️ ROADMAP.md could not be read — highlights and actions missing" }
  }
  const { data, error } = await botDb().rpc("bot_deployed_hashes", { p_key: botKey(), p_day: day })
  if (error) {
    logEvent("warn", "nightly-report", `Daily summary: ${error.message}`, { fold: true })
    return { note: "⚠️ Today's deploys could not be read — highlights missing" }
  }
  const commits = (data as string[] | null) ?? []
  const parts = summaryParts(dailyScorecard(parseRoadmap(readFileSync(file, "utf8")), commits))
  // Never a card already decided (Task #452): a step on an approved card is the ⏳ list; on a published one, nothing.
  const { actions, scheduled } = checkActions(parts.founder, await waitingCards("nightly-report"))
  return { ...curate(parts.done, [], commits), actions, scheduled, others: parts.others }
}
