"use client"

import { ChevronDownIcon, ChevronUpIcon, PlusIcon } from "lucide-react"
import { useState } from "react"

import { categoryLabel } from "@/lib/categories/presets"
import type { Category } from "@/lib/data/types"
import { useT } from "@/lib/i18n/use-t"
import { cn } from "@/lib/utils"
import { useLocaleStore } from "@/stores/locale-store"

import { CategoryIcon } from "./category-icon"

/** The tiles shown before «ប្រភេទផ្សេងទៀត» — two rows of four with the «more» tile (founder, 30/12/2026). */
export const FIRST_CATEGORIES = 7

/**
 * The categories shown folded: the first ones in their order (the presets put the everyday ones first), and the chosen
 * one always among them — so the Save button no longer sits a whole screen below (founder, 30/12/2026).
 */
export function foldedCategories<C extends { id: string }>(categories: C[], value: string | null, first = FIRST_CATEGORIES): C[] {
  const head = categories.slice(0, first)
  const chosen = value ? categories.find((c) => c.id === value) : undefined
  return chosen && !head.includes(chosen) ? [...head.slice(0, first - 1), chosen] : head
}

/** Grid of categories (already filtered by type): two rows folded, «ប្រភេទផ្សេងទៀត» opens all and the "add" tile. */
export function CategoryPicker({
  categories,
  value,
  onChange,
  onAdd,
}: {
  categories: Category[]
  value: string | null
  onChange: (id: string) => void
  onAdd: () => void
}) {
  const t = useT()
  const locale = useLocaleStore((s) => s.locale)
  const [expanded, setExpanded] = useState(false)
  const foldable = categories.length > FIRST_CATEGORIES + 1
  const shown = foldable && !expanded ? foldedCategories(categories, value) : categories

  return (
    <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label={t("entry.category")}>
      {shown.map((c) => (
        <button
          key={c.id}
          type="button"
          role="radio"
          aria-checked={value === c.id}
          onClick={() => onChange(c.id)}
          className={cn(
            "flex flex-col items-center gap-1 rounded-xl border p-1.5 text-[12px] leading-tight transition-colors",
            value === c.id ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-transparent hover:bg-muted",
          )}
        >
          <CategoryIcon category={c} className="size-9" />
          <span className="line-clamp-2 text-center">{categoryLabel(c, locale)}</span>
        </button>
      ))}
      {foldable && (
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          aria-expanded={expanded}
          className="flex flex-col items-center gap-1 rounded-xl border border-dashed p-1.5 text-[12px] leading-tight text-muted-foreground hover:bg-muted"
        >
          <span className="flex size-9 items-center justify-center rounded-full bg-muted">
            {expanded ? <ChevronUpIcon className="size-4" /> : <ChevronDownIcon className="size-4" />}
          </span>
          <span className="line-clamp-2 text-center">{t(expanded ? "category.fewer" : "category.more")}</span>
        </button>
      )}
      {(!foldable || expanded) && (
      <button
        type="button"
        onClick={onAdd}
        className="flex flex-col items-center gap-1 rounded-xl border border-dashed p-1.5 text-[12px] text-muted-foreground hover:bg-muted"
      >
        <span className="flex size-9 items-center justify-center rounded-full bg-muted">
          <PlusIcon className="size-4" />
        </span>
        {t("category.add")}
      </button>
      )}
    </div>
  )
}
