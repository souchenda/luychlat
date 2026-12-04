import assert from "node:assert/strict"
import { test } from "node:test"

import { khmerAgo } from "./relative-time"

const now = Date.parse("2026-12-03T10:00:00Z")
const H = 3_600_000
const D = 24 * H

test("Admin's member list reads in Khmer: «2 ម៉ោងមុន», «1 ខែមុន» — never «1 month ago» (founder, 3/12/2026)", () => {
  assert.equal(khmerAgo(now - 20_000, now), "អម្បាញ់មិញ")
  assert.equal(khmerAgo(now - 5 * 60_000, now), "5 នាទីមុន")
  assert.equal(khmerAgo(now - 2 * H, now), "2 ម៉ោងមុន")
  assert.equal(khmerAgo(now - 3 * D, now), "3 ថ្ងៃមុន")
  assert.equal(khmerAgo(now - 35 * D, now), "1 ខែមុន")
  assert.equal(khmerAgo(now - 400 * D, now), "1 ឆ្នាំមុន")
})

test("whole units rounded down, a future time «… ទៀត», 0-9 digits only", () => {
  assert.equal(khmerAgo(now - (2 * D - 1), now), "1 ថ្ងៃមុន")
  assert.equal(khmerAgo(now + 2 * D, now), "2 ថ្ងៃទៀត")
  assert.doesNotMatch(khmerAgo(now - 12 * D, now), /[០-៩]/)
})
