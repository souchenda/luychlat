/**
 * Function watch (founder, 6/11/2026 — «when something breaks nobody tells me; I only find out by hitting it»): the
 * server's machine health has had a watchdog since October (RAM, CPU, disk, database, webhook), but a FEATURE failing —
 * the bot unable to read a slip, a post that did not go out, a feed or a sync erroring — only reached the event log.
 * This module turns the event log into alerts to the founder's private chat, and tells when the scheduler itself has
 * stopped. Pure: the server part is lib/server/function-watch.ts.
 *
 *   1. Every «error» → an alert (once per source and message in 30 minutes).
 *   2. Repeated «warn» → an alert: the bot's slip reading 3 times in an hour, the payments feeds 3, any source 10 in 30 min.
 *   3. «security» bursts → 10 in 30 minutes.
 *   4. A fault that stays quiet for 30 minutes → one «🟢 ល្អវិញ» message.
 *   5. Never more than 6 alerts an hour (then one line saying the rest are in the log); never a figure (8+ digit runs masked
 *      by the caller), never at night with a sound.
 */

export type Level = "info" | "warn" | "error" | "security"
export type WatchEvent = { at: number; level: Level; source: string; message: string }

/**
 * `anySource`: one fault for every source (the AI quota is one quota, whichever feature hit it); `label`: its name.
 * `action` + `recoversOn`: a fault only the founder can fix (a dead token) — the alert says what to do, and it is over only
 * when the feature really works again (an event matching `recoversOn`), never because it went quiet.
 */
export type Rule = { id: string; level: Level; sources?: string[]; match?: RegExp; threshold: number; windowMin: number; anySource?: boolean; label?: string; action?: string; recoversOn?: RegExp }

/**
 * The Facebook Page token dead (founder, 29/12/2026 — «why did nobody tell me?»): from 10/12 every post missed the Page
 * («code 190 … the session has been invalidated because the user changed their password»), 19 times; each alert was
 * followed 30 minutes later by «🟢 ល្អវិញ» — the posts are a few a day, so «quiet» was never «fixed».
 */
export const FACEBOOK_TOKEN_DEAD = /code 190|Error validating access token|session has been invalidated|OAuthException/i
/** A post that really reached the Page: «… · Facebook 1412894668565532_1221…» (an id, not «Facebook —»). */
export const FACEBOOK_POSTED = /· Facebook \d/

/** An error page instead of an answer: HTML, or a gateway's own wording. */
export const UPSTREAM_PAGE = /<!DOCTYPE|<html|Bad Gateway|Gateway Time-?out|upstream connect error/i

/** The reason as the founder reads it: never raw HTML. */
export const readableReason = (message: string) =>
  UPSTREAM_PAGE.test(message) ? `${message.split(/\s—\s|<!DOCTYPE|<html/i)[0].trim()} — Server ខាងក្រៅឆ្លើយជាទំព័រកំហុស (មួយភ្លែត ហើយសាកម្តងទៀតដោយខ្លួនឯង)` : message.slice(0, 180)

