import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { findCsnjItem, parseCsnjArticle, plausible } from "./local-gold"

// An item of the «ហាងមាសពេជ្រ CSNJ» tag feed on Oknha News (the shape of 15/12/2026; the figures of the doc example).
const item = (link: string, day: string, categories = ["សង្គម និងសេដ្ឋកិច្ច", "តម្លៃមាសប្រចាំថ្ងៃ", "ហាងមាសពេជ្រ CSNJ"]) => `<item>
  <title>តម្លៃមាសព្រឹក</title>
  <link>${link}</link>
  ${categories.map((c) => `<category><![CDATA[${c}]]></category>`).join("\n  ")}
  <content:encoded><![CDATA[<p>ព្រឹក${day} ហាងមាសពេជ្រ CSNJ បានចេញតម្លៃ។ សម្រាប់មាសគីឡូ មានតម្លៃ ១៣៣,៦០០ដុល្លារ នៅក្នុងមួយគីឡូជាតម្លៃលក់ចេញ និងទិញចូលក្នុងតម្លៃ ១៣២,២៧០ដុល្លារ។
  សម្រាប់តម្លៃក្នុង១តម្លឹង គឺមានតម្លៃ ៥,០១០ដុល្លារ ជាតម្លៃលក់ចេញ និងទិញចូលក្នុងតម្លៃ ៤,៩៦០ដុល្លារ។
  ដោយឡែកសម្រាប់មាសគ្រឿងអលង្ការ មានតម្លៃ ៥,០១០ដុល្លារ ជាតម្លៃលក់ចេញ និងទិញចូលក្នុងតម្លៃ ៤,៩៣៥ដុល្លារ។</p>]]></content:encoded>
</item>`

const feed = (...items: string[]) => `<?xml version="1.0" encoding="UTF-8"?><rss><channel><title>ហាងមាសពេជ្រ CSNJ</title>${items.join("")}</channel></rss>`

describe("CSNJ's daily gold from the tag feed (30/12/2026 — the site-wide feed keeps only 10 articles)", () => {
  const tagFeed = feed(item("https://www.oknha.news/social-eco/267646", "ថ្ងៃទី១៥ ខែធ្នូ ឆ្នាំ២០២៦"), item("https://www.oknha.news/social-eco/267453", "ថ្ងៃទី១៤ ខែធ្នូ ឆ្នាំ២០២៦"))

  it("today's report, its link and its prices per damlung", () => {
    const found = findCsnjItem(tagFeed, "2026-12-15")
    assert.equal(found?.url, "https://www.oknha.news/social-eco/267646")
    const parsed = parseCsnjArticle(found!.text)
    assert.deepEqual(parsed, { date: "2026-12-15", kilo: { sell: 5010, buy: 4960 }, jewelry: { sell: 5010, buy: 4935 } })
    assert.equal(plausible(parsed!, 5000), true)
  })

  it("never another day's report or an article outside the daily-gold category", () => {
    assert.equal(findCsnjItem(tagFeed, "2026-12-30"), null)
    assert.equal(findCsnjItem(feed(item("https://www.oknha.news/international/1", "ថ្ងៃទី៣០ ខែធ្នូ ឆ្នាំ២០២៦", ["អន្តរជាតិ", "មាស"])), "2026-12-30"), null)
  })
})
