import assert from "node:assert/strict"
import { describe, it } from "node:test"

import type { NbcRates } from "@/lib/market-calc"

import { latestGdtRate, nbcFallback, parseGdtRates } from "./gdt-rate"

const row = (iso: string, shown: string, rate: string, by = "National Bank of Cambodia", symbol = "USD/KHR") => `<tr>
<script type="application/ld+json"> { "@context": "https://schema.org", "name": "Announcement on the official exchange rate for ${shown}", "datePublished": "${iso}", "inLanguage": "en" } </script>
<td class="text-center ex-title">${shown}</td>
<td class="text-center ex-symbol">${symbol}</td>
<td class="text-center ex-title">${rate}</td>
<td class="text-center">${by}</td>
</tr>`

// The live page's shape (tax.gov.kh/en/exchange-rate, 30/12/2026).
const page = `<table class="table tbl-m-display hoverdisplay"><thead class="thead-light"><tr>
<th class="text-center">Release Date</th><th class="text-center">Symbol</th><th class="text-center">Official Rate Riel / USD</th><th class="text-center">Published by</th>
</tr></thead><tbody>
${row("2026-12-28", "December 28, 2026", "4081")}
${row("2026-12-30", "December 30, 2026", "4081")}
${row("2026-12-25", "December 25, 2026", "4084")}
${row("2026-12-24", "December 24, 2026", "4083")}
</tbody></table>`

describe("NBC's rate from the tax department's page (nbc.gov.kh refuses the server since 8/12/2026)", () => {
  it("every NBC USD/KHR row, newest first — the day NBC's own (23–25/12 checked against nbc.gov.kh)", () => {
    assert.deepEqual(parseGdtRates(page), [
      { date: "2026-12-30", usd_khr: 4081 },
      { date: "2026-12-28", usd_khr: 4081 },
      { date: "2026-12-25", usd_khr: 4084 },
      { date: "2026-12-24", usd_khr: 4083 },
    ])
    assert.deepEqual(latestGdtRate(page), { date: "2026-12-30", usd_khr: 4081 })
  })

  it("never a guess: another publisher, another symbol, two dates that disagree or an implausible rate are dropped", () => {
    assert.equal(latestGdtRate(row("2026-12-30", "December 30, 2026", "4081", "Someone else")), null)
    assert.equal(latestGdtRate(row("2026-12-30", "December 30, 2026", "4081", undefined, "THB/KHR")), null)
    assert.equal(latestGdtRate(row("2026-12-30", "December 29, 2026", "4081")), null)
    assert.equal(latestGdtRate(row("2026-12-30", "December 30, 2026", "40810")), null)
    assert.equal(latestGdtRate("<html>Access denied</html>"), null)
    assert.deepEqual(latestGdtRate(row("2026-12-30", "December 30, 2026", "4,081")), { date: "2026-12-30", usd_khr: 4081 })
  })
})

describe("nbc.gov.kh unreadable: the newer day of the tax department and the mirror", () => {
  const mirror: NbcRates = { date: "2026-12-28", usd_khr: 4081, khr_per: { USD: 4081, THB: 120.5, EUR: 4790 }, source: "frankfurter", fetched_at: "m" }

  it("a newer GDT day takes the dollar; the mirror's other currencies kept under their own day", () => {
    assert.deepEqual(nbcFallback({ date: "2026-12-30", usd_khr: 4082 }, mirror, "now"), {
      date: "2026-12-30",
      usd_khr: 4082,
      khr_per: { USD: 4082, THB: 120.5, EUR: 4790 },
      source: "gdt",
      fetched_at: "now",
      others_date: "2026-12-28",
    })
    assert.deepEqual(nbcFallback({ date: "2026-12-30", usd_khr: 4082 }, undefined, "now"), { date: "2026-12-30", usd_khr: 4082, khr_per: { USD: 4082 }, source: "gdt", fetched_at: "now" })
  })

  it("the mirror when it is as new (every currency), or alone; nothing without a source", () => {
    assert.equal(nbcFallback({ date: "2026-12-28", usd_khr: 4081 }, mirror, "now"), mirror)
    assert.equal(nbcFallback(null, mirror, "now"), mirror)
    assert.equal(nbcFallback(null, undefined, "now"), undefined)
  })
})