/** Checked in order; an event counts for the first rule it matches only. */
export const RULES: Rule[] = [
  // Only the founder can fix it: a new Page token (Meta), put on the server — said plainly, and kept open until a post
  // reaches the Page again. One a day at most while it lasts (each failing post re-alerts after the cooldown).
  {
    id: "facebook-token",
    level: "error",
    match: FACEBOOK_TOKEN_DEAD,
    threshold: 1,
    windowMin: 24 * 60,
    anySource: true,
    label: "Facebook Page ឈប់ផ្សាយ — token របស់ Page ផុតសុពលភាព",
    action: "បង្កើត token Facebook Page ថ្មី ហើយដាក់ FB_PAGE_ACCESS_TOKEN តាម Droplet console",
    recoversOn: FACEBOOK_POSTED,
  },
  // A server in front of the database or an outside service answering with an error PAGE (HTML, «Bad Gateway») for a
  // moment — a blip, not a broken feature (founder, 6/11/2026: «Prayer push: phones not read — <!DOCTYPE html>»).
  // Told only when it keeps happening, across every feature; one blip retries on its own at the next pass.
  { id: "upstream", level: "error", match: UPSTREAM_PAGE, threshold: 3, windowMin: 15, anySource: true, label: "Server ខាងក្រៅ (Supabase) ឆ្លើយមិនទាន់ម្តងម្កាល" },
  { id: "error", level: "error", threshold: 1, windowMin: 30 },
  // The AI's quota (Gemini answers 429 / RESOURCE_EXHAUSTED): told while the backup reader still answers, not once
  // every reader is out (founder, 6/11/2026).
  { id: "ai-quota", level: "warn", match: /HTTP 429|RESOURCE_EXHAUSTED|quota/i, threshold: 5, windowMin: 60, anySource: true, label: "AI (Gemini) ជិតអស់ quota — ថ្ងៃនេះ AI អាចយឺត ឬឆ្លើយមិនបាន" },
  // The bot reading receipts: three failures in an hour is a broken feature, not one blurry photo.
  { id: "slips", level: "warn", sources: ["slips", "scan"], match: /not fetched|not accepted|timed out|no reader|without JSON|retry error|still no reader/i, threshold: 3, windowMin: 60 },
  // Money arriving (KHQR / AUTOBOK, bank alerts, the SoundBox): three in an hour.
  { id: "payments", level: "warn", sources: ["khqr", "soundbox", "payment-chime", "bank-alert"], threshold: 3, windowMin: 60 },
  { id: "security", level: "security", threshold: 10, windowMin: 30 },
  { id: "warn", level: "warn", threshold: 10, windowMin: 30 },
]

/** Sources that already alert on their own (the machine watchdog) or would loop (this watcher). */
export const IGNORED_SOURCES = ["watchdog", "function-watch"]

export const COOLDOWN_MS = 30 * 60_000
export const QUIET_TO_RECOVER_MS = 30 * 60_000
export const MAX_ALERTS_PER_HOUR = 6
/** The events kept in memory: the longest wait (the bulletin from 08:00 to its 10:45 deadline), with a margin. */
export const KEEP_MS = 4 * 60 * 60_000
export const KEEP_MAX = 20_000

/** What each source is, in the founder's words. Unknown sources show their technical name. */
export const SOURCE_KM: Record<string, string> = {
  slips: "Bot អានស្លីបធនាគារ",
  scan: "ការស្កេនស្លីបក្នុងអេប",
  khqr: "ការទទួលប្រាក់ KHQR / AUTOBOK",
  soundbox: "SoundBox",
  "payment-chime": "សំឡេងជូនដំណឹងពេលទទួលប្រាក់",
  "bank-alert": "សារជូនដំណឹងពីធនាគារ",
  "scheduled-posts": "ការផុសតាមម៉ោង",
  "daily-tip": "គន្លឹះប្រចាំថ្ងៃ",
  bulletin: "ព្រឹត្តិបត្រទីផ្សារ",
  market: "អត្រាប្តូរប្រាក់ និងមាស",
  nbc: "អត្រាប្តូរប្រាក់ NBC",
  "moc-fuel": "តម្លៃប្រេងឥន្ធនៈ",
  prayer: "ម៉ោងសឡាត",
  push: "ការជូនដំណឹងលើទូរសព្ទ",
  bills: "វិក្កយបត្រ និងការរំលឹក",
  loans: "កម្ចី",
  accounts: "គណនីធនាគារ",
  auth: "ការចូលគណនី",
  passkeys: "ការចូលដោយ Passkey",
  "bot-signup": "ការចុះឈ្មោះតាម Bot",
  bot: "Bot Telegram",
  dispatcher: "ម៉ាស៊ីនកំណត់ពេល (scheduler)",
  "erp-sync": "ការភ្ជាប់ DL Staff",
  "nightly-report": "របាយការណ៍ពេលយប់",
  "weekly-digest": "សេចក្តីសង្ខេបប្រចាំសប្តាហ៍",
  "holy-days": "ថ្ងៃសីល និងបុណ្យ",
  nasheed: "ណាស៊ីដ",
  "dua-audio": "សំឡេងឌុអា",
  orders: "ការកម្ម៉ង់ទុកមុន",
  "voice-alert": "សំឡេងជូនដំណឹង",
  "public-pay": "ទំព័របង់ប្រាក់ luychlat.com/pay",
}

