/**
 * NBC's official USD/KHR rate as republished by the General Department of Taxation (tax.gov.kh/en/exchange-rate) —
 * the fallback when nbc.gov.kh refuses the server (its CloudFront answers 403 to the Droplet since 8/12/2026). Each
 * row is one NBC announcement, «Published by National Bank of Cambodia»:
 *
 *   <script type="application/ld+json"> { … "datePublished": "2026-12-30", … } </script>
 *   <td class="text-center ex-title">December 30, 2026</td>
 *   <td class="text-center ex-symbol">USD/KHR</td>
 *   <td class="text-center ex-title">4081</td>
 *   <td class="text-center">National Bank of Cambodia</td>
 *
 * The row's day is NBC's own «Exchange Rate on» day (checked against nbc.gov.kh's history for 23–25/12/2026: 4076,
 * 4083, 4084). USD only — the other currencies are not on that page. Pure (gdt-rate.test.ts).
 */

import type { NbcRates } from "@/lib/market-calc"

export type GdtRate = { date: string; usd_khr: number }

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"]

/** «December 30, 2026» → «2026-12-30». */
function englishDate(text: string): string | null {
  const m = /([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/.exec(text)
  const month = m ? MONTHS.indexOf(m[1].toLowerCase()) : -1
  if (!m || month < 0) return null
  return `${m[3]}-${String(month + 1).padStart(2, "0")}-${m[2].padStart(2, "0")}`
}

/** Every NBC USD/KHR row on the page, newest first; a row whose two dates disagree or whose rate is implausible is dropped. */
export function parseGdtRates(html: string): GdtRate[] {
  const rows: GdtRate[] = []
  for (const row of html.split(/<tr[\s>]/i).slice(1)) {
    const tr = row.split(/<\/tr>/i)[0]
    if (!/ex-symbol[^>]*>\s*USD\/KHR\s*</i.test(tr) || !/National Bank of Cambodia/i.test(tr)) continue
    const cells = [...tr.matchAll(/<td[^>]*class="[^"]*ex-title[^"]*"[^>]*>\s*([^<]*?)\s*<\/td>/gi)].map((m) => m[1])
    const shown = cells.map(englishDate).find(Boolean) ?? null
    const published = /"datePublished"\s*:\s*"(\d{4}-\d{2}-\d{2})"/.exec(tr)?.[1] ?? null
    const date = published ?? shown
    if (!date || (published && shown && published !== shown) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) continue
    const usd = Number(cells.find((c) => /^\d{1,2},?\d{3}(\.\d+)?$/.test(c))?.replace(/,/g, ""))
    if (!(usd > 3000 && usd < 6000)) continue
    rows.push({ date, usd_khr: usd })
  }
  return rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
}

/** The newest NBC rate on the page, or null. */
export const latestGdtRate = (html: string): GdtRate | null => parseGdtRates(html)[0] ?? null

/**
 * nbc.gov.kh unreadable: the newer of the GDT's copy and Frankfurter's mirror. The mirror carries every currency but
 * lags (28/12 still on 30/12/2026); a newer GDT day takes the dollar, the mirror's other currencies kept under their own
 * day (`others_date` — the bulletin then shows only the dollar, lib/nbc-rates.ts). Never a guess: no source, no rate.
 */
export function nbcFallback(gdt: GdtRate | null, mirror: NbcRates | undefined, fetchedAt: string): NbcRates | undefined {
  if (mirror && (!gdt || mirror.date >= gdt.date)) return mirror
  if (!gdt) return undefined
  return {
    date: gdt.date,
    usd_khr: gdt.usd_khr,
    khr_per: { ...(mirror?.khr_per ?? {}), USD: gdt.usd_khr },
    source: "gdt",
    fetched_at: fetchedAt,
    ...(mirror ? { others_date: mirror.date } : {}),
  }
}
