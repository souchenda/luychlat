"use client"

import { CarIcon,
  ArrowLeftRightIcon,
  CalculatorIcon,
  BookOpenIcon,
  CoinsIcon,
  ChartColumnIcon,
  CrownIcon,
  GiftIcon,
  HandCoinsIcon,
  HeadsetIcon,
  IdCardIcon,
  LandmarkIcon,
  LayoutDashboardIcon,
  LightbulbIcon,
  MapPinIcon,
  MenuIcon,
  MoonStarIcon,
  ChevronRightIcon,
  PencilIcon,
  SettingsIcon,
  SparklesIcon,
  ShieldIcon,
  ShieldCheckIcon,
  TargetIcon,
  ReceiptIcon,
  ScrollTextIcon,
  ShoppingBagIcon,
  UsersRoundIcon,
  UsersIcon,
  Volume2Icon,
  WalletIcon,
  type LucideIcon,
} from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useState } from "react"

import { BusinessTrialTag } from "@/components/billing/business-trial"
import { BrandMark } from "@/components/brand-mark"
import { ProfileAvatar } from "@/components/profile/profile-avatar"
import { BusinessProfileSheet } from "@/components/profile/profile-sheets"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { WorkspaceSwitcher } from "@/components/workspace/workspace-switcher"
import { APP_VERSION } from "@/lib/app-info"
import { useActiveWorkspace, useProfile } from "@/lib/data/hooks"
import type { MessageKey } from "@/lib/i18n/dictionaries"
import { useT } from "@/lib/i18n/use-t"
import { useIslamicEnabled } from "@/lib/islamic-settings"
import { formatPhoneNumber } from "@/lib/format"
import { showUpgrade, usePlan } from "@/lib/plan"
import { cn } from "@/lib/utils"
import { useSessionStore } from "@/stores/session-store"
import { loginLabel } from "@/lib/auth-identifier"
import { featureOfPath, useFeatures } from "@/lib/features"
import { activeNavHref } from "@/lib/nav-tabs"
import { QuickAdd } from "@/components/layout/bottom-nav"

type Item = { href: string; label: MessageKey; icon: LucideIcon; hint?: MessageKey; pro?: boolean }

function NavLink({ item, active, onNavigate, badge }: { item: Item; active: boolean; onNavigate?: () => void; badge?: React.ReactNode }) {
  const t = useT()
  const Icon = item.icon
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors",
        active ? "bg-primary/10 font-semibold text-primary" : "text-foreground/90 hover:bg-muted",
      )}
    >
      <Icon className={cn("size-[18px] shrink-0", active ? "text-primary" : "text-muted-foreground")} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate">{t(item.label)}</span>
        {item.hint && <span className="block truncate text-[11px] font-normal text-muted-foreground">{t(item.hint)}</span>}
      </span>
      {badge}
    </Link>
  )
}

