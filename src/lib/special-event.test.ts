import assert from "node:assert/strict"
import { test } from "node:test"

import { isSpecialCommand, parseSpecialCaption, SPECIAL_HELP, specialQueuedText } from "./special-event"

test("/special — also /special@bot — is the command; a slip's caption is not", () => {
  assert.ok(isSpecialCommand("/special ពិធីអាពាហ៍ពិពាហ៍ខ្មែរ"))
  assert.ok(isSpecialCommand("/special@luychlat_bot x"))
  assert.ok(isSpecialCommand("/special"))
  assert.ok(!isSpecialCommand("/specials"))
  assert.ok(!isSpecialCommand("ថ្លៃបាយ 5000"))
  assert.ok(!isSpecialCommand(undefined))
})

test("title, subtitle up to the blank line, then the post's text", () => {
  const r = parseSpecialCaption("/special ពិធីអាពាហ៍ពិពាហ៍ខ្មែរ\nជាបេតិកភណ្ឌវប្បធម៌អរូបី\nនៃមនុស្សជាតិ\n\nUNESCO បានចុះបញ្ជី…")
  assert.ok(r.ok)
  if (!r.ok) return
  assert.equal(r.event.title, "ពិធីអាពាហ៍ពិពាហ៍ខ្មែរ")
  assert.equal(r.event.kicker, null)
  assert.equal(r.event.subtitle, "ជាបេតិកភណ្ឌវប្បធម៌អរូបី នៃមនុស្សជាតិ")
  assert.equal(r.event.text, "UNESCO បានចុះបញ្ជី…")
})

test("a kicker before «|» on the title line — the gold label above the title", () => {
  const r = parseSpecialCaption("/special អបអរសាទរ ការចុះបញ្ជី | ពិធីអាពាហ៍ពិពាហ៍ខ្មែរ\nរង")
  assert.ok(r.ok && r.event.kicker === "អបអរសាទរ ការចុះបញ្ជី" && r.event.title === "ពិធីអាពាហ៍ពិពាហ៍ខ្មែរ")
  assert.ok(r.ok && r.event.text === "ពិធីអាពាហ៍ពិពាហ៍ខ្មែរ\nរង")
  const empty = parseSpecialCaption("/special  | ចំណងជើង")
  assert.ok(empty.ok && empty.event.kicker === null)
  const long = parseSpecialCaption(`/special ${"ក".repeat(41)} | x`)
  assert.ok(!long.ok && /ស្លាក/.test(long.reason))
  assert.deepEqual(parseSpecialCaption("/special អបអរសាទរ |"), { ok: false, reason: SPECIAL_HELP })
})

test("no text → the title and subtitle are the caption; no subtitle → null", () => {
  const a = parseSpecialCaption("/special ចំណងជើង\nរង")
  assert.ok(a.ok && a.event.text === "ចំណងជើង\nរង")
  const b = parseSpecialCaption("/special ចំណងជើង")
  assert.ok(b.ok && b.event.subtitle === null && b.event.text === "ចំណងជើង")
})

test("never a silent guess: no title → the help, too long → the reason", () => {
  assert.deepEqual(parseSpecialCaption("/special"), { ok: false, reason: SPECIAL_HELP })
  assert.deepEqual(parseSpecialCaption("/special   \nតែរង"), { ok: false, reason: SPECIAL_HELP })
  const long = parseSpecialCaption(`/special ${"ក".repeat(61)}`)
  assert.ok(!long.ok && /វែងពេក/.test(long.reason))
  const text = parseSpecialCaption(`/special x\n\n${"ក".repeat(801)}`)
  assert.ok(!text.ok && /អត្ថបទប្រកាសវែងពេក/.test(text.reason))
})

test("the answers address the founder as «បង», never «លោក», and say nothing goes out without ✅", () => {
  for (const t of [specialQueuedText(1), specialQueuedText(0), SPECIAL_HELP]) {
    assert.doesNotMatch(t, /លោក/)
    assert.match(t, /✅/)
  }
  assert.match(specialQueuedText(2), /^✅ បង /)
  assert.match(specialQueuedText(0), /មិនផ្សាយទេ/)
})
