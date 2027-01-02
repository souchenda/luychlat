/**
 * The bottom bar's right-hand tabs (founder, 19/10/2026 — the Islamic hub was buried in the ☰ menu): with Islamic
 * Mode on (and not in a Business workspace), the 5th tab is «ឥស្លាម» → /islamic instead of the AI advisor (in the ☰
 * menu's Tools); off, unchanged.
 * Pure (nav-tabs.test.ts).
 */
export type RightTab = { id: "reports" | "advisor" | "islamic"; href: string; label: "reports.title" | "nav.advisor" | "nav.islamic" }

export function rightTabs(islamic: boolean): RightTab[] {
  return [
    { id: "reports", href: "/reports", label: "reports.title" },
    islamic ? { id: "islamic", href: "/islamic", label: "nav.islamic" } : { id: "advisor", href: "/advisor", label: "nav.advisor" },
  ]
}

/**
 * The ONE menu item to highlight for a page (founder, 2/1/2027 — two items lit at once, «គ្រប់គ្រង (Admin)» and
 * «មជ្ឈមណ្ឌលបញ្ហា» on /admin/super/control): of the items whose page this is, the most specific (longest) wins.
 * Hash links are never "the page"; every Islamic tab counts as /islamic; budgets and goals are one item.
 */
export function activeNavHref(pathname: string, hrefs: readonly string[]): string | null {
  const matches = (href: string) => {
    if (href.includes("#")) return false
    if (href.startsWith("/islamic")) return pathname.startsWith("/islamic")
    if (href === "/budgets") return pathname.startsWith("/budgets") || pathname.startsWith("/goals")
    return pathname === href || pathname.startsWith(`${href}/`)
  }
  let best: string | null = null
  for (const href of hrefs) if (matches(href) && (best === null || href.length > best.length)) best = href
  return best
}
