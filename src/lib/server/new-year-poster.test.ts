// New Year poster (founder, 31/12/2026 — «មិនទាន់យកជាការបានទេ»: the text-only card left its middle empty).
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

import { NATIONAL_DAYS } from "@/lib/calendar/cambodia-holidays"

import { nationalAssetsReady, nationalDayPoster } from "./national-day-poster"

test("New Year is never a text-only poster: the founder's 2027 artwork (else the app's fireworks)", async () => {
  const d = NATIONAL_DAYS.find((x) => x.key === "new-year")!
  assert.equal(d.motif, "new-year")
  const src = readFileSync(join(process.cwd(), "src/lib/server/national-day-poster.ts"), "utf8")
  // The founder's artwork for 2027 only (the year is in the picture); any other year → the drawn design.
  assert.match(src, /newYear: "bg_new_year\.jpg"/)
  assert.match(src, /d\.motif === "new-year" && assets\.newYear && day\.startsWith\("2027"\)\) return newYearArtworkPoster/)
  assert.match(src, /if \(d\.motif === "new-year"\) \{[\s\S]{0,120}newYearArt\(ctx, y - 30, artH, day\.slice\(0, 4\)\)/)
  await nationalAssetsReady
  const r = nationalDayPoster(d, "2027-01-01")
  assert.equal(r.truncated, false)
  assert.ok(r.png.length > 100_000, "an artwork, not a flat card")
})

test("the waiting 2027 card is withdrawn and sent again with the new poster, once", () => {
  const sql = readFileSync(join(process.cwd(), "supabase/migrations/20270319000000_new_year_art.sql"), "utf8")
  assert.match(sql, /'repreview', 'new-year-art'[\s\S]*post_key = 'new-year-2027-01-01' and status = 'PENDING'/)
  assert.match(readFileSync(join(process.cwd(), "src/lib/server/scheduled-posts.ts"), "utf8"), /REPREVIEW_READY = \[[^\]]*"new-year-art"\]/)
})
