import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, it } from "node:test"

describe("instrumentation (Next 15.5.31 upgrade, 30/12/2026)", () => {
  it("imports the dispatcher only inside `NEXT_RUNTIME === \"nodejs\"` — an early return let the edge build bundle canvas", () => {
    const src = readFileSync(join(process.cwd(), "src/instrumentation.ts"), "utf8")
    assert.match(src, /if \(process\.env\.NEXT_RUNTIME === "nodejs"\) \{[\s\S]*await import\("@\/lib\/server\/bot-dispatch"\)[\s\S]*\}\n\}/)
    assert.doesNotMatch(src, /NEXT_RUNTIME !== "nodejs"/)
  })
})
