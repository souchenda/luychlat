import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { test } from "node:test"

import {
  COOLDOWN_MS,
  evaluate,
  firing,
  hhmm,
  loud,
  mayRestart,
  rosterText,
  missedJobs,
  missedText,
  MAX_ALERTS_PER_HOUR,
  newState,
  notDelivered,
  openFounderActions,
  normalize,
  quietHour,
  ruleOf,
  schedulerState,
  STALL_MS,
  type WatchEvent,
} from "./function-watch"

const MIN = 60_000
// 6/11/2026 07:00 Cambodia = 00:00 UTC.
const T0 = Date.UTC(2026, 10, 6, 0, 0)
const ev = (min: number, level: WatchEvent["level"], source: string, message: string): WatchEvent => ({ at: T0 + min * MIN, level, source, message })

test("an error alerts at once; info and the machine watchdog never", () => {
  const s = newState()
  assert.equal(evaluate([ev(0, "info", "slips", "Slip read by Groq"), ev(0, "warn", "watchdog", "Alert: cpu")], T0, s).length, 0)
  const out = evaluate([ev(0, "error", "scheduled-posts", "post #35007 failed: Bad Request")], T0 + MIN, s)
  assert.equal(out.length, 1)
  assert.equal(out[0].kind, "alert")
  assert.match(out[0].text, /^🟡 បង មុខងារមួយមានបញ្ហា៖ ការផុសតាមម៉ោង/)
  assert.equal(out[0].loud, false)
  assert.match(out[0].text, /ម៉ោង 07:00/)
})

test("the 6/11 case: three slip photos not fetched in an hour alert; one does not", () => {
  const one = [ev(0, "warn", "slips", "Slip photo not fetched from Telegram: getFile failed")]
  assert.equal(firing(one, T0).length, 0)
  const three = [...one, ev(10, "warn", "slips", "Slip photo not fetched from Telegram: download timed out"), ev(40, "warn", "slips", "Slip not accepted (Gemini): not a bank receipt")]
  const f = firing(three, T0 + 41 * MIN)
  assert.equal(f.length, 1)
  assert.equal(f[0].rule.id, "slips")
  assert.equal(f[0].count, 3)
  // Out of the hour: no longer counted.
  assert.equal(firing(three, T0 + 75 * MIN).length, 0)
})

test("repeats of one error are one fault; it is not sent again within the cooldown, and recovers after 30 quiet minutes", () => {
  const s = newState()
  const a = [ev(0, "error", "market", "NBC fetch failed: HTTP 503")]
  assert.equal(evaluate(a, T0, s).length, 1)
  const b = [...a, ev(5, "error", "market", "NBC fetch failed: HTTP 504")]
  assert.equal(normalize(a[0].message), normalize(b[1].message))
  assert.equal(evaluate(b, T0 + 6 * MIN, s).length, 0)
  // Still happening after the cooldown: reminded once.
  const c = [...b, ev(31, "error", "market", "NBC fetch failed: HTTP 503")]
  const again = evaluate(c, T0 + 31 * MIN + COOLDOWN_MS / 30, s)
  assert.equal(again.filter((m) => m.kind === "alert").length, 1)
  // 30 minutes without a new one: «ល្អវិញ».
  const ok = evaluate(c, T0 + 62 * MIN, s)
  assert.deepEqual(ok.map((m) => m.kind), ["recovered"])
  assert.match(ok[0].text, /^🟢 បង អត្រាប្តូរប្រាក់ និងមាស ល្អវិញហើយ/)
})

test("the 30/11 case: once recovered, the same old events never re-open it — no «ល្អវិញ» every minute", () => {
  const s = newState()
  // Telegram unreachable 18:54–19:28: three KHQR confirmations not sent, all within the payments rule's hour.
  const evs = [0, 5, 10].map((m) => ev(m, "warn", "khqr", "KHQR group confirmation not sent: network"))
  assert.deepEqual(evaluate(evs, T0 + 11 * MIN, s).map((m) => m.kind), ["alert"])
  assert.deepEqual(evaluate(evs, T0 + 40 * MIN, s).map((m) => m.kind), ["recovered"])
  // Still inside the hour, nothing new: silence, minute after minute (it re-alerted and recovered each pass).
  for (let m = 41; m <= 72; m++) assert.deepEqual(evaluate(evs, T0 + m * MIN, s), [], `minute ${m}`)
  // New failures after the recovery (three again) are a new fault: told again.
  const more = [...evs, ...[75, 76, 77].map((m) => ev(m, "warn", "khqr", "KHQR group confirmation not sent: network"))]
  assert.deepEqual(evaluate(more, T0 + 77 * MIN, s).map((m) => m.kind), ["alert"])
})

