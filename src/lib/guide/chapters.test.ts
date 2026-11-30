import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, it } from "node:test"

import { CHAPTERS } from "./chapters"

const KHMER_DIGIT = /[០-៩]/
const strings = (c: (typeof CHAPTERS)[number]) => [c.title, c.lead, c.alt, ...c.steps.map((s) => s.text), ...(c.tip ? [c.tip] : [])]

describe("the picture guide inside the app (founder, 30/11/2026)", () => {
  it("every chapter has its screenshot in public/guide, and its pins sit on the picture", () => {
    for (const c of CHAPTERS) {
      assert.match(c.image, /^\/guide\/[a-z-]+\.jpg$/)
      assert.ok(existsSync(join(process.cwd(), "public", c.image)), `${c.image} is missing`)
      assert.ok(c.steps.length >= 3, `${c.image}: at least 3 steps`)
      for (const s of c.steps) if (s.pin) for (const v of [s.pin.x, s.pin.y]) assert.ok(v > 0 && v < 100, `${c.image}: a pin off the picture`)
    }
  })

  it("Khmer and English for every line; 0-9 digits; the brand words; only <b> as markup", () => {
    for (const c of CHAPTERS)
      for (const b of strings(c)) {
        assert.ok(b.km.trim() && b.en.trim(), `${c.image}: a line without both languages`)
        assert.doesNotMatch(b.km, KHMER_DIGIT, `${c.image}: Khmer digits in «${b.km.slice(0, 30)}»`)
        assert.doesNotMatch(b.km, /កម្មវិធី|អែប/, `${c.image}: the brand is «អេប»`)
        for (const t of [b.km, b.en]) assert.doesNotMatch(t.replace(/<\/?b>/g, ""), /<|>/, `${c.image}: markup other than <b>`)
      }
  })

  it("members only: the chapters stay inside the app — the public website never carries them", () => {
    for (const f of ["Website/manual.html", "Website/manual-t.js"]) {
      const site = readFileSync(join(process.cwd(), f), "utf8")
      assert.doesNotMatch(site, /\/guide\/[a-z-]+\.jpg/, `${f} shows an in-app guide picture`)
    }
  })
})
