import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { describe, it } from "node:test"

import { nextDay, refreshDue, refreshFailed, retryJob } from "./weekly-retry"

const SUNDAY = { weekday: 0, startMinute: 3 * 60, retryPending: false }

describe("a weekly refresh that failed is tried again the next day (Overpass down 6–20/12/2026)", () => {
  it("knows a failed answer", () => {
    assert.equal(refreshFailed("Overpass unreachable"), true)
    assert.equal(refreshFailed("store failed: timeout"), true)
    assert.equal(refreshFailed("skipped (12 rows)"), true)
    assert.equal(refreshFailed("412 rows, 3 removed"), false)
  })

  it("runs on Sunday from its start time, never on another day without a failure", () => {
    assert.equal(refreshDue(0, 3 * 60, SUNDAY), true)
    assert.equal(refreshDue(0, 2 * 60 + 59, SUNDAY), false)
    for (const wd of [1, 2, 3, 4, 5, 6]) assert.equal(refreshDue(wd, 10 * 60, SUNDAY), false)
  })

  it("regression: after a failed Sunday, Monday tries again (from the same start time)", () => {
    const pending = { ...SUNDAY, retryPending: true }
    assert.equal(refreshDue(1, 3 * 60, pending), true)
    assert.equal(refreshDue(1, 2 * 60, pending), false)
  })

  it("the retry marker is the next day's, month and year ends included, and fits bot_daily_runs.job", () => {
    assert.equal(nextDay("2026-12-20"), "2026-12-21")
    assert.equal(nextDay("2026-12-31"), "2027-01-01")
    assert.equal(nextDay("2027-02-28"), "2027-03-01")
    assert.ok(retryJob("islamic-places-sync").length <= 40)
  })

  it("wired: both finders write the retry on failure and read it the next day", () => {
    for (const [p, job] of [["src/lib/server/atm-sync.ts", "atm-sync"], ["src/lib/server/islamic-places-sync.ts", "islamic-places-sync"]]) {
      if (!existsSync(p)) continue
      const src = readFileSync(p, "utf8")
      assert.ok(src.includes(`dailyRan(retryJob("${job}"), now.day)`), `${p} reads the retry`)
      assert.ok(src.includes(`claimDaily(retryJob("${job}"), nextDay(`), `${p} writes the retry`)
      assert.match(src, /refreshDue\(weekday, minute/)
    }
  })

  it("wired: a «source late» note that reached no chat gives its claim back; the database allows only those jobs", () => {
    const sync = "src/lib/server/market-sync.ts"
    if (existsSync(sync)) assert.match(readFileSync(sync, "utf8"), /if \(reached === 0\) await releaseDaily\(`integrity-\$\{kind\}`, day\)/)
    const mig = "supabase/migrations/20270317000000_release_daily_retries.sql"
    if (existsSync(mig)) {
      const sql = readFileSync(mig, "utf8")
      assert.ok(sql.includes("'^(poster-[a-z]+|integrity-(nbc|gold))$'"))
      assert.match(sql, /function public\.bot_daily_ran[\s\S]*perform public\.require_bot\(p_key\)/)
    }
  })

  it("a given-back claim has a later slot the same day — the 10:15 gold note, the 08:30 and 17:30 NBC notes (review, 30/12/2026)", () => {
    const sync = "src/lib/server/market-sync.ts"
    if (!existsSync(sync)) return
    const src = readFileSync(sync, "utf8")
    const list = (name: string) => JSON.parse(src.match(new RegExp(`export const ${name} = (\\[[^\\]]*\\])`))![1]) as string[]
    const gold = list("GOLD_SLOTS")
    const nbc = list("NBC_SLOTS")
    for (const [alerts, slots] of [
      [list("GOLD_ALERT_SLOTS"), gold],
      [list("NBC_MORNING_ALERT_SLOTS"), nbc],
      [list("NBC_EVENING_ALERT_SLOTS"), nbc],
    ]) {
      assert.ok(alerts.length >= 2, `${alerts} has a retry`)
      for (const a of alerts) assert.ok(slots.includes(a), `${a} is a slot that runs`)
    }
    assert.ok(src.includes("if (GOLD_ALERT_SLOTS.includes(goldSlot) && !hasLocalToday(await currentMarket())) {"))
    assert.ok(src.includes("if (NBC_MORNING_ALERT_SLOTS.includes(nbcSlot) && working && !sourceStatus.nbc.ok)"))
    assert.ok(src.includes("if (NBC_EVENING_ALERT_SLOTS.includes(nbcSlot) && !sourceStatus.nbc.ok)"))
  })
})
