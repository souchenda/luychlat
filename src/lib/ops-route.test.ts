import assert from "node:assert/strict"
import { test } from "node:test"

import { isSetOpsGroupCommand, OPS_TOPICS, opsDest, opsRouteOf, opsSetText } from "./ops-route"

test("unset, every system message still reaches the founder's private chat (nothing is lost before /setopsgroup)", () => {
  assert.equal(opsRouteOf(null), null)
  assert.deepEqual(opsDest(null, "alerts", [111, 222]), [{ chat_id: 111 }, { chat_id: 222 }])
})

test("set: the ops group, each kind in its own topic", () => {
  const r = opsRouteOf({ chat_id: -100123, topics: { deploy: 2, alerts: 4, reports: 6 } })
  assert.deepEqual(opsDest(r, "deploy", [111]), [{ chat_id: -100123, message_thread_id: 2 }])
  assert.deepEqual(opsDest(r, "alerts", [111]), [{ chat_id: -100123, message_thread_id: 4 }])
  assert.deepEqual(opsDest(r, "reports", [111]), [{ chat_id: -100123, message_thread_id: 6 }])
  // A group without topics: its main chat.
  assert.deepEqual(opsDest(opsRouteOf({ chat_id: -100123, topics: {} }), "alerts", [111]), [{ chat_id: -100123 }])
})

test("only a group (negative id) and whole-number topics are accepted", () => {
  assert.equal(opsRouteOf({ chat_id: 555 }), null)
  assert.equal(opsRouteOf({ chat_id: "x" }), null)
  assert.deepEqual(opsRouteOf({ chat_id: -1, topics: { deploy: "7", alerts: -3, reports: 1.5, other: 9 } }), { chatId: -1, topics: { deploy: 7 } })
})

test("/setopsgroup, also as /setopsgroup@bot", () => {
  assert.ok(isSetOpsGroupCommand("/setopsgroup"))
  assert.ok(isSetOpsGroupCommand("/setopsgroup@luychlat_bot"))
  assert.ok(!isSetOpsGroupCommand("/setapprovalgroup"))
})

test("the reply addresses the founder as «បង», never «លោក», and promises money stays private", () => {
  const all = { deploy: 1, alerts: 2, reports: 3 }
  for (const t of [opsSetText("LCA Ops", all, true), opsSetText("LCA Ops", {}, true), opsSetText("LCA Ops", {}, false)]) {
    assert.match(t, /^✅ បង /)
    assert.doesNotMatch(t, /លោក/)
    assert.match(t, /មិនដែលចូល Group ទេ/)
  }
  for (const { name } of OPS_TOPICS) assert.ok(opsSetText("x", all, true).includes(name))
})

test("money never goes to the ops group: no payment, bill or SoundBox code routes through opsDests", async () => {
  const { readdirSync, readFileSync, statSync } = await import("node:fs")
  const { join } = await import("node:path")
  const files: string[] = []
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f)
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f)) files.push(p.split("\\").join("/"))
    }
  }
  walk("src")
  const money = /khqr|held-bot|biz-group|soundbox|payment|bank-alert|slip|bills|wallet|loan|order/i
  const users = files.filter((p) => readFileSync(p, "utf8").includes("opsDests("))
  assert.ok(users.length >= 8, `the system senders use it (${users.length})`)
  assert.deepEqual(users.filter((p) => money.test(p)), [])
})
