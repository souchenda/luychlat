import type { Transaction } from "@/lib/data/types"
import { roundMoney } from "@/lib/money"

/** A money total expressed in both currencies at the configured rate. */
export type DualTotal = {
  usd: number
  khr: number
  /** What was actually entered in each currency, before converting (income and expense only). */
  native?: { usd: number; khr: number }
}

/** USD-native and KHR-native sums combined into both currencies at the given rate. */
export function dualTotal(usdNative: number, khrNative: number, khrPerUsd: number): DualTotal {
  return {
    usd: roundMoney(usdNative + khrNative / khrPerUsd, "USD"),
    khr: roundMoney(khrNative + usdNative * khrPerUsd, "KHR"),
  }
}

/** Income, expense and net flow; transfers move money between wallets and are excluded. */
/** True for rows that count as income/expense (not transfers, not excluded categories such as adjustments). */
const counts = (tx: Transaction, exclude?: Set<string>) =>
  tx.type !== "TRANSFER" && !(tx.category_id && exclude?.has(tx.category_id))

export function cashFlow(transactions: Transaction[], khrPerUsd: number, exclude?: Set<string>) {
  const sums = { INCOME: { USD: 0, KHR: 0 }, EXPENSE: { USD: 0, KHR: 0 } }
  for (const tx of transactions) {
    if (tx.type === "TRANSFER" || !counts(tx, exclude)) continue
    sums[tx.type][tx.currency] += tx.amount
  }
  const income = { ...dualTotal(sums.INCOME.USD, sums.INCOME.KHR, khrPerUsd), native: { usd: roundMoney(sums.INCOME.USD, "USD"), khr: roundMoney(sums.INCOME.KHR, "KHR") } }
  const expense = { ...dualTotal(sums.EXPENSE.USD, sums.EXPENSE.KHR, khrPerUsd), native: { usd: roundMoney(sums.EXPENSE.USD, "USD"), khr: roundMoney(sums.EXPENSE.KHR, "KHR") } }
  return {
    income,
    expense,
    net: { usd: roundMoney(income.usd - expense.usd, "USD"), khr: roundMoney(income.khr - expense.khr, "KHR") },
  }
}


/**
 * This month's spending against last month's (monthly expense totals, oldest first): the
 * change in percent, or null when last month had nothing to compare with (never «+∞%»).
 */
export function spendingChange(expenses: number[]): { current: number; previous: number; pct: number | null } {
  const current = expenses.at(-1) ?? 0
  const previous = expenses.at(-2) ?? 0
  const pct = previous > 0 ? Math.round(((current - previous) / previous) * 100) : null
  return { current, previous, pct }
}
