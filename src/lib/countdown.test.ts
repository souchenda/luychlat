import assert from "node:assert/strict"
import { test } from "node:test"

import { activeCountdown, cambodiaMidnight, pad2, remaining } from "./countdown"

const at = (iso: string) => Date.parse(iso) // ISO with +07:00

test("31 December from 00:00 Cambodia time counts to midnight; the year that begins is the next one", () => {
  const c = activeCountdown(at("2026-12-31T15:26:21+07:00"))
  assert.equal(c?.key, "new_year")
  assert.equal(c?.year, 2027)
  assert.equal(c?.target, at("2027-01-01T00:00:00+07:00"))
  const r = remaining(at("2026-12-31T15:26:21+07:00"), c!.target)
  assert.deepEqual([r.days, r.hours, r.minutes, r.seconds, r.done], [0, 8, 33, 39, false])
})

test("Cambodia's day, never the device's: 30 December 23:00 UTC is already 31 December in Phnom Penh", () => {
  assert.equal(activeCountdown(Date.parse("2026-12-30T17:00:00Z"))?.key, "new_year") // 00:00 on 31/12 in Cambodia
  assert.equal(activeCountdown(Date.parse("2026-12-30T16:59:59Z")), null) // 23:59:59 on 30/12 in Cambodia
})

test("at midnight it is over — 1 January shows no countdown (the New Year wish takes over)", () => {
  assert.equal(activeCountdown(at("2027-01-01T00:00:00+07:00")), null)
  const r = remaining(at("2027-01-01T00:00:05+07:00"), cambodiaMidnight(2027, 1, 1))
  assert.equal(r.done, true)
  assert.deepEqual([r.days, r.hours, r.minutes, r.seconds], [0, 0, 0, 0])
})

test("the Khmer New Year: from 11 April 00:00 to 14 April 00:00, with days", () => {
  assert.equal(activeCountdown(at("2027-04-10T23:59:59+07:00")), null)
  const c = activeCountdown(at("2027-04-11T09:00:00+07:00"))
  assert.equal(c?.key, "khmer_new_year")
  assert.equal(c?.year, 2027)
  const r = remaining(at("2027-04-11T09:00:00+07:00"), c!.target)
  assert.deepEqual([r.days, r.hours], [2, 15])
  assert.equal(activeCountdown(at("2027-04-14T00:00:00+07:00")), null)
})

test("an ordinary day has none", () => {
  assert.equal(activeCountdown(at("2027-06-15T12:00:00+07:00")), null)
  assert.equal(activeCountdown(at("2026-12-30T12:00:00+07:00")), null)
})

test("digits are 0-9, two wide", () => {
  assert.equal(pad2(7), "07")
  assert.equal(pad2(33), "33")
})
