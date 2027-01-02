"use client"

import dynamic from "next/dynamic"
import { PushInviteCard } from "@/components/notifications/push-prompt"
import { ChevronRightIcon, EyeIcon, FileUpIcon, MoonIcon, ReceiptTextIcon, SparklesIcon, WalletIcon } from "lucide-react"
import { format } from "date-fns"
import Link from "next/link"
import { useMemo, useState } from "react"

import { TontineDueCard } from "@/components/tontine/tontine-due-card"
import { FamilyStrip } from "@/components/family/family-strip"
import { ExperienceSelector } from "@/components/islamic/islamic-mode"
import { NextPrayerChip } from "@/components/islamic/next-prayer-chip"
import { SourceSelector } from "@/components/onboarding/source-selector"
import { QuickActionGrid } from "@/components/dashboard/quick-actions"
import { SmartHub } from "@/components/dashboard/smart-hub"
import { SafeToSpendCard } from "@/components/dashboard/safe-to-spend-card"
import { UnusualSpendingCard } from "@/components/dashboard/unusual-spending-card"
import { AllowanceDueCard } from "@/components/goals/allowance-cards"
import { MarketRatesCard } from "@/components/dashboard/market-rates-card"
import { InsuranceRenewalCard } from "@/components/debts/insurance-card"
import { BusinessTrialTag } from "@/components/billing/business-trial"
import { ProfileAvatar } from "@/components/profile/profile-avatar"
import { TransactionList } from "@/components/transactions/transaction-list"
import { Button } from "@/components/ui/button"
import { useToday } from "@/hooks/use-today"
import { Skeleton } from "@/components/ui/skeleton"
import { NetWorthCard } from "@/components/wallets/net-worth-card"
import { BusinessValueCard } from "@/components/business/business-value-card"
import { liabilitiesUsd } from "@/lib/debts"
import { canWrite, useActiveWorkspace, useCategories, useDebts, useProfile, useTransactions, useWallets } from "@/lib/data/hooks"
import type { CategoryType, Transaction } from "@/lib/data/types"
import { headerDate, monthRange, recentMonths } from "@/lib/dates"
import { headerBadge, toHijri } from "@/lib/islamic"
import { cambodiaHour, greetingStack } from "@/lib/islamic-expressions"
import { WelcomeGreetingPill } from "@/components/dashboard/welcome-greeting"
import { WhatsNewDialog } from "@/components/dashboard/whats-new"
import { useAssetsTotal } from "@/lib/assets-total"
import { isGoal } from "@/lib/goals"
import { useIslamicDefaults, useIslamicSettings } from "@/lib/islamic-settings"
import { formatHonorificName, spokenAddress } from "@/lib/hajj-title"
import { useT } from "@/lib/i18n/use-t"
import { useLocaleStore } from "@/stores/locale-store"
import { usePrefsStore } from "@/stores/prefs-store"
import { useFeatures } from "@/lib/features"
import { quickActions } from "@/lib/quick-actions"
import { BirthdayCard } from "@/components/dashboard/birthday-card"
import { BirthdayCelebrationModal } from "@/components/birthday/birthday-celebration-modal"
import { LunarPill } from "@/components/dashboard/lunar-pill"
import { CalendarSwitchSheet } from "@/components/dashboard/calendar-switch-sheet"
import { FestivalBanner } from "@/components/dashboard/festival-banner"
import { NewYearCountdown } from "@/components/dashboard/new-year-countdown"
import { HolyDayReminder } from "@/components/dashboard/holy-day-reminder"