test("never more than 6 alerts an hour — the rest in one line", () => {
  const s = newState()
  const many = Array.from({ length: 9 }, (_, i) => ev(0, "error", `src${i}`, "boom"))
  const out = evaluate(many, T0, s)
  assert.equal(out.filter((m) => m.kind === "alert").length, MAX_ALERTS_PER_HOUR)
  assert.equal(out.filter((m) => m.kind === "capped").length, 1)
  assert.match(out.at(-1)!.text, /មានបញ្ហា 3 ទៀត/)
})

test("ten warnings of any source in 30 minutes; ten security events", () => {
  const warns = Array.from({ length: 10 }, (_, i) => ev(i, "warn", "erp-sync", `retry ${i}`))
  assert.equal(firing(warns.slice(0, 9), T0 + 10 * MIN).length, 0)
  assert.equal(firing(warns, T0 + 10 * MIN).length, 1)
  assert.equal(ruleOf(ev(0, "security", "webhook", "bad secret"))?.id, "security")
  assert.equal(ruleOf(ev(0, "warn", "function-watch", "x")), null)
})

test("the scheduler's dead-man switch: stuck when a pass runs 10 minutes, stalled when none finished for 10", () => {
  assert.equal(schedulerState({ bootAt: T0, passStart: T0, passEnd: T0 + 1000 }, T0 + 5 * MIN), "ok")
  assert.equal(schedulerState({ bootAt: T0, passStart: T0 + MIN, passEnd: T0 }, T0 + MIN + STALL_MS + 1), "stuck")
  assert.equal(schedulerState({ bootAt: T0, passStart: null, passEnd: null }, T0 + STALL_MS + 1), "stalled")
  assert.equal(schedulerState({ bootAt: T0, passStart: null, passEnd: null }, T0 + 2 * MIN), "ok")
})

test("Cambodia time, 0-9 digits; quiet from 23:00 to 06:59", () => {
  assert.equal(hhmm(T0), "07:00")
  assert.equal(quietHour(T0 - MIN), true)
  assert.equal(quietHour(T0), false)
  assert.equal(quietHour(Date.UTC(2026, 10, 6, 16, 0)), true)
})