/** Profile header, workspace pills and the grouped menu. Shared by the drawer (phones) and the sidebar (tablet / desktop). */
function NavContent({ onNavigate, inDrawer }: { onNavigate?: () => void; inDrawer?: boolean }) {
  const t = useT()
  const pathname = usePathname()
  const user = useSessionStore((s) => s.user)
  const profile = useProfile().data
  const { workspace } = useActiveWorkspace()
  // In the Business workspace the header shows the business, not the person.
  const business = workspace?.type === "BUSINESS" ? workspace : undefined
  const personName = profile?.display_name?.trim() || loginLabel(user?.email).split("@")[0] || t("app.name")
  const name = business ? business.name : personName
  const subtitle = business
    ? [business.business_industry ? t(`industry.${business.business_industry}` as MessageKey) : null, business.business_phone ? formatPhoneNumber(business.business_phone) : null]
        .filter(Boolean)
        .join(" · ") ||
      t("business.addDetails")
    : (profile?.phone ? formatPhoneNumber(profile.phone) : null) || loginLabel(user?.email) || (user?.phone ? formatPhoneNumber(`+${user.phone}`) : "")
  const [editOpen, setEditOpen] = useState(false)
  const router = useRouter()
  const { plan } = usePlan()
  const pro = plan.tier !== "FREE"
  const islamic = useIslamicEnabled()
  const features = useFeatures()

  // One home per feature (founder, 28/10/2026 — «not scattered everywhere»): the menu is where every feature lives,
  // grouped and in order; Home is shortcuts, Settings is account and preferences only. Export lives in Reports and the
  // referral in Plan. Staff only, last: the admin pages and their RPCs check the staff role in the database.
  // The founder (super admin) opens it many times a day: first in his menu, with the Control Center one tap away
  // (founder, 28/10/2026); other staff keep it last.
  const superAdmin = plan.staff_role === "super_admin"
  const staff = plan.is_admin || plan.staff_role
    ? [{
        title: "nav.group.staff" as MessageKey,
        items: [
          { href: "/admin", label: "admin.title", icon: ShieldIcon },
          ...(superAdmin ? [{ href: "/admin/super/control", label: "nav.controlCenter", icon: ShieldCheckIcon } as Item] : []),
        ] as Item[],
      }]
    : []
  const tools: Item[] = [
    { href: "/market", label: "market.title", icon: LandmarkIcon },
    { href: "/atms", label: "atm.title", icon: MapPinIcon },
    { href: "/advisor", label: "nav.advisor", icon: SparklesIcon },
  ]
  const help = {
    title: "nav.group.help" as MessageKey,
    items: [
      { href: "/guide", label: "nav.userGuide", icon: BookOpenIcon },
      { href: "/support", label: "support.title", icon: HeadsetIcon },
      { href: "/settings", label: "nav.settings", icon: SettingsIcon },
    ] as Item[],
  }
  // A business sees the business tools only (no tontine, gifts, saving goals or Islamic tools);
  // Personal and Family see the household menu.
  const allGroups: { title: MessageKey; items: Item[] }[] =
    workspace?.type === "BUSINESS"
      ? [
          {
            title: "nav.group.bizOps",
            items: [
              { href: "/home", label: "nav.home", icon: LayoutDashboardIcon },
              { href: "/soundbox", label: "soundbox.title", icon: Volume2Icon },
              { href: "/business/orders", label: "orders.title", icon: ShoppingBagIcon },
              { href: "/invoices", label: "nav.invoicesKhqr", icon: ScrollTextIcon },
              { href: "/wallets", label: "nav.bizWallets", icon: WalletIcon },
              { href: "/transactions", label: "nav.bizTransactions", icon: ArrowLeftRightIcon },
            ],
          },
          {
            title: "nav.group.bizDebts",
            items: [
              { href: "/business/ar", label: "quick.receivable", icon: HandCoinsIcon },
              { href: "/business/ap", label: "quick.payable", icon: HandCoinsIcon },
            ],
          },
          {
            title: "nav.group.bizAdmin",
            items: [
              { href: "/reports", label: "nav.bizReports", icon: ChartColumnIcon },
              { href: "/business/customers", label: "regulars.title", icon: UsersRoundIcon },
              { href: "/reports/tax", label: "tax.title", icon: CalculatorIcon },
              { href: "/assets", label: "nav.bizAssets", icon: CoinsIcon },
              { href: "/bills", label: "nav.bizBills", icon: ReceiptIcon },
            ],
          },
          { title: "nav.group.tools", items: tools },
          help,
          ...staff,
        ]
      : [
          {
            title: "nav.group.daily",
            items: [
              { href: "/home", label: "nav.home", icon: LayoutDashboardIcon },
              { href: "/wallets", label: "nav.walletsBanks", icon: WalletIcon },
              { href: "/transactions", label: "nav.transactions", icon: ArrowLeftRightIcon },
              { href: "/reports", label: "reports.title", icon: ChartColumnIcon },
            ],
          },
          {
            title: "nav.group.planning",
            items: [
              { href: "/budgets", label: "nav.budgetSaving", icon: TargetIcon },
              { href: "/bills", label: "nav.personalNssfBills", icon: ReceiptIcon },
              { href: "/debts", label: "nav.debtTracking", icon: HandCoinsIcon },
              { href: "/assets", label: "assets.pageTitle", icon: CoinsIcon },
            ],
          },
          {
            title: "nav.group.documents",
            items: [
              { href: "/cards", label: "cards.title", icon: IdCardIcon },
              // Vehicle documents are Personal only (workspace-scope «vehicleDocs», RLS is_personal_workspace) — not Family.
              ...(workspace?.type === "PERSONAL" ? [{ href: "/car", label: "nav.vehicleDocs", icon: CarIcon } as Item] : []),
            ],
          },
          {
            title: "nav.group.tools",
            items: [
              ...tools,
              { href: "/learn", label: "tips.hubTitle", icon: LightbulbIcon },
              ...(islamic ? [{ href: "/islamic", label: "islamic.title", icon: MoonStarIcon } as Item] : []),
            ],
          },
          {
            title: "nav.group.social",
            items: [
              { href: "/settings/family", label: "family.section", icon: UsersIcon },
              { href: "/gifts", label: "gift.pageTitle", icon: GiftIcon },
              { href: "/pools", label: "pool.pageTitle", icon: UsersRoundIcon },
            ],
          },
          help,
          ...staff,
        ]
  // Features in testing (ADMIN_ONLY) only for staff and 🧪 test accounts; a group left empty goes.
  const arranged = superAdmin ? [...staff, ...allGroups.filter((g) => g.title !== "nav.group.staff")] : allGroups
  const groups = arranged
    .map((g) => ({ ...g, items: g.items.filter((i) => {
      const feature = featureOfPath(i.href.split("#")[0])
      return !feature || features.allowed(feature)
    }) }))
    .filter((g) => g.items.length > 0)
  // One item lit per page — the most specific (lib/nav-tabs.ts activeNavHref).
  const activeHref = activeNavHref(pathname, groups.flatMap((g) => g.items.map((i) => i.href)))
  const isActive = (href: string) => href === activeHref

  return (
    <div className="flex h-full flex-col">
      {/* Profile */}
      {/* In the drawer, leave room on the right for its ✕ button. */}
      <div className={cn("space-y-3 border-b px-4 pt-5 pb-4", inDrawer && "pr-12")}>
        <button
          type="button"
          onClick={() => {
            // A business is edited in place; a person opens the profile page.
            if (business) return setEditOpen(true)
            onNavigate?.()
            router.push("/profile")
          }}
          className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-2xl px-2 py-1.5 text-left transition-colors hover:bg-muted"
          aria-label={t(business ? "business.title" : "profile.title")}
        >
          <ProfileAvatar path={business ? business.logo_path : profile?.avatar_path} name={name} business={Boolean(business)} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{name}</span>
            {subtitle && <span className="block truncate text-xs text-muted-foreground">{subtitle}</span>}
          </span>
          {business ? (
            <PencilIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          ) : (
            <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          )}
        </button>
        <BusinessTrialTag workspace={business} />
        {pro ? (
          <p className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
            <CrownIcon className="size-3.5" aria-hidden />
            App Luy Chlat {plan.tier}
          </p>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">{t("plan.free")}</span>
            <Button
              size="sm"
              className="h-7 rounded-full bg-amber-500 px-3 text-xs text-white hover:bg-amber-600"
              onClick={() => {
                onNavigate?.()
                showUpgrade()
              }}
            >
              <CrownIcon className="size-3.5" />
              {t("upgrade.cta")}
            </Button>
          </div>
        )}
        <WorkspaceSwitcher />
        {/* Tablets and computers: the ➕ lives here, the bottom bar is hidden (founder, 2/1/2027 — no navigation twice). */}
        {!inDrawer && <QuickAdd variant="sidebar" />}
      </div>

      {/* Menu */}
      <nav aria-label={t("nav.menu")} className="flex-1 space-y-4 overflow-y-auto px-2 py-3">
        {groups.map((group) => (
          <div key={group.title} className="space-y-0.5">
            <p className="px-3 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{t(group.title)}</p>
            {group.items.map((item) => (
              <NavLink
                key={item.href}
                item={item}
                active={isActive(item.href)}
                onNavigate={onNavigate}
                badge={
                  item.pro && !pro ? (
                    <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-400">PRO</span>
                  ) : undefined
                }
              />
            ))}
          </div>
        ))}
      </nav>

      {business && <BusinessProfileSheet open={editOpen} onOpenChange={setEditOpen} workspace={business} />}

      <div className="flex items-center gap-2 border-t px-5 py-3 text-[11px] text-muted-foreground">
        {/* Islamic Mode (never in a business workspace, like the Islamic tools): the logo with the crescent badge. */}
        <BrandMark className="size-9 rounded-xl shadow-none" islamic={islamic && workspace?.type !== "BUSINESS"} />
        អេប លុយឆ្លាត · App Luy Chlat v{APP_VERSION}
      </div>
    </div>
  )
}

/** ☰ button for the header on phones; opens the menu as a slide-out drawer from the left. */
export function MobileNavTrigger() {
  const t = useT()
  const [open, setOpen] = useState(false)
  const pathname = usePathname()
  // Close when the route changes (e.g. back gesture while open).
  useEffect(() => setOpen(false), [pathname])
  return (
    <>
      <Button variant="ghost" size="icon" className="shrink-0 md:hidden" aria-label={t("nav.menu")} onClick={() => setOpen(true)}>
        <MenuIcon className="size-5" />
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-[85%] max-w-xs gap-0 p-0 pt-[env(safe-area-inset-top)]">
          <SheetTitle className="sr-only">{t("nav.menu")}</SheetTitle>
          <SheetDescription className="sr-only">{t("app.name")}</SheetDescription>
          <NavContent inDrawer onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  )
}

/** Tablet and desktop: the same menu as a fixed left sidebar (the app frame shifts right to make room). */
export function DesktopSidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-68 border-r bg-background/95 backdrop-blur md:block print:hidden">
      <NavContent />
    </aside>
  )
}
