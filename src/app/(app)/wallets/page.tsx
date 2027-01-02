"use client"

import { ArrowLeftRightIcon, ArrowUpDownIcon, CheckIcon, FileUpIcon, LayersIcon, ListIcon, PlusIcon, WalletIcon } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useMemo, useState } from "react"
import { toast } from "sonner"

import { TransactionEditor } from "@/components/transactions/transaction-editor"
import { TransactionList } from "@/components/transactions/transaction-list"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { NetWorthCard } from "@/components/wallets/net-worth-card"
import { TransferSheet } from "@/components/wallets/transfer-sheet"
import { WalletFormSheet } from "@/components/wallets/wallet-form-sheet"
import { Segmented } from "@/components/common/segmented"
import { WalletGroups, groupByBank } from "@/components/wallets/wallet-groups"
import { WalletList } from "@/components/wallets/wallet-list"
import {
  canWrite,
  useActiveWorkspace,
  useCategories,
  useTransactions,
  useWalletHasHistory,
  useProfile,
  useWalletMutations,
  useWallets,
} from "@/lib/data/hooks"
import type { Transaction, TransactionFilter, Wallet } from "@/lib/data/types"
import { useT } from "@/lib/i18n/use-t"
import { useAssetsTotal } from "@/lib/assets-total"
import { isGoal } from "@/lib/goals"
import { useFeatures } from "@/lib/features"
import { filterByTab, primaryWalletId, type WalletTab } from "@/lib/wallet-overview"
import { useLocaleStore } from "@/stores/locale-store"
import { usePrefsStore } from "@/stores/prefs-store"

const RECENT_TRANSFERS: TransactionFilter = { type: "TRANSFER", limit: 10 }

