import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

/**
 * The entry sheet folds the need / want choice under «ព័ត៌មានបន្ថែម» (founder, 30/12/2026); the app sets it from the
 * category by itself, so the folded row must still say what it set — never a hidden choice saved with the entry
 * (independent review, 30/12/2026).
 */
test("the folded «more» row shows the need / want the app set", () => {
  const src = readFileSync(join(process.cwd(), "src/components/transactions/entry-form-sheet.tsx"), "utf8")
  const row = src.slice(src.indexOf('{t("entry.more")}'), src.indexOf("<ChevronDownIcon", src.indexOf('{t("entry.more")}')))
  assert.ok(row.includes("{!moreShown && ("), "the hint is the folded state")
  assert.ok(row.includes('type === "EXPENSE" && needWant !== "NONE" ? `${t(`nw.${needWant}`)} · ${t("entry.moreHint")}`'), "need / want named")
})