// Off the first screen (performance audit, 31/12/2026): the spending chart (recharts, ~130 KB gz) and the closed sheets
// load after Home has drawn, not in its first bundle.
const SpendingTrendCard = dynamic(() => import("@/components/dashboard/spending-trend-card").then((m) => m.SpendingTrendCard), {
  ssr: false,
  loading: () => <Skeleton className="h-14 w-full rounded-2xl" />,
})
const DebtFormSheet = dynamic(() => import("@/components/debts/debt-form-sheet").then((m) => m.DebtFormSheet), { ssr: false })
const EntryFormSheet = dynamic(() => import("@/components/transactions/entry-form-sheet").then((m) => m.EntryFormSheet), { ssr: false })
const ScanSlipModal = dynamic(() => import("@/components/transactions/scan-slip-modal").then((m) => m.ScanSlipModal), { ssr: false })
const TransactionEditor = dynamic(() => import("@/components/transactions/transaction-editor").then((m) => m.TransactionEditor), { ssr: false })
const TransferSheet = dynamic(() => import("@/components/wallets/transfer-sheet").then((m) => m.TransferSheet), { ssr: false })
const WalletFormSheet = dynamic(() => import("@/components/wallets/wallet-form-sheet").then((m) => m.WalletFormSheet), { ssr: false })

const RECENT_COUNT = 4
const TREND_MONTHS = 6