test("wired: every event feeds the watch; its own timer; the health body; the founder's chats with the count reached", () => {
  const events = readFileSync("src/lib/server/events.ts", "utf8")
  assert.match(events, /export function logEvent[\s\S]{0,200}noteEvent\(level, source, message\)\n\s+if \(!opts\.fold\)/)
  const dispatch = readFileSync("src/lib/server/bot-dispatch.ts", "utf8")
  assert.match(dispatch, /passStarted\(\)\n\s+try \{/)
  assert.match(dispatch, /finally \{\n\s+running = false\n\s+passEnded\(\)/)
  assert.match(dispatch, /setInterval\(ifActive\(\(\) => functionWatchTick\(\)\), 60_000\)/)
  const health = readFileSync("src/app/api/health/route.ts", "utf8")
  assert.match(health, /status: scheduler === "ok" \? "ok" : "degraded"/)
  const watch = readFileSync("src/lib/server/function-watch.ts", "utf8")
  assert.match(watch, /opsDests\("alerts"\)/) // «LCA Ops» › 🩺, else the founder's chat (30/11/2026)
  assert.match(watch, /maskNumbers\(text\)/)
  assert.match(watch, /→ \$\{reached\} chat\(s\)/)
})

test("the day's work: a job past its deadline with nothing logged alerts once; done, before the deadline, or after a deploy — never", () => {
  // Friday 6/11/2026.
  const at = (hm: string) => Date.parse(`2026-11-06T${hm}:00+07:00`)
  const boot = at("01:00")
  const seen = new Set<string>()
  assert.deepEqual(missedJobs([], at("05:49"), boot, seen).map((x) => x.id), [])
  assert.deepEqual(missedJobs([], at("05:51"), boot, seen).map((x) => x.id), ["prayer-times"])
  const prayed: WatchEvent = { at: at("05:30"), level: "info", source: "scheduled-posts", message: "ISLAMIC_MORNING 2026-11-06 published (auto) · Telegram 812 · Facebook —" }
  assert.deepEqual(missedJobs([prayed], at("05:51"), boot, seen).map((x) => x.id), [])
  // A deploy at 06:00: the feed is new, so nothing before its window is judged.
  assert.deepEqual(missedJobs([], at("10:50"), at("09:00"), seen).map((x) => x.id), [])
  // The bulletin: published, or held for lack of today's NBC rate — both are «done».
  const held: WatchEvent = { at: at("10:00"), level: "warn", source: "bulletin", message: "Bulletins held 2026-11-06: no NBC rate for today by 10:00 (latest 2026-11-05) — founder told in 1 chat(s)" }
  assert.ok(!missedJobs([prayed, held], at("10:50"), boot, seen).some((x) => x.id === "bulletin"))
  assert.ok(missedJobs([prayed], at("10:50"), boot, new Set()).some((x) => x.id === "bulletin"))
  // Saturday: no bulletin is expected.
  assert.ok(!missedJobs([], Date.parse("2026-11-07T10:50:00+07:00"), boot, seen).some((x) => x.id === "bulletin"))
  // The nightly report must have reached a chat.
  const none: WatchEvent = { at: at("23:30"), level: "warn", source: "nightly-report", message: "Nightly report 2026-11-06 (1 part(s)) sent to 0 chat(s)" }
  const one: WatchEvent = { ...none, level: "info", message: "Nightly report 2026-11-06 (1 part(s)) sent to 1 chat(s)" }
  assert.ok(missedJobs([prayed, held, none], at("23:46"), boot, seen).some((x) => x.id === "nightly-report"))
  assert.ok(!missedJobs([prayed, held, one], at("23:46"), boot, seen).some((x) => x.id === "nightly-report"))
  // Once reported, not again that day.
  seen.add("prayer-times|2026-11-06")
  assert.ok(!missedJobs([], at("12:00"), boot, seen).some((x) => x.id === "prayer-times"))
  assert.match(missedText(missedJobs([], at("12:00"), boot, new Set())[0]), /^🟡 បង ម៉ោងសឡាត 05:30 .*មិនទាន់ចេញទេ \(គួរចេញមុនម៉ោង 05:50\)/)
})

test("every silent failure path the 6/11 audit found now logs its reason", () => {
  const has = (p: string, re: RegExp) => assert.match(readFileSync(p, "utf8"), re, p)
  for (const p of ["account-bot", "loan-detail-bot", "loan-schedule-bot", "term-deposit-bot", "bill-bot"]) has(`src/lib/server/${p}.ts`, /telegramFile\(fileId, \(w\) => \(why = w\)\)[\s\S]{0,120}logEvent\("warn"/)
  has("src/lib/server/slip-bot.ts", /logEvent\("error", "slips", `Slip not proposed/)
  has("src/lib/server/bank-alert-bot.ts", /logEvent\("error", "bank-alert", `Bank alert not saved/)
  has("src/lib/server/bot-commands.ts", /Voice note not fetched from Telegram: HTTP/)
  has("src/lib/server/invoice-bot.ts", /Invoice not created/)
  has("src/app/api/soundbox/feed/route.ts", /SoundBox feed not read/)
  has("src/app/api/advisor/route.ts", /AI advisor \(our key\)/)
})

test("how loud: money coming in rings (🔴); everything else is silent (🟡)", () => {
  const s = newState()
  const pay = [0, 5, 10].map((m) => ev(m, "warn", "khqr", "AUTOBOK push rejected: bad signature"))
  const out = evaluate(pay, T0 + 11 * MIN, s)
  assert.equal(out.length, 1)
  assert.equal(out[0].loud, true)
  assert.match(out[0].text, /^🔴 បង មុខងារមួយមានបញ្ហា៖ ការទទួលប្រាក់ KHQR \/ AUTOBOK/)
  const [err] = firing([ev(0, "error", "soundbox", "boom")], T0)
  assert.equal(loud(err), true)
  const [other] = firing([ev(0, "error", "bills", "boom")], T0)
  assert.equal(loud(other), false)
})

test("the AI quota: five 429s in an hour from any feature are one fault, told early", () => {
  const hits = [ev(0, "warn", "slips", "Slip read: Gemini gemini-3.5-flash HTTP 429 · gemini-flash-latest HTTP 429"), ev(5, "warn", "voice", "Voice: HTTP 429"), ev(9, "warn", "scan", "HTTP 429"), ev(12, "warn", "ai", "RESOURCE_EXHAUSTED"), ev(20, "warn", "bills", "quota exceeded")]
  const f = firing(hits, T0 + 21 * MIN)
  assert.equal(f.length, 1)
  assert.equal(f[0].key, "ai-quota")
  const out = evaluate(hits, T0 + 21 * MIN, newState())
  assert.match(out[0].text, /AI \(Gemini\) ជិតអស់ quota/)
  assert.equal(out[0].loud, false)
})

test("self-repair first: twice an hour the app restarts itself; the third time the founder is told", () => {
  assert.equal(mayRestart([], T0), true)
  assert.equal(mayRestart([T0 - 10 * MIN], T0), true)
  assert.equal(mayRestart([T0 - 10 * MIN, T0 - 5 * MIN], T0), false)
  assert.equal(mayRestart([T0 - 70 * MIN, T0 - 65 * MIN], T0), true)
  assert.equal(STALL_MS, 15 * MIN)
  const watch = readFileSync("src/lib/server/function-watch.ts", "utf8")
  assert.match(watch, /if \(mayRestart\(h\.restarts, now\)\) \{[\s\S]{0,400}process\.exit\(1\)/)
  assert.match(watch, /send\(schedulerText\(s, since\), now, true\)/)
  // Not in the Docker build's context (docs/…, deploy/…, docker-compose.yml): checked where the file is (memory: docker-test-context).
  if (existsSync("docker-compose.yml")) assert.match(readFileSync("docker-compose.yml", "utf8"), /restart: unless-stopped/)
})

test("the admin roster: every change rings, emails masked by the database", () => {
  const text = rosterText([
    { change: "added", email: "so***@gmail.com", role: "super_admin", was: null },
    { change: "removed", email: "da***@gmail.com", role: null, was: "admin" },
    { change: "role", email: "ch***@gmail.com", role: "admin", was: "support" },
  ])
  assert.match(text, /^🔴 បង សិទ្ធិ Admin ត្រូវបានផ្លាស់ប្តូរ៖\n• បន្ថែម so\*\*\*@gmail\.com ជា super_admin\n• ដក da\*\*\*@gmail\.com \(admin\) ចេញ\n• ch\*\*\*@gmail\.com៖ support → admin/)
  const sql = readFileSync("supabase/migrations/20270295000000_admin_roster_watch.sql", "utf8")
  assert.match(sql, /perform public\.require_bot\(p_key\)/)
  assert.match(sql, /left\(u\.email::text, 2\) \|\| '\*\*\*'/)
  assert.match(sql, /alter table public\.admin_roster_seen enable row level security/)
  assert.doesNotMatch(sql, /public.app_settings/)
})

test("the Droplet repairs itself: certbot renew before the SSL warning, old images at 80% disk, a monthly restore test", { skip: !existsSync("deploy/landing-watch.sh") && "deploy/ is not in the Docker build" }, () => {
  const watch = readFileSync("deploy/landing-watch.sh", "utf8")
  assert.ok(watch.indexOf("certbot renew --quiet") < watch.indexOf("⚠️ វិញ្ញាបនបត្រ SSL ជិតផុតកំណត់"))
  assert.match(watch, /-ge 80 \] && flock -n \/tmp\/luysmart-deploy\.lock true[\s\S]{0,200}docker image prune -af --filter "until=72h"/)
  const backup = readFileSync("deploy/db-backup.sh", "utf8")
  assert.match(backup, /restore-test\)/)
  assert.match(backup, /\$\(date \+%d\)" = "01" \]; then sh "\$0" restore-test/)
  assert.match(backup, /docker rm -f "\$name"/)
  assert.doesNotMatch(backup.slice(backup.indexOf("restore_test()"), backup.indexOf("case \"${1:-}\"")), /DATABASE_URL/)
})

test("an error PAGE from a server in front of the database is a blip: told only at 3 in 15 min, never as raw HTML (6/11/2026)", async () => {
  const { readableReason } = await import("./function-watch")
  const html = 'Prayer push: phones not read — <!DOCTYPE html>\n<!--[if IE 7]> <html class="no-js ie6 oldie" lang="en-US">'
  assert.equal(ruleOf(ev(0, "error", "prayer", html))?.id, "upstream")
  assert.equal(ruleOf(ev(0, "error", "market", "NBC fetch failed: HTTP 503"))?.id, "error") // a plain HTTP error still alerts
  const s = newState()
  assert.equal(evaluate([ev(0, "error", "prayer", html)], T0 + MIN, s).length, 0)
  const three = [ev(0, "error", "prayer", html), ev(3, "error", "bills", "Bills not read — <html><body>502 Bad Gateway"), ev(6, "error", "prayer", html)]
  const out = evaluate(three, T0 + 7 * MIN, newState())
  assert.equal(out.length, 1)
  const text = out[0].text
  assert.doesNotMatch(text, /<!DOCTYPE|<html/i)
  assert.match(text, /Server ខាងក្រៅ \(Supabase\)/)
  assert.equal(readableReason(html), "Prayer push: phones not read — Server ខាងក្រៅឆ្លើយជាទំព័រកំហុស (មួយភ្លែត ហើយសាកម្តងទៀតដោយខ្លួនឯង)")
})

test("regression 14/11/2026: a job seen done is never «missed» later that day, after its line has left the 4-hour feed", () => {
  const at = (hm: string) => Date.parse(`2026-11-14T${hm}:00+07:00`)
  const boot = at("01:00")
  const settled = new Set<string>()
  const prayed: WatchEvent = { at: at("05:30"), level: "info", source: "scheduled-posts", message: "ISLAMIC_MORNING 2026-11-14 published (approved) · Telegram 114 · Facebook —" }
  // Seen while still in the feed — even before the deadline — it is settled…
  assert.deepEqual(missedJobs([prayed], at("05:31"), boot, settled).map((x) => x.id), [])
  assert.ok(settled.has("prayer-times|2026-11-14"))
  // …so at 10:16, the 05:30 line gone from the 4-hour feed, no false «missed» alarm.
  assert.ok(!missedJobs([], at("10:16"), boot, settled).some((x) => x.id === "prayer-times"))
  // A real miss still alerts: nothing seen by the deadline.
  assert.deepEqual(missedJobs([], at("05:51"), boot, new Set()).map((x) => x.id), ["prayer-times"])
})

test("regression 29/12/2026: a dead Facebook token is never «🟢 ល្អវិញ» by going quiet — the founder is told what to do until a post reaches the Page", () => {
  const at = (d: string, hm: string) => Date.parse(`2026-12-${d}T${hm}:00+07:00`)
  const dead = (d: string, hm: string): WatchEvent => ({ at: at(d, hm), level: "error", source: "routine", message: "Facebook morning post failed after 1 attempt(s): HTTP 400 · code 190: Error validating access token: The session has been invalidated because the user changed their password or Facebook has changed the session for security reasons." })
  const state = newState()
  // 10/12 07:03: the first failure → one 🔴 alert with the step to take.
  const first = evaluate([dead("10", "07:03")], at("10", "07:04"), state)
  assert.equal(first.length, 1)
  assert.equal(first[0].kind, "alert")
  assert.equal(first[0].loud, true)
  assert.match(first[0].text, /^🔴 បង Facebook Page ឈប់ផ្សាយ/)
  assert.match(first[0].text, /👉 បងត្រូវធ្វើ៖ បង្កើត token Facebook Page ថ្មី ហើយដាក់ FB_PAGE_ACCESS_TOKEN/)
  // 30 minutes of quiet (07:34 — what happened every day): no «🟢 ល្អវិញ».
  assert.deepEqual(evaluate([dead("10", "07:03")], at("10", "07:34"), state), [])
  assert.deepEqual(evaluate([], at("10", "12:00"), state), []) // the 4-hour feed empty: still open
  assert.equal(openFounderActions(state).length, 1)
  assert.ok(openFounderActions(state)[0].action.startsWith("បង្កើត token Facebook Page ថ្មី"))
  // 11/12 07:01: it fails again → reminded again (not a new «first» — the same open fault).
  const next = evaluate([dead("11", "07:01")], at("11", "07:02"), state)
  assert.equal(next.length, 1)
  assert.match(next[0].text, /👉 បងត្រូវធ្វើ៖/)
  // A post that missed the Page («Facebook —») is not a fix…
  const tgOnly: WatchEvent = { at: at("11", "08:00"), level: "info", source: "scheduled-posts", message: "MORNING 2026-12-11 published (founder) · Telegram 297 · Facebook —" }
  assert.deepEqual(evaluate([tgOnly], at("11", "08:01"), state), [])
  // …one that reached it is: «🟢 … ដំណើរការវិញហើយ», and the 23:30 report stops asking.
  const posted: WatchEvent = { ...tgOnly, at: at("11", "09:00"), message: "MORNING 2026-12-11 published (founder) · Telegram 298 · Facebook 1412894668565532_122114679111500901" }
  const fixed = evaluate([posted], at("11", "09:01"), state)
  assert.equal(fixed.length, 1)
  assert.equal(fixed[0].kind, "recovered")
  assert.match(fixed[0].text, /^🟢 បង Facebook Page ឈប់ផ្សាយ ដំណើរការវិញហើយ$/)
  assert.deepEqual(openFounderActions(state), [])
  // The 23:30 report carries it: 🟠 on the health line and the step under 🎯.
  const nightly = readFileSync("src/lib/server/nightly-report.ts", "utf8")
  assert.match(nightly, /const fixes = founderFixes\(\)/)
  assert.match(nightly, /actions: \[\.\.\.fixes\.map\(\(f\) => f\.action\)/)
})

test("regression (13/12/2026 «→ 0 chat(s)»): an alert that reached no chat is sent again next minute, not after the cooldown", () => {
  const s = newState()
  const fault = [ev(0, "error", "scheduled-posts", "post #35007 failed: Bad Request")]
  const out = evaluate(fault, T0 + MIN, s)
  assert.equal(out.length, 1)
  // Delivered: the cooldown holds it back.
  const held = newState()
  evaluate(fault, T0 + MIN, held)
  assert.equal(evaluate(fault, T0 + 2 * MIN, held).length, 0)
  // Reached 0 chats: the very next tick tries again.
  notDelivered(s, out[0])
  const again = evaluate(fault, T0 + 2 * MIN, s)
  assert.equal(again.length, 1)
  assert.equal(again[0].kind, "alert")
})

test("regression (review 30/12/2026): a 10-minute Telegram outage then recovery sends him one alert, never a capped message a minute", () => {
  const s = newState()
  const fault = (now: number) => [ev(0, "error", "scheduled-posts", "post #35007 failed: Bad Request"), ev(now - T0 - MIN, "error", "scheduled-posts", "post #35007 failed: Bad Request")]
  let delivered = 0
  for (let m = 1; m <= 40; m++) {
    const now = T0 + m * MIN
    for (const msg of evaluate(fault(now), now, s)) {
      if (msg.kind === "recovered") continue
      if (m <= 10) notDelivered(s, msg) // Telegram down: reached 0 chats
      else delivered += 1
    }
  }
  assert.ok(delivered <= 2, `delivered ${delivered}`)
  assert.ok(delivered >= 1)
})

test("a missed job that reached no chat is reported again; one that reached a chat is not", () => {
  const reported = new Set(["nightly-report|2026-11-06", "dev-eod|2026-11-06"])
  notDelivered(newState(), { kind: "capped", text: "" }, reported, "nightly-report|2026-11-06")
  assert.deepEqual([...reported], ["dev-eod|2026-11-06"])
})

test("wired: the function watch undoes an undelivered alert and missed job", () => {
  const p = "src/lib/server/function-watch.ts"
  if (!existsSync(p)) return
  const src = readFileSync(p, "utf8")
  assert.match(src, /if \(reached === 0\) notDelivered\(state, m\)/)
  assert.match(src, /if \(reached === 0\) notDelivered\(state, \{ kind: "capped", text: "" \}, reportedMissed, missedKey\)/)
})
