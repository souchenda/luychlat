import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

import { heldSince, isHeldRemindSlot } from "./bot/held"

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8")

/** Money audit, 31/12/2026: a held KHQR sale waited 13 days — asked once only. Now asked again, once a day. */
test("the reminder slots: 09:00, 12:00 and 18:00 Cambodia time only", () => {
  assert.ok(isHeldRemindSlot(9, 0) && isHeldRemindSlot(12, 0) && isHeldRemindSlot(18, 0))
  assert.ok(!isHeldRemindSlot(9, 1) && !isHeldRemindSlot(23, 0))
  assert.equal(heldSince("2026-12-18"), "18/12/2026")
})

test("claimed at most once a day per payment, given back when no chat was reached, never booked by the reminder", () => {
  const sql = read("supabase/migrations/20270321000000_held_remind.sql")
  assert.match(sql, /coalesce\(h\.reminded_at, h\.created_at\) < now\(\) - interval '20 hours'/)
  assert.match(sql, /h\.booked_at is null/)
  assert.match(sql, /for update skip locked/)
  assert.doesNotMatch(sql, /insert into public\.transactions|booked_at = now\(\)/)
  const bot = read("src/lib/server/held-bot.ts")
  assert.match(bot, /else await botDb\(\)\.rpc\("bot_held_remind_release"/)
  assert.match(bot, /`Held KHQR reminders: \$\{reached\} of \$\{due\.length\} reached the owner's chat`/)
  assert.match(read("src/lib/server/bot-dispatch.ts"), /await remindHeldTick\(hour, minute\)/)
})