export default function HomePage() {
  const t = useT()
  const khrPerUsd = usePrefsStore((s) => s.khrPerUsd)
  const { workspace } = useActiveWorkspace()
  const ws = workspace?.id
  // Viewers in a family workspace can look but not record.
  const editable = canWrite(workspace)
  // Bank statement import is in testing (feature flag): hidden until it is open to this account.
  const canImport = useFeatures().allowed("statement_import")

  // One query covers the trend chart, this month's summary and the recent list.
  const months = useMemo(() => recentMonths(TREND_MONTHS), [])
  const filter = useMemo(() => ({ from: monthRange(months[0]).from }), [months])
  const walletsQuery = useWallets(ws)
  // Assets (gold, diamonds, stocks & crypto, property) count in net worth.
  const assets = useAssetsTotal(ws)
  const categoriesQuery = useCategories(ws)
  const txQuery = useTransactions(ws, filter)
  const debtsQuery = useDebts(ws)
  // Loans and money owed: their own line under the net worth (lib/debts › liabilitiesUsd).
  const liabilities = useMemo(() => liabilitiesUsd(debtsQuery.data ?? [], khrPerUsd), [debtsQuery.data, khrPerUsd])

  const [walletFormOpen, setWalletFormOpen] = useState(false)
  const [transferOpen, setTransferOpen] = useState(false)
  const [scanOpen, setScanOpen] = useState(false)
  const [entryType, setEntryType] = useState<CategoryType | null>(null)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [debtFormOpen, setDebtFormOpen] = useState(false)

  const wallets = walletsQuery.data ?? []
  // Wallets section lists ordinary wallets; savings goals show in their own card.
  const active = wallets.filter((w) => !w.archived_at && !isGoal(w))
  const transactions = useMemo(() => txQuery.data ?? [], [txQuery.data])
  // The display name from Settings, once the user has set one.
  // Cambodian names are family name first ("ស៊ូ ចិន្តា"): greet by the given name, the last word.
  const profile = useProfile().data
  const givenName = profile?.display_name?.trim().split(/\s+/).pop()
  const today = useToday()
  const locale = useLocaleStore((s) => s.locale)
  // Islamic tools (optional): Ramadan / Eid greetings in season. The Hijri date itself is on /islamic.
  const islamicSettings = useIslamicSettings().settings
  const islamic = islamicSettings.enabled
  // «ហាជ្ជី ចិន្តា» (Task #524): the Hajj title the person chose, in Islamic Mode only — the header and the welcome alike.
  const displayName = formatHonorificName({ name: givenName, islamic, hasCompletedHajj: islamicSettings.has_completed_hajj, hajjTitle: islamicSettings.hajj_title, locale })
  const hijriOffset = Number(useIslamicDefaults().hijri_offset ?? 0) || 0
  const hijri = islamic ? toHijri(today, hijriOffset) : null
  const badge = headerBadge({ islamic, hijri, locale })
  const greeting = greetingStack(islamic, displayName, cambodiaHour())
  const [calendarOpen, setCalendarOpen] = useState(false)

  return (
    // «dash»: readable Khmer on the dashboard (globals.css — line-height 1.6, nothing under 13 px).
    <div className="dash space-y-4">
      {/* The welcome as the app opens (Task #518): an overlay pill, once per launch — never inside the hero card. */}
      <WelcomeGreetingPill islamic={islamic} name={displayName} address={spokenAddress({ islamic, hasCompletedHajj: islamicSettings.has_completed_hajj, hajjTitle: islamicSettings.hajj_title })} />
      {/* «✨ មុខងារថ្មី» (27/10/2026): a new feature, once per phone — after the welcome, never over another dialog. */}
      <WhatsNewDialog islamic={islamic} />
      <header>
        {/* Two columns (founder, 21/10/2026 — Task #447): who on the left, when on the right (the date with its year, the
            lunar or Hijri pill under it, flush right, at most 55% wide). Who is two lines beside the 42 px photo (Task #448):
            the greeting small — «អាស្សាឡាមុអាឡៃកុម» with a moon in Islamic Mode, else by the time of day (Task #449:
            «អរុណសួស្តី» / «ទិវាសួស្តី» / «សាយណ្ហសួស្តី», no waving hand) — and the given name bold under it, cut with «…» when it is very long, so nothing ever collides on a 360 px phone.
            A Business workspace shows its logo and name. The photo and the name open Settings.
            Both columns are 48 px tall, their two lines at the top and the bottom edge (Task #451): the greeting and the date
            share one line, the name and the pill the other. */}
        <div className="flex w-full items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {workspace?.type === "BUSINESS" ? (
              // Business workspace: the business's logo and name instead of a personal greeting.
              <h1 className="flex min-w-0 items-center gap-2 text-lg font-bold">
                <ProfileAvatar path={workspace.logo_path} name={workspace.name} business className="size-8 shrink-0 rounded-lg text-xs" />
                <span className="min-w-0 break-words">{workspace.name}</span>
              </h1>
            ) : (
              <>
                <Link href="/settings" tabIndex={-1} aria-hidden className="shrink-0 rounded-full transition-transform active:scale-95">
                  <ProfileAvatar path={profile?.avatar_path} name={profile?.display_name?.trim() ?? ""} className="size-12 border-2 border-emerald-500/25 text-sm shadow-sm dark:border-emerald-400/30" />
                </Link>
                <Link href="/settings" className="flex h-12 min-w-0 flex-col justify-between rounded-md" aria-label={t("settings.title")}>
                  <span className="flex items-center gap-1 text-xs leading-tight font-medium text-slate-500 dark:text-slate-400" suppressHydrationWarning>
                    {t(greeting.greeting)}
                    {greeting.moon && <MoonIcon className="size-3.5 fill-amber-300 text-amber-500" strokeWidth={2} aria-hidden />}
                  </span>
                  {greeting.name && <h1 className="max-w-[130px] truncate text-base leading-7 font-bold text-slate-900 sm:max-w-[200px] dark:text-white">{greeting.name}</h1>}
                </Link>
              </>
            )}
          </div>
          <div className="flex h-12 max-w-[55%] shrink-0 flex-col items-end justify-between text-right">
            {/* Crisp, easy to read (Task #449) — not the faint grey. */}
            <p className="text-xs leading-tight font-medium whitespace-nowrap text-slate-700 dark:text-slate-200">
              <time dateTime={format(today, "yyyy-MM-dd")} suppressHydrationWarning>
                {headerDate(today, locale)}
              </time>
            </p>
            {/* A small gold pill with today's lunar day and the next holy day (opens the calendar switch).
                Islamic Mode: today's Hijri date instead (founder, 18/10/2026), or its greeting in season. */}
            {badge.kind === "greeting" ? (
              <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
                <SparklesIcon className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate">{t(badge.key)}</span>
              </span>
            ) : badge.kind === "hijri" ? (
              <Link
                href="/islamic"
                className="inline-flex max-w-full cursor-pointer items-center rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-emerald-900 shadow-xs transition-transform active:scale-95 dark:border-emerald-900/60 dark:bg-emerald-500/10 dark:text-emerald-200"
              >
                {/* One tap to the Islamic hub (founder, 19/10/2026). */}
                {badge.text}
              </Link>
            ) : badge.kind === "lunar" ? (
              <LunarPill onOpen={() => setCalendarOpen(true)} />
            ) : null}
            <CalendarSwitchSheet open={calendarOpen} onOpenChange={setCalendarOpen} />
          </div>
        </div>
        {workspace?.type === "FAMILY" && <FamilyStrip workspace={workspace} />}
        {/* The sidebar shows it from 768 px — not twice on one screen (founder, 2/1/2027). */}
        <BusinessTrialTag workspace={workspace} className="mt-1.5 md:hidden" />
      </header>

      {/* Festivals and Khmer-Chinese offering days: a wish on the day, closable. */}
      <FestivalBanner />
      {/* 🪷 The day before and on a holy day: a gentle offerings reminder with one soft bell (Personal only). */}
      <HolyDayReminder />

      {/* Computers (founder, 2/1/2027 — «two columns on Home»): from 1024 px the money and the actions on the left,
          what is due and the pulse on the right, each column about a phone wide. Phones and tablets: one column, the
          same order as always (tests/golden/layout-guards.test.ts reads that order). */}
      <div className="space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0">
      <div className="space-y-4">
      <SourceSelector />
      <ExperienceSelector />

      <NetWorthCard
        wallets={walletsQuery.data}
        loading={walletsQuery.isLoading}
        assetsUsd={assets.totalUsd}
        gaps={assets.gaps}
        onRetryGaps={assets.retry}
        liabilitiesUsd={liabilities}
        // NBC $1 = …៛ · gold per damlung (fuel in a Business workspace): one slim line at the bottom inside the card — opens /market.
        footer={<MarketRatesCard workspaceType={workspace?.type} />}
      />

      {/* Quick actions, three a row (founder, 21/10/2026 — after ACLEDA Mobile): a full-width sibling below the hero. */}
      <QuickActionGrid
        actions={quickActions({ editable, personal: workspace?.type === "PERSONAL", business: workspace?.type === "BUSINESS", islamic, walletCount: active.length })}
        onScan={() => setScanOpen(true)}
        onEntry={() => setEntryType("EXPENSE")}
        onIncome={() => setEntryType("INCOME")}
        onTransfer={() => setTransferOpen(true)}
      />

      {/* The New Year countdowns (founder, 31/12/2026): 31 December and 11–13 April only — a sibling below the grid. */}
      <NewYearCountdown />
      </div>

      <div className="space-y-4">

      {/* What is due first (founder, 30/12/2026 — «I must scroll many times to reach the important places»): right below
          the grid, the smart hub — the K-Score (the person's own: Personal only) and the next obligation within a week —
          the tontine turn and the insurance renewal beside it, then «ថ្ងៃនេះចាយបាន»; the spending pulse after them, its
          chart folded. Siblings BELOW the hero card, full width — never inside it (18/10/2026: nested, squashed to ~100 px). */}
      {/* Islamic Mode: the next prayer, one line, one tap to /islamic (a sibling below the hero, founder 19/10/2026). */}
      <NextPrayerChip />
      <SmartHub workspaceId={ws} personal={workspace?.type === "PERSONAL"} />
      <TontineDueCard workspaceId={ws} />
      <InsuranceRenewalCard debts={debtsQuery.data} />
      {/* «ថ្ងៃនេះចាយបាន» (founder, 9/11/2026): a household's money only — never in a business. */}
      {(workspace?.type === "PERSONAL" || workspace?.type === "FAMILY") && <SafeToSpendCard workspaceId={ws} wallets={wallets} transactions={transactions} />}
      <SpendingTrendCard transactions={transactions} categories={categoriesQuery.data ?? []} />
      {/* «ចាយខុសធម្មតា» (founder, 9/11/2026): one gentle line, household money only. */}
      {(workspace?.type === "PERSONAL" || workspace?.type === "FAMILY") && <UnusualSpendingCard transactions={transactions} categories={categoriesQuery.data ?? []} />}
      {/* «ប្រាក់ហោប៉ៅកូន» on its day (founder, 9/11/2026): one tap gives it. */}
      {(workspace?.type === "PERSONAL" || workspace?.type === "FAMILY") && <AllowanceDueCard workspaceId={ws} wallets={wallets} editable={editable} />}

      {/* Business: its asset-based value (cash + equipment + stock − overdraft − loans). */}
      {workspace?.type === "BUSINESS" && <BusinessValueCard workspaceId={ws} wallets={walletsQuery.data} debts={debtsQuery.data} transactions={txQuery.data} categories={categoriesQuery.data} />}

      <BirthdayCard />
      <BirthdayCelebrationModal />

      {/* Decluttered (founder, 21/10/2026 — Task #445): the wallets are the ring's tap (/wallets); only a first wallet is
          offered here, while there is none. */}
      {!walletsQuery.isLoading && active.length === 0 && (
        <button
          type="button"
          onClick={() => setWalletFormOpen(true)}
          className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed p-6 text-center hover:bg-muted/50"
        >
          <WalletIcon className="size-8 text-muted-foreground" />
          <span className="font-medium">{t("wallets.empty")}</span>
          <span className="text-sm text-muted-foreground">{t("wallets.emptyHint")}</span>
        </button>
      )}

      </div>
      </div>

      {workspace?.role === "VIEWER" && (
        <p className="flex items-center gap-2 rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground">
          <EyeIcon className="size-4 shrink-0" aria-hidden />
          {t("family.viewerNotice")}
        </p>
      )}

      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-medium text-muted-foreground">{t("recent.title")}</h2>
          {transactions.length > 0 && (
            <Link href="/transactions" className="flex items-center text-sm text-primary">
              {t("wallets.seeAll")}
              <ChevronRightIcon className="size-4" />
            </Link>
          )}
        </div>
        {txQuery.isLoading ? (
          <Skeleton className="h-40 w-full rounded-xl" />
        ) : transactions.length === 0 ? (
          <div className="flex items-center gap-3 rounded-xl border border-dashed px-4 py-2.5">
            <ReceiptTextIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{t("recent.empty")}</span>
              <span className="block text-xs text-muted-foreground">{t("recent.emptyHint")}</span>
            </span>
            {/* New accounts: bring in the history from a bank statement instead of typing it. */}
            {editable && canImport && (
              <Button asChild size="sm" variant="outline" className="shrink-0">
                <Link href="/wallets/import">
                  <FileUpIcon />
                  {t("stmt.fromBank")}
                </Link>
              </Button>
            )}
          </div>
        ) : (
          <TransactionList
            transactions={transactions.slice(0, RECENT_COUNT)}
            wallets={wallets}
            categories={categoriesQuery.data ?? []}
            onSelect={setEditing}
          />
        )}
      </section>

      {/* The notification invite: last, one slim row (30/12/2026 — on top it pushed the grid off the first screen). */}
      <PushInviteCard />

      <WalletFormSheet open={walletFormOpen} onOpenChange={setWalletFormOpen} workspaceId={ws} />
      <TransferSheet open={transferOpen} onOpenChange={setTransferOpen} workspaceId={ws} wallets={wallets} />
      <EntryFormSheet
        open={entryType !== null}
        onOpenChange={(open) => !open && setEntryType(null)}
        workspaceId={ws}
        wallets={wallets}
        type={entryType ?? "EXPENSE"}
        onTypeChange={setEntryType}
      />
      <ScanSlipModal open={scanOpen} onOpenChange={setScanOpen} workspaceId={ws} wallets={wallets} onManual={() => setEntryType("EXPENSE")} />
      <DebtFormSheet open={debtFormOpen} onOpenChange={setDebtFormOpen} workspaceId={ws} />
      <TransactionEditor workspaceId={ws} wallets={wallets} transaction={editing} onClose={() => setEditing(null)} />
    </div>
  )
}