export const sourceLabel = (source: string) => SOURCE_KM[source] ?? RULES.find((r) => r.id === source)?.label ?? source

/** The rule an event falls under, or null (info, ignored sources, a warn no rule asks about). */
export function ruleOf(e: WatchEvent): Rule | null {
  if (e.level === "info" || IGNORED_SOURCES.includes(e.source)) return null
  for (const r of RULES) {
    if (r.level !== e.level) continue
    if (r.sources && !r.sources.includes(e.source)) continue
    if (r.match && !r.match.test(e.message)) continue
    return r
  }
  return null
}

/** One fault: a rule for one source («error · slips»); an error is also keyed by its message, so two errors are two faults. */
export const faultKey = (r: Rule, e: WatchEvent) => (r.id === "error" ? `error|${e.source}|${normalize(e.message)}` : r.anySource ? r.id : `${r.id}|${e.source}`)

/**
 * How loud (founder, 6/11/2026 — «don't disturb me too much»): 🔴 rings — money coming in (KHQR / AUTOBOK, SoundBox,
 * bank alerts) is failing; 🟡 everything else arrives without a sound, to read when he has a moment. What the system
 * repairs itself is not sent at all (one line in the 23:59 report).
 */
export const PAYMENT_SOURCES = ["khqr", "soundbox", "payment-chime", "bank-alert"]
export const loud = (f: Pick<Fault, "rule" | "source">) => Boolean(f.rule.action) || f.rule.id === "payments" || (f.rule.id === "error" && PAYMENT_SOURCES.includes(f.source))

/** Ids, counts and times vary between repeats of the same error: «post #35007 failed» and «post #35008 failed» are one fault. */
export const normalize = (message: string) => message.replace(/\(×\d+ more in 10 min\)/, "").replace(/\d+/g, "#").trim().slice(0, 120)

export type Fault = { key: string; rule: Rule; source: string; count: number; last: WatchEvent }

/** The faults firing now: per key, the events in the rule's window, when there are at least its threshold. */
export function firing(events: WatchEvent[], now: number): Fault[] {
  const by = new Map<string, Fault>()
  for (const e of events) {
    const rule = ruleOf(e)
    if (!rule || now - e.at > rule.windowMin * 60_000) continue
    const key = faultKey(rule, e)
    const f = by.get(key)
    if (f) {
      f.count += 1
      if (e.at >= f.last.at) f.last = e
    } else by.set(key, { key, rule, source: e.source, count: 1, last: e })
  }
  return [...by.values()].filter((f) => f.count >= f.rule.threshold)
}

export type WatchState = { open: Map<string, { since: number; lastAlert: number; lastSeen: number; source: string; ruleId?: string }>; sent: number[] }
export const newState = (): WatchState => ({ open: new Map(), sent: [] })

export type Message = { kind: "alert" | "recovered" | "capped"; text: string; key?: string; loud?: boolean }

/**
 * An alert that reached no chat (Telegram down — function-watch «→ 0 chat(s)», 13/12/2026) is not «told» (founder,
 * 30/12/2026): its cooldown is undone, so the next tick sends it again (still within MAX_ALERTS_PER_HOUR). A missed job
 * that reached no one is taken off the day's «already reported» list for the same reason.
 */
export function notDelivered(state: WatchState, m: Message, reportedMissed?: Set<string>, missedKey?: string) {
  if (m.kind === "alert" && m.key) {
    const open = state.open.get(m.key)
    if (open) open.lastAlert = 0
    // Nothing reached him, so it does not use up the hour's allowance either: left in `sent`, a 10-minute Telegram outage
    // filled MAX_ALERTS_PER_HOUR with failed sends and the fault (lastAlert 0) then took the «capped» branch every minute —
    // 50 «មានបញ្ហា 1 ទៀត» messages once Telegram was back (independent review, 30/12/2026).
    state.sent.pop()
  }
  if (reportedMissed && missedKey) reportedMissed.delete(missedKey)
}

