"use client"

import { ArrowLeftRightIcon, ChartColumnIcon, LayoutDashboardIcon, MinusIcon, MoonStarIcon, PlusIcon, SparklesIcon, WalletIcon } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"

import { EntryFormSheet } from "@/components/transactions/entry-form-sheet"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { TransferSheet } from "@/components/wallets/transfer-sheet"
import { canWrite, useActiveWorkspace, useWallets } from "@/lib/data/hooks"
import type { CategoryType } from "@/lib/data/types"
import type { MessageKey } from "@/lib/i18n/dictionaries"
import { useT } from "@/lib/i18n/use-t"
import { useIslamicEnabled } from "@/lib/islamic-settings"
import { rightTabs, type RightTab } from "@/lib/nav-tabs"
import { cn } from "@/lib/utils"

type Item = { href: string; label: MessageKey; icon: typeof WalletIcon }

// The everyday screens, with "record" in the middle. Wallets and Debts are on Home and in the ☰ menu.
const LEFT: Item[] = [
  { href: "/home", label: "nav.home", icon: LayoutDashboardIcon },
  { href: "/transactions", label: "nav.transactions", icon: ArrowLeftRightIcon },
]
const RIGHT_ICONS: Record<RightTab["id"], typeof WalletIcon> = { reports: ChartColumnIcon, advisor: SparklesIcon, islamic: MoonStarIcon }

function NavItem({ item, pathname }: { item: Item; pathname: string }) {
  const t = useT()
  const active = pathname.startsWith(item.href)
  const Icon = item.icon
  return (
    <li className="flex-1">
      <Link
        href={item.href}
        className={cn("flex flex-col items-center gap-0.5 py-2 text-[12px] transition-colors", active ? "font-semibold text-primary" : "text-muted-foreground hover:text-foreground")}
        aria-current={active ? "page" : undefined}
      >
        <span className={cn("flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-200", active && "bg-primary/12")}>
          <Icon className={cn("size-5 transition-all", active && "fill-primary/15")} strokeWidth={active ? 2 : 1.75} />
        </span>
        {t(item.label)}
      </Link>
    </li>
  )
}

/** Raised "+" in the middle: record income, an expense or a transfer from any screen. */
export function QuickAdd({ variant = "tab" }: { variant?: "tab" | "sidebar" }) {
  const t = useT()
  const { workspace } = useActiveWorkspace()
  const ws = workspace?.id
  const wallets = useWallets(ws).data ?? []
  const active = wallets.filter((w) => !w.archived_at)
  const [entryType, setEntryType] = useState<CategoryType | null>(null)
  const [transferOpen, setTransferOpen] = useState(false)
  // Viewers in a family workspace can look but not record.
  const disabled = !ws || !canWrite(workspace)
  const Wrapper = variant === "tab" ? "li" : "div"

  return (
    <Wrapper className={variant === "tab" ? "flex flex-1 justify-center" : undefined}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild disabled={disabled}>
          {variant === "sidebar" ? (
            <button
              type="button"
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 disabled:opacity-40"
            >
              <PlusIcon className="size-5" strokeWidth={2.5} aria-hidden />
              {t("nav.add")}
            </button>
          ) : (
          <button
            type="button"
            className="-mt-4 flex flex-col items-center gap-1 text-[12px] font-medium text-primary disabled:opacity-40"
            aria-label={t("nav.add")}
          >
            <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-emerald-900/25 ring-4 ring-background">
              <PlusIcon className="size-6" strokeWidth={2.5} />
            </span>
            {t("nav.add")}
          </button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent side={variant === "sidebar" ? "bottom" : "top"} align="center" sideOffset={10} className="w-48">
          <DropdownMenuItem className="py-2.5" onSelect={() => setEntryType("INCOME")}>
            <PlusIcon className="text-emerald-600" />
            {t("tx.INCOME")}
          </DropdownMenuItem>
          <DropdownMenuItem className="py-2.5" onSelect={() => setEntryType("EXPENSE")}>
            <MinusIcon className="text-rose-600" />
            {t("tx.EXPENSE")}
          </DropdownMenuItem>
          <DropdownMenuItem className="py-2.5" disabled={active.length < 2} onSelect={() => setTransferOpen(true)}>
            <ArrowLeftRightIcon />
            {t("tx.TRANSFER")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {ws && (
        <>
          <EntryFormSheet
            open={entryType !== null}
            onOpenChange={(open) => !open && setEntryType(null)}
            workspaceId={ws}
            wallets={wallets}
            type={entryType ?? "EXPENSE"}
          />
          <TransferSheet open={transferOpen} onOpenChange={setTransferOpen} workspaceId={ws} wallets={wallets} />
        </>
      )}
    </Wrapper>
  )
}

export function BottomNav() {
  const pathname = usePathname()
  // Islamic Mode: «ឥស្លាម» takes the 5th tab — one tap to the prayer times, the Quran and the fasts (lib/nav-tabs.ts).
  // Not in a Business workspace (founder, 28/10/2026): the business tools only, as the menu.
  const islamicOn = useIslamicEnabled()
  const { workspace } = useActiveWorkspace()
  const right: Item[] = rightTabs(islamicOn && workspace?.type !== "BUSINESS").map((tab) => ({ href: tab.href, label: tab.label, icon: RIGHT_ICONS[tab.id] }))

  // Phones only: from 768 px the sidebar is the navigation and holds the ➕ (founder, 2/1/2027 — never the same
  // links twice on one screen, and nothing floating over the page).
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t print:hidden bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <ul className="mx-auto flex max-w-md items-end">
        {LEFT.map((item) => (
          <NavItem key={item.href} item={item} pathname={pathname} />
        ))}
        <QuickAdd />
        {right.map((item) => (
          <NavItem key={item.href} item={item} pathname={pathname} />
        ))}
      </ul>
    </nav>
  )
}