export default function WalletsPage() {
  const t = useT()
  const { workspace } = useActiveWorkspace()
  const editable = canWrite(workspace)
  // Bank statement import is in testing (feature flag): hidden until it is open to this account.
  const canImport = useFeatures().allowed("statement_import")
  const walletsQuery = useWallets(workspace?.id)
  // Assets (gold, diamonds, stocks & crypto, property) count in net worth.
  const assets = useAssetsTotal(workspace?.id)
  const transfersQuery = useTransactions(workspace?.id, RECENT_TRANSFERS)
  const categories = useCategories(workspace?.id).data ?? []
  const { reorder } = useWalletMutations(workspace?.id)

  const router = useRouter()
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Wallet | null>(null)
  const [transferOpen, setTransferOpen] = useState(false)
  const [reorderMode, setReorderMode] = useState(false)
  const [editingTx, setEditingTx] = useState<Transaction | null>(null)
  const hasHistory = useWalletHasHistory(workspace?.id, editing?.id)

  const all = walletsQuery.data
  // Savings goals have their own page (/goals).
  const active = useMemo(() => all?.filter((w) => !w.archived_at && !isGoal(w)) ?? [], [all])
  const archived = useMemo(() => all?.filter((w) => w.archived_at && !isGoal(w)) ?? [], [all])
  const transfers = useMemo(() => transfersQuery.data ?? [], [transfersQuery.data])

  // The tabs [ ទាំងអស់ | ធនាគារ | សាច់ប្រាក់ ] (founder, 21/10/2026), and under them the wallets by bank (or one list).
  const locale = useLocaleStore((s) => s.locale)
  const grouped = usePrefsStore((s) => s.walletsGrouped)
  const setGrouped = usePrefsStore((s) => s.setWalletsGrouped)
  const [tab, setTab] = useState<WalletTab>("all")
  const shown = useMemo(() => filterByTab(active, tab), [active, tab])
  const groups = useMemo(() => groupByBank(shown, locale), [shown, locale])
  const showGroups = !reorderMode && grouped && groups.length > 1
  // «ចម្បង»: the wallet a new entry starts with — the first in the person's own order.
  const me = useProfile().data?.id
  const primaryId = useMemo(() => primaryWalletId(active, me), [active, me])

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }
  // A tap opens the wallet's statement (balance, in / out, history); editing is the ✏️ there.
  const openStatement = (wallet: Wallet) => router.push(`/wallets/${wallet.id}`)
  // ••• › «កែកាបូប»: the same form as the statement page's ✏️.
  const openEdit = (wallet: Wallet) => {
    setEditing(wallet)
    setFormOpen(true)
  }
  const move = (index: number, direction: -1 | 1) => {
    const ids = active.map((w) => w.id)
    const target = index + direction
    ;[ids[index], ids[target]] = [ids[target], ids[index]]
    reorder.mutate([...ids, ...archived.map((w) => w.id)], { onError: () => toast.error(t("common.error")) })
  }

  // No wallet yet: the empty card offers «add» and «from the bank» — not the buttons above it again (founder, 2/1/2027).
  const empty = !walletsQuery.isLoading && active.length === 0
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold">{t("wallets.title")}</h1>
        {editable && canImport && !empty && (
          <Button asChild size="sm" variant="outline">
            <Link href="/wallets/import">
              <FileUpIcon />
              {t("stmt.short")}
            </Link>
          </Button>
        )}
      </div>

      <NetWorthCard wallets={all} loading={walletsQuery.isLoading} assetsUsd={assets.totalUsd} gaps={assets.gaps} onRetryGaps={assets.retry} />

      <div className={editable && !empty ? "grid grid-cols-2 gap-2" : "hidden"}>
        <Button className="h-11" onClick={openCreate}>
          <PlusIcon />
          {t("wallets.add")}
        </Button>
        <Button className="h-11" variant="secondary" onClick={() => setTransferOpen(true)} disabled={active.length < 2}>
          <ArrowLeftRightIcon />
          {t("transfer.title")}
        </Button>
      </div>

      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-medium text-muted-foreground">{t("nav.wallets")}</h2>
          <span className="flex items-center">
            {!reorderMode && groups.length > 1 && (
              <Button
                size="icon"
                variant="ghost"
                className="size-8"
                onClick={() => setGrouped(!grouped)}
                aria-label={grouped ? t("wallets.flatList") : t("wallets.groupByBank")}
                title={grouped ? t("wallets.flatList") : t("wallets.groupByBank")}
              >
                {grouped ? <ListIcon /> : <LayersIcon />}
              </Button>
            )}
            {active.length > 1 && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  // Reordering works on the whole list, so it shows everything, ungrouped.
                  setTab("all")
                  setReorderMode((v) => !v)
                }}
              >
                {reorderMode ? <CheckIcon /> : <ArrowUpDownIcon />}
                {reorderMode ? t("wallets.done") : t("wallets.reorder")}
              </Button>
            )}
          </span>
        </div>

        {walletsQuery.isLoading ? (
          <Skeleton className="h-36 w-full rounded-xl" />
        ) : active.length === 0 ? (
          <div className="space-y-2">
            <button
              type="button"
              onClick={openCreate}
              className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed p-6 text-center hover:bg-muted/50"
            >
              <WalletIcon className="size-8 text-muted-foreground" />
              <span className="font-medium">{t("wallets.empty")}</span>
              <span className="text-sm text-muted-foreground">{t("wallets.emptyHint")}</span>
            </button>
            {editable && canImport && (
              <Link href="/wallets/import" className="flex items-center gap-3 rounded-xl border bg-primary/5 px-4 py-3 hover:bg-primary/10">
                <FileUpIcon className="size-5 shrink-0 text-primary" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{t("stmt.fromBank")}</span>
                  <span className="block text-xs text-muted-foreground">{t("stmt.fromBankHint")}</span>
                </span>
              </Link>
            )}
          </div>
        ) : (
          <>
            {!reorderMode && active.length > 1 && (
              <Segmented
                aria-label={t("wallets.tabsLabel")}
                value={tab}
                onChange={setTab}
                options={[
                  { value: "all", label: t("common.all") },
                  { value: "bank", label: t("walletKind.bank") },
                  { value: "cash", label: t("walletKind.cash") },
                ]}
              />
            )}
            {showGroups ? (
              <WalletGroups groups={groups} onSelect={openStatement} onEdit={editable ? openEdit : undefined} primaryId={primaryId} />
            ) : reorderMode ? (
              <WalletList wallets={active} onSelect={openStatement} reorderMode onMove={move} primaryId={primaryId} />
            ) : shown.length === 0 ? (
              <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">{t("wallets.empty")}</p>
            ) : (
              <WalletList wallets={shown} onSelect={openStatement} onEdit={editable ? openEdit : undefined} primaryId={primaryId} />
            )}
          </>
        )}
      </section>

      {filterByTab(archived, tab).length > 0 && (
        <section className="space-y-2">
          <h2 className="px-1 text-sm font-medium text-muted-foreground">{t("wallets.archived")}</h2>
          <WalletList wallets={filterByTab(archived, tab)} onSelect={openStatement} muted />
        </section>
      )}

      <section className="space-y-2">
        <h2 className="px-1 text-sm font-medium text-muted-foreground">{t("transfer.recent")}</h2>
        {transfers.length === 0 ? (
          <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">{t("transfer.none")}</p>
        ) : (
          <TransactionList transactions={transfers} wallets={all ?? []} categories={categories} onSelect={setEditingTx} />
        )}
      </section>

      <WalletFormSheet
        open={formOpen}
        onOpenChange={setFormOpen}
        workspaceId={workspace?.id}
        wallet={editing}
        hasHistory={hasHistory}
      />
      <TransferSheet open={transferOpen} onOpenChange={setTransferOpen} workspaceId={workspace?.id} wallets={all ?? []} />
      <TransactionEditor
        workspaceId={workspace?.id}
        wallets={all ?? []}
        transaction={editingTx}
        onClose={() => setEditingTx(null)}
      />
    </div>
  )
}
