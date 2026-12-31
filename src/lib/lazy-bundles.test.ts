import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8")

/** The performance audit of 31/12/2026: what is closed or below the first screen stays out of the first bundle. */
test("Home loads the spending chart and its closed sheets after drawing", () => {
  const home = read("src/app/(app)/home/page.tsx")
  for (const name of ["SpendingTrendCard", "DebtFormSheet", "EntryFormSheet", "ScanSlipModal", "TransactionEditor", "TransferSheet", "WalletFormSheet"]) {
    assert.match(home, new RegExp(`const ${name} = dynamic\\(\\(\\) => import\\(`), name)
    assert.doesNotMatch(home, new RegExp(`^import \\{ ${name} \\}`, "m"), name)
  }
})

test("the app layout loads the closed widgets after drawing — never the security gates", () => {
  const layout = read("src/app/(app)/layout.tsx")
  for (const name of ["UpgradeSheet", "WelcomeGuide", "AudioMiniPlayer", "HelplineChat", "GuestImportPrompt"])
    assert.match(layout, new RegExp(`const ${name} = dynamic\\(\\(\\) => import\\(`), name)
  for (const gate of ["MfaGate", "AppLock", "StepUpDialog"]) assert.match(layout, new RegExp(`^import \\{ ${gate} \\}`, "m"), gate)
})
