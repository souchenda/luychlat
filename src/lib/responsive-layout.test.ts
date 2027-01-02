import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { describe, it } from "node:test"

// Founder, 2/1/2027 — «responsive on every device»: phones full screen as before; tablets and computers use the width
// beside the sidebar instead of a phone-sized card in the middle of the screen.
describe("responsive app shell", () => {
  const layout = readFileSync("src/app/(app)/layout.tsx", "utf8")
  const css = readFileSync("src/app/globals.css", "utf8")

  it("the header and the page widen with the screen, the phone width unchanged", () => {
    assert.match(layout, /flex w-full max-w-md md:max-w-2xl items-center gap-1 px-4 py-2\.5 md:px-6", pathname === "\/home" \? "lg:max-w-5xl" : "lg:max-w-3xl"/)
    assert.match(layout, /min-h-dvh w-full max-w-md md:max-w-2xl px-4/)
    assert.match(layout, /pathname === "\/home" \? "lg:max-w-5xl" : "lg:max-w-3xl"/)
  })

  it("no phone-sized card on a large screen", () => {
    const wide = css.slice(css.indexOf(".app-frame {"), css.indexOf("@media print", css.indexOf(".app-frame {")))
    assert.match(wide, /max-width: none/)
    assert.doesNotMatch(wide, /border-radius: 2rem/)
  })

  it("never the same navigation twice on a large screen: the tab bar is phones only, the ➕ in the sidebar, one switcher", () => {
    const nav = readFileSync("src/components/layout/bottom-nav.tsx", "utf8")
    const appNav = readFileSync("src/components/layout/app-nav.tsx", "utf8")
    assert.match(nav, /backdrop-blur md:hidden"/)
    assert.match(appNav, /\{!inDrawer && <QuickAdd variant="sidebar" \/>\}/)
    assert.match(layout, /justify-center md:invisible">\s*<WorkspaceFlip \/>/)
  })

  it("one menu item lit per page — the most specific", () => {
    const appNav = readFileSync("src/components/layout/app-nav.tsx", "utf8")
    assert.match(appNav, /const isActive = \(href: string\) => href === activeHref/)
  })

  it("Home: two columns from 1024 px — the hero and the grid on the left, the hub on the right", () => {
    const home = readFileSync("src/app/(app)/home/page.tsx", "utf8")
    const grid = home.indexOf("lg:grid lg:grid-cols-2")
    assert.ok(grid > 0 && grid < home.indexOf("<NetWorthCard"))
    const split = home.indexOf('<div className="space-y-4">', home.indexOf("<NewYearCountdown />"))
    assert.ok(split > home.indexOf("<QuickActionGrid") && split < home.indexOf("<SmartHub"))
  })

  it("no page repeats a menu link or its own buttons (founder, 2/1/2027)", () => {
    const read = (f: string) => readFileSync(`src/app/(app)/${f}`, "utf8")
    assert.doesNotMatch(read("transactions/page.tsx"), /href="\/reports"/, "Transactions: no 📊 button — Reports is in the menu")
    assert.doesNotMatch(read("reports/page.tsx"), /href="\/budgets"/, "Reports: no Budgets card — it is in the menu and the grid")
    assert.match(read("wallets/page.tsx"), /editable && !empty \? "grid grid-cols-2 gap-2" : "hidden"/, "Wallets: the empty card alone offers «add»")
    assert.match(read("home/page.tsx"), /<BusinessTrialTag workspace=\{workspace\} className="mt-1\.5 md:hidden" \/>/, "Home: the trial tag once — the sidebar has it")
    const sub = readFileSync("src/components/settings/settings-ui.tsx", "utf8")
    assert.match(sub, /className=\{back === "\/home" \? "md:hidden" : undefined\}/, "a page the menu opens keeps its ← on phones only")
  })
})