/** Cambodia time «07:00» for an instant. */
export const hhmm = (at: number) => {
  const d = new Date(at + 7 * 3_600_000)
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`
}

/** 23:00–06:59 Cambodia: a message arrives without a sound (the founder sleeps; it is still there in the morning). */
export const quietHour = (at: number) => {
  const h = new Date(at + 7 * 3_600_000).getUTCHours()
  return h >= 23 || h < 7
}

export function alertText(f: Fault): string {
  // Only the founder can fix it: what broke, since when, and the one step — not a technical reason to decode.
  if (f.rule.action)
    return [`🔴 បង ${f.rule.label}`, `បរាជ័យចុងក្រោយម៉ោង ${hhmm(f.last.at)} — នឹងនៅតែបរាជ័យ រហូតដល់បងជួសជុល`, `👉 បងត្រូវធ្វើ៖ ${f.rule.action}`].join("\n")
  const what = f.rule.id === "error" ? "មានកំហុស" : `បរាជ័យ ${f.count} ដងក្នុង ${f.rule.windowMin} នាទី`
  return [
    `${loud(f) ? "🔴" : "🟡"} បង មុខងារមួយមានបញ្ហា៖ ${f.rule.label ?? sourceLabel(f.source)}`,
    `${what} (ចុងក្រោយម៉ោង ${hhmm(f.last.at)})`,
    `មូលហេតុ៖ ${readableReason(f.last.message)}`,
    "លម្អិត៖ Admin › Super › មជ្ឈមណ្ឌលបញ្ជា › សន្តិសុខ",
  ].join("\n")
}

/** A founder-only fault really fixed (the feature worked again). */
export const fixedText = (label: string) => `🟢 បង ${label.split(" — ")[0]} ដំណើរការវិញហើយ`

/** What only the founder can fix and is still broken — for the 23:30 report (one short imperative each). */
export function openFounderActions(state: WatchState): { label: string; action: string }[] {
  return [...state.open.values()]
    .map((o) => RULES.find((r) => r.id === o.ruleId))
    .filter((r): r is Rule & { action: string } => Boolean(r?.action))
    .map((r) => ({ label: r.label ?? r.id, action: r.action }))
}

export const recoveredText = (source: string, since: number) => `🟢 បង ${sourceLabel(source)} ល្អវិញហើយ (បញ្ហាចាប់ពីម៉ោង ${hhmm(since)}, គ្មានថ្មីរយៈពេល 30 នាទី)`

export const cappedText = (n: number) => `🟡 បង មានបញ្ហា ${n} ទៀតក្នុងម៉ោងនេះ — មិនផ្ញើម្តងមួយៗទេ ដើម្បីកុំរំខាន។ មើលទាំងអស់នៅ Admin › Super › មជ្ឈមណ្ឌលបញ្ជា › សន្តិសុខ`

/**
 * One check: what to send now. Mutates `state` (open faults, the hour's sends). An open fault is alerted again only after
 * the cooldown and only while it keeps happening; it recovers once nothing new matched it for 30 minutes.
 */
export function evaluate(events: WatchEvent[], now: number, state: WatchState): Message[] {
  const out: Message[] = []
  state.sent = state.sent.filter((t) => now - t < 3_600_000)
  let capped = 0
  for (const f of firing(events, now)) {
    const open = state.open.get(f.key)
    // Already quiet for 30 minutes = over, even while its events are still inside a longer window (founder, 30/11/2026:
    // the payments rule counts an hour, so after the «🟢 ល្អវិញ» at 30 quiet minutes the same three events re-opened it
    // and «🟢 ល្អវិញ» / «មានបញ្ហា 1 ទៀត» reached him every minute for half an hour).
    if (!open && now - f.last.at >= QUIET_TO_RECOVER_MS && !f.rule.recoversOn) continue
    if (open) {
      open.lastSeen = Math.max(open.lastSeen, f.last.at)
      if (now - open.lastAlert < COOLDOWN_MS || f.last.at <= open.lastAlert) continue
    }
    if (state.sent.length >= MAX_ALERTS_PER_HOUR) {
      capped += 1
      if (!open) state.open.set(f.key, { since: f.last.at, lastAlert: now, lastSeen: f.last.at, source: f.source, ruleId: f.rule.id })
      continue
    }
    state.sent.push(now)
    if (open) open.lastAlert = now
    else state.open.set(f.key, { since: f.last.at, lastAlert: now, lastSeen: f.last.at, source: f.rule.anySource ? f.rule.id : f.source, ruleId: f.rule.id })
    out.push({ kind: "alert", key: f.key, text: alertText(f), loud: loud(f) })
  }
  if (capped) out.push({ kind: "capped", text: cappedText(capped) })
  // Still matched (below its threshold now)? Then it is not over: lastSeen follows every matching event.
  for (const e of events) {
    const rule = ruleOf(e)
    const open = rule && state.open.get(faultKey(rule, e))
    if (open) open.lastSeen = Math.max(open.lastSeen, e.at)
  }
  for (const [key, o] of state.open) {
    const rule = RULES.find((r) => r.id === o.ruleId)
    // Only the founder can fix it: over when the feature really worked again after it broke — never by going quiet.
    if (rule?.recoversOn) {
      if (!events.some((e) => e.at > o.lastSeen && rule.recoversOn!.test(e.message))) continue
      state.open.delete(key)
      out.push({ kind: "recovered", key, text: fixedText(rule.label ?? rule.id) })
      continue
    }
    if (now - o.lastSeen < QUIET_TO_RECOVER_MS) continue
    state.open.delete(key)
    out.push({ kind: "recovered", key, text: recoveredText(o.source, o.since) })
  }
  return out
}

/**
 * The day's work that must go out (founder, 6/11/2026 — «a missed job is a fault too»): by its deadline the job has logged
 * that it went out; nothing → one alert that day. Only checked when this process was already up before the job's
 * window opened (`upBy`) — the event feed is in memory, so a deploy in between must not cry wolf. Days: 0 = Sunday.
 */
export type Expect = { id: string; label: string; days?: number[]; upBy: string; deadline: string; source: string; done: (day: string) => RegExp }
const esc = (s: string) => s.replace(/[-]/g, "\\-")
export const EXPECTS: Expect[] = [
  // 05:30 prayer times (auto-published, every day).
  { id: "prayer-times", label: "ម៉ោងសឡាត 05:30 ក្នុង @LuyChlatIslamic", upBy: "05:25", deadline: "05:50", source: "scheduled-posts", done: (d) => new RegExp(`^ISLAMIC_MORNING ${esc(d)} published \\(`) },
  // The market bulletin on a weekday: published, or held (no NBC rate by 10:00 — the founder is told by that path).
  {
    id: "bulletin",
    label: "ព្រឹត្តិបត្រទីផ្សារ (អត្រា NBC មាស ប្រេង)",
    days: [1, 2, 3, 4, 5],
    upBy: "07:55",
    deadline: "10:45",
    source: "*",
    done: (d) => new RegExp(`^(BULLETIN ${esc(d)} published \\(|Bulletins held ${esc(d)})`),
  },
  // The 23:30 nightly report, really received by a chat.
  { id: "nightly-report", label: "របាយការណ៍ពេលយប់ 23:30", upBy: "23:25", deadline: "23:45", source: "nightly-report", done: (d) => new RegExp(`^Nightly report ${esc(d)} \\(\\d+ part\\(s\\)\\) sent to [1-9]`) },
]

const minutesOf = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5))
/** Cambodia day «2026-11-06», weekday and minute of the day for an instant. */
export function cambodiaClock(at: number) {
  const d = new Date(at + 7 * 3_600_000)
  return { day: d.toISOString().slice(0, 10), weekday: d.getUTCDay(), minute: d.getUTCHours() * 60 + d.getUTCMinutes() }
}
/** Cambodia «HH:MM» of `day` as an instant. */
const instantOf = (day: string, hm: string) => Date.parse(`${day}T${hm}:00+07:00`)

/**
 * The jobs past their deadline today with no «done» line; `settled` (id|day) holds each job once it is decided that day —
 * alerted, or seen done. Seen done is settled for good (founder, 14/11/2026: the 05:30 prayer times went out every day,
 * yet «Missed job prayer-times» reached him 7 times in a week — the feed keeps 4 hours (KEEP_MS), so by 09:30 the 05:30
 * line was gone and the next check thought it missed).
 */
export function missedJobs(events: WatchEvent[], now: number, bootAt: number, settled: Set<string>): Expect[] {
  const c = cambodiaClock(now)
  return EXPECTS.filter((x) => {
    if (x.days && !x.days.includes(c.weekday)) return false
    if (settled.has(`${x.id}|${c.day}`)) return false
    const re = x.done(c.day)
    if (events.some((e) => (x.source === "*" || e.source === x.source) && re.test(e.message))) {
      settled.add(`${x.id}|${c.day}`)
      return false
    }
    if (c.minute < minutesOf(x.deadline)) return false
    return bootAt <= instantOf(c.day, x.upBy)
  })
}

export const missedText = (x: Expect) => `🟡 បង ${x.label} មិនទាន់ចេញទេ (គួរចេញមុនម៉ោង ${x.deadline})។ ខ្ញុំត្រូវពិនិត្យ — មើលលម្អិតនៅ Admin › Super › មជ្ឈមណ្ឌលបញ្ជា › សន្តិសុខ`

/**
 * The scheduler's own heartbeat (the dead-man switch): every minute it runs a pass; the watcher itself runs inside the
 * same process, so «stuck» (a pass running for 10 minutes — one step hangs and blocks every post, reminder and alert after
 * it) and «stalled» (no pass finished for 10 minutes) are reported by /api/health too, where UptimeRobot sees them from
 * outside.
 */
export const STALL_MS = 15 * 60_000
export type Heartbeat = { bootAt: number; passStart: number | null; passEnd: number | null }
export function schedulerState(hb: Heartbeat, now: number): "ok" | "stuck" | "stalled" {
  if (hb.passStart != null && (hb.passEnd == null || hb.passStart > hb.passEnd) && now - hb.passStart > STALL_MS) return "stuck"
  if (now - (hb.passEnd ?? hb.bootAt) > STALL_MS) return "stalled"
  return "ok"
}

export const schedulerText = (state: "stuck" | "stalled", since: number) =>
  state === "stuck"
    ? `🔴 បង ម៉ាស៊ីនកំណត់ពេល (scheduler) គាំងតាំងពីម៉ោង ${hhmm(since)} ហើយការ restart ដោយខ្លួនឯង 2 ដងមិនជួយ — ការផុស ការរំលឹក និងសារជូនដំណឹងកំពុងរង់ចាំ។ ខ្ញុំត្រូវពិនិត្យភ្លាម។`
    : `🔴 បង ម៉ាស៊ីនកំណត់ពេល (scheduler) ឈប់ដើរតាំងពីម៉ោង ${hhmm(since)} ហើយការ restart ដោយខ្លួនឯង 2 ដងមិនជួយ — ការផុស និងការរំលឹកមិនចេញទេ។`

/**
 * Self-repair first (founder, 6/11/2026): a stuck or stalled scheduler restarts the app by itself (Docker brings it back
 * in seconds) — at most twice an hour; only when that did not help is the founder told. `restarts`: the self-restarts'
 * times (they survive the restart in a file).
 */
export const MAX_SELF_RESTARTS = 2
export const mayRestart = (restarts: number[], now: number) => restarts.filter((t) => now - t < 3_600_000).length < MAX_SELF_RESTARTS

/** The admin roster changed (lib/server/function-watch.ts reads it from the database every 10 minutes). */
export type RosterChange = { change: "added" | "removed" | "role"; email: string | null; role: string | null; was: string | null }
export function rosterText(changes: RosterChange[]): string {
  const line = (c: RosterChange) =>
    c.change === "added" ? `• បន្ថែម ${c.email ?? "?"} ជា ${c.role}` : c.change === "removed" ? `• ដក ${c.email ?? "?"} (${c.was}) ចេញ` : `• ${c.email ?? "?"}៖ ${c.was} → ${c.role}`
  return ["🔴 បង សិទ្ធិ Admin ត្រូវបានផ្លាស់ប្តូរ៖", ...changes.map(line), "បើមិនមែនបងធ្វើទេ សូមប្រាប់ខ្ញុំភ្លាម — Admin › Super"].join("\n")
}
export const schedulerOkText = "🟢 បង ម៉ាស៊ីនកំណត់ពេល (scheduler) ដើរវិញហើយ។"
