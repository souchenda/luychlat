import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8")

/**
 * Money audit, 31/12/2026: DL Staff sent one bank payment under two ERP references (30/10, 4/11/2026) and the second
 * became a second income. One bank payment, one income: the ERP's second reference is answered, never written.
 */
test("a bank payment already recorded under another ERP reference is not recorded again", () => {
  const sql = read("supabase/migrations/20270320000000_erp_duplicate_bank_ref.sql")
  const lookup = sql.indexOf("1a'.")
  const insert = sql.indexOf("insert into public.transactions")
  assert.ok(lookup > 0 && lookup < insert, "checked before any insert")
  const block = sql.slice(lookup, sql.indexOf("-- 1b.", lookup))
  assert.match(block, /e\.voided_at is null/)
  assert.match(block, /lower\(t0\.bank_ref\) = v_bref and t0\.currency::text = v_cur/)
  assert.match(block, /t0\.amount = v_amount and t0\.type::text = v_kind/)
  assert.match(block, /return jsonb_build_object\('status', 'duplicate_bank_ref'/)
  assert.match(sql, /grant execute on function public\.erp_sync_apply\(text, jsonb\) to anon, authenticated;/)
})

test("the route tells it (a warning), answers 200 and never 201", () => {
  const route = read("src/app/api/integrations/erp-sync/route.ts")
  assert.match(route, /if \(r\.status === "duplicate_bank_ref"\)\n\s+logEvent\("warn", "erp-sync"/)
  assert.match(route, /status: r\.status === "created" \? 201 : 200/)
})
