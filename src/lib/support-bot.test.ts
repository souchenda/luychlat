import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import {
  APP_NOTE,
  firstStepsAction,
  firstStepsHour,
  firstStepsKeyboard,
  firstStepsText,
  greetName,
  helpPromptText,
  howToText,
  isFirstStepsCallback,
  SUPPORT_SIGN,
  supportReplyText,
  ticketAlertText,
  ticketResultText,
} from "./support-bot"

const read = (p: string) => readFileSync(p, "utf8")

test("the support team says who it is — the team, never the founder in person — and never «លោក»", () => {
  for (const stage of [1, 3] as const) {
    const km = firstStepsText(stage, "សុខា", "km")
    assert.match(km, /ក្រុមជំនួយ អេប លុយឆ្លាត/)
    assert.doesNotMatch(km, /លោក|កម្មវិធី|អែប|&/)
    assert.match(firstStepsText(stage, "Sokha", "en"), /App Luy Chlat support team/)
  }
  assert.match(firstStepsText(1, "សុខា", "km"), /^👋 សួស្តី សុខា!/)
  assert.ok(firstStepsText(1, null, "km").includes(SUPPORT_SIGN.km))
})

test("a masked or empty name is no name: «បង» / «there»", () => {
  assert.equal(greetName("•••222", "km"), "បង")
  assert.equal(greetName("  ", "en"), "there")
  assert.equal(greetName(" Dara ", "km"), "Dara")
})

test("never a balance or a money total in the team's words — only an example of how to type", () => {
  for (const t of [firstStepsText(1, "x", "km"), firstStepsText(3, "x", "km"), howToText("voice", "km"), howToText("photo", "km"), APP_NOTE.message]) {
    assert.doesNotMatch(t, /សមតុល្យ|សរុប|balance/i)
    assert.doesNotMatch(t, /[០-៩]/, "0-9 digits only (Task #440)")
  }
})

test("buttons: never more than two in a row, callback data under 64 bytes, parsed back", () => {
  for (const lang of ["km", "en"] as const) {
    const kb = firstStepsKeyboard(lang).inline_keyboard
    assert.ok(kb.every((row) => row.length <= 2))
    for (const b of kb.flat()) {
      assert.ok(Buffer.byteLength(b.callback_data) < 64)
      assert.ok(isFirstStepsCallback(b.callback_data))
      assert.ok(firstStepsAction(b.callback_data))
    }
  }
  assert.equal(firstStepsAction("fs:nope"), null)
  assert.equal(firstStepsAction("tip:x"), null)
  assert.ok(!isFirstStepsCallback(undefined))
})

test("quiet hours: the team writes only 09:00–19:59 Cambodia time", () => {
  assert.ok(!firstStepsHour(8))
  assert.ok(firstStepsHour(9))
  assert.ok(firstStepsHour(19))
  assert.ok(!firstStepsHour(20))
  assert.ok(!firstStepsHour(23))
})

test("the question prompt, the results and the answer read naturally in both languages", () => {
  assert.match(helpPromptText("km"), /ចុច Reply លើសារនេះ/)
  assert.match(ticketResultText("ok", "km"), /^✅/)
  assert.match(ticketResultText("short", "en"), /at least 5/)
  assert.match(supportReplyText(" ចុច ➕ ", "km"), /^💬 ក្រុមជំនួយ អេប លុយឆ្លាត បានឆ្លើយតប៖\n\nចុច ➕$/)
})

test("the founder's ticket card escapes the member's words (HTML) and says where to answer", () => {
  const t = ticketAlertText({ name: "<b>x", account: "012 345 678", category: "OTHER", message: "a < b & c", via: "bot", url: "https://app.luychlat.com" })
  assert.match(t, /&lt;b&gt;x/)
  assert.match(t, /a &lt; b &amp; c/)
  assert.match(t, /ពី Bot/)
  assert.match(t, /https:\/\/app\.luychlat\.com\/admin$/)
  assert.match(ticketAlertText({ name: null, account: "a@b.c", category: "BUG", message: "x", via: "app", url: "u" }), /^🆘 <b>សំណួរថ្មីពីសមាជិក<\/b> · បញ្ហាអេប · ពីអេប\na@b\.c\n/)
})

test("wiring: a member's question reaches the founder's private chat only, never a group; first steps never at night", () => {
  const server = read("src/lib/server/support-bot.ts")
  assert.match(server, /founderChats\(\)/)
  assert.doesNotMatch(server, /opsDests|reviewChats|approval/i)
  assert.match(server, /if \(!firstStepsHour\(phnomPenhToday\(\)\.hour\)\) return/)
  // A failed send is released and tried again — a missed window is caught up, never skipped.
  assert.match(server, /bot_first_steps_release/)
  const dispatch = read("src/lib/server/bot-dispatch.ts")
  assert.match(dispatch, /await flushSupport\(\)/)
  assert.match(dispatch, /await firstStepsTick\(\)/)
})

test("the database: legacy per-user bot sends removed, staff never nudged, each stage once", () => {
  const sql = read("supabase/migrations/20270314000000_support_bot.sql")
  const code = sql.replace(/--.*$/gm, "")
  assert.doesNotMatch(code, /telegram_settings|net\.http_post/)
  assert.match(code, /not public\.is_staff_user\(u\.id\)/)
  assert.match(code, /primary key \(user_id, stage\)/)
  assert.match(code, /on conflict do nothing/)
})

test("the 🔔 note in the app and in the migration say the same words", () => {
  assert.ok(read("supabase/migrations/20270314000000_support_bot.sql").includes(APP_NOTE.message))
})

test("support staff can still answer: admin_update_ticket keeps require_staff (20261102000000_staff_roles) — the reviewer's catch", () => {
  const sql = read("supabase/migrations/20270314000000_support_bot.sql")
  const fn = sql.slice(sql.indexOf("function public.admin_update_ticket"))
  assert.match(fn.slice(0, fn.indexOf("$$;")), /perform public\.require_staff\(\);/)
  assert.doesNotMatch(sql.replace(/--.*$/gm, ""), /require_admin\(\)/)
})

test("each ticket and answer is claimed before it is sent (never twice), and released only when nobody was reached", () => {
  const sql = read("supabase/migrations/20270314000000_support_bot.sql")
  assert.match(sql, /update public\.support_tickets s set notified_at = now\(\)/)
  assert.match(sql, /update public\.support_tickets s set reply_sent_at = now\(\)/)
  assert.match(sql, /skip locked/)
  const server = read("src/lib/server/support-bot.ts")
  assert.match(server, /if \(!reached\) await db\.rpc\("bot_support_release"/)
})

test("debts and bills count as a start; a member who blocked the bot is not retried", async () => {
  assert.match(read("supabase/migrations/20270314000000_support_bot.sql"), /public\.debts d[\s\S]*public\.recurring_bills b/)
  const server = read("src/lib/server/support-bot.ts")
  assert.match(server, /blocked by the user\|user is deactivated\|chat not found/)
  // A database error never lets a question fall through to the entry reader.
  assert.match(server, /Question not saved[\s\S]{0,400}return true/)
})
