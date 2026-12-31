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
  const remind = sql.slice(0, sql.indexOf("create or replace function public.bot_held_dismiss"))
  assert.doesNotMatch(remind, /insert into public\.transactions|booked_at = now\(\)/)
  const bot = read("src/lib/server/held-bot.ts")
  assert.match(bot, /else await botDb\(\)\.rpc\("bot_held_remind_release"/)
  assert.match(bot, /`Held KHQR reminders: \$\{reached\} of \$\{due\.length\} reached the owner's chat`/)
  assert.match(read("src/lib/server/bot-dispatch.ts"), /await remindHeldTick\(hour, minute\)/)
})

test("«✖ កត់រួចហើយ» closes a held sale without booking, so an old button can never book it twice (review, 31/12/2026)", async () => {
  const { heldDismissButton, heldDismissId, isHeldDismissCallback } = await import("./bot/held")
  const id = "0b7d5f1e-1111-4222-8333-944455556666"
  assert.deepEqual(heldDismissButton(id, "✖"), [{ text: "✖", callback_data: `hx:${id}` }])
  assert.ok(isHeldDismissCallback(`hx:${id}`) && !isHeldDismissCallback(`hk:${id}:0`))
  assert.equal(heldDismissId(`hx:${id}`), id)
  const sql = read("supabase/migrations/20270321000000_held_remind.sql")
  const dismiss = sql.slice(sql.indexOf("create or replace function public.bot_held_dismiss"))
  assert.match(dismiss, /if not public\.can_write_workspace\(h\.workspace_id\) then return/)
  assert.match(dismiss, /set booked_at = now\(\), dismissed_at = now\(\)/)
  assert.doesNotMatch(dismiss, /insert into public\.transactions/)
  assert.match(sql, /h\.created_at > now\(\) - interval '30 days'/) // no backlog of months
  assert.match(sql, /x\.archived_at is null and coalesce\(x\.kind::text, ''\) <> 'CREDIT_CARD'/) // today's wallets offered
  const hook = read("src/app/api/telegram/webhook/route.ts")
  assert.match(hook, /isHeldDismissCallback\(update\.callback_query\.data\)\) \{[\s\S]{0,200}handleHeldDismiss/)
})
