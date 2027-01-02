import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { describe, it } from "node:test"

// Founder, 2/1/2027 — «responsive on every device»: phones full screen as before; tablets and computers use the width
// beside the sidebar instead of a phone-sized card in the middle of the screen.
describe("responsive app shell", () => {
  const layout = readFileSync("src/app/(app)/layout.tsx", "utf8")
  const css = readFileSync("src/app/globals.css", "utf8")

  it("the header and the page widen with the screen, the phone width unchanged", () => {
    assert.equal(layout.match(/max-w-md md:max-w-2xl lg:max-w-3xl/g)?.length, 2)
  })

  it("no phone-sized card on a large screen", () => {
    const wide = css.slice(css.indexOf(".app-frame {"), css.indexOf("@media print", css.indexOf(".app-frame {")))
    assert.match(wide, /max-width: none/)
    assert.doesNotMatch(wide, /border-radius: 2rem/)
  })

  it("the tab bar floats centred over the content on a large screen, never under the sidebar", () => {
    const nav = readFileSync("src/components/layout/bottom-nav.tsx", "utf8")
    assert.match(nav, /md:left-\[calc\(50%\+8\.5rem\)\] md:w-\[calc\(100%-19rem\)\] md:max-w-md/)
    assert.match(nav, /md:rounded-full/)
  })
})
