import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { describe, it } from "node:test"

// Founder, 2/1/2027 — «responsive on every device»: phones full screen as before; tablets and computers use the width
// beside the sidebar instead of a phone-sized card in the middle of the screen.
describe("responsive app shell", () => {
  const layout = readFileSync("src/app/(app)/layout.tsx", "utf8")
  const css = readFileSync("src/app/globals.css", "utf8")

  it("the header and the page widen with the screen, the phone width unchanged", () => {
    assert.match(layout, /flex w-full max-w-md md:max-w-2xl lg:max-w-3xl items-center/)
    assert.match(layout, /min-h-dvh w-full max-w-md md:max-w-2xl px-4/)
    assert.match(layout, /pathname === "\/home" \? "lg:max-w-5xl" : "lg:max-w-3xl"/)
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

  it("Home: two columns from 1024 px — the hero and the grid on the left, the hub on the right", () => {
    const home = readFileSync("src/app/(app)/home/page.tsx", "utf8")
    const grid = home.indexOf("lg:grid lg:grid-cols-2")
    assert.ok(grid > 0 && grid < home.indexOf("<NetWorthCard"))
    const split = home.indexOf('<div className="space-y-4">', home.indexOf("<NewYearCountdown />"))
    assert.ok(split > home.indexOf("<QuickActionGrid") && split < home.indexOf("<SmartHub"))
  })
})
