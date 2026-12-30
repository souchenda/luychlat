import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, it } from "node:test"

import { isTransientDbError, withDbRetry } from "./db-retry"

const noSleep = async () => {}
const timeout = { code: "57014", message: "canceling statement due to statement timeout" }

describe("a database call that lost a race is retried (KHQR sales lost 24/12 and 26/12/2026)", () => {
  it("knows what another try can fix", () => {
    assert.equal(isTransientDbError(timeout), true)
    assert.equal(isTransientDbError({ message: "canceling statement due to statement timeout" }), true) // no code
    assert.equal(isTransientDbError({ code: "40P01", message: "deadlock detected" }), true)
    assert.equal(isTransientDbError({ code: "55P03" }), true)
    assert.equal(isTransientDbError({ code: "42501", message: "permission denied" }), false)
    assert.equal(isTransientDbError({ code: "P0001", message: "invalid" }), false)
    assert.equal(isTransientDbError(null), false)
  })

  it("regression: a statement timeout then success → recorded on the second try", async () => {
    const answers = [{ data: null, error: timeout }, { data: { status: "ok" }, error: null }]
    let calls = 0
    const res = await withDbRetry(async () => answers[calls++], noSleep)
    assert.equal(calls, 2)
    assert.equal(res.attempts, 2)
    assert.deepEqual(res.data, { status: "ok" })
  })

  it("at most 3 tries, then the last error; a permanent error is not retried", async () => {
    let calls = 0
    const waits: number[] = []
    const res = await withDbRetry(async () => (calls++, { data: null, error: timeout }), async (ms) => void waits.push(ms))
    assert.equal(calls, 3)
    assert.deepEqual(waits, [400, 1_200])
    assert.equal(res.error?.code, "57014")
    let once = 0
    const denied = await withDbRetry(async () => (once++, { data: null, error: { code: "42501", message: "denied" } }), noSleep)
    assert.equal(once, 1)
    assert.equal(denied.attempts, 1)
  })

  it("wired: both KHQR ingests (business and pool) retry, and a retried sale is logged", () => {
    const route = readFileSync(join(process.cwd(), "src/app/api/khqr/ingest/route.ts"), "utf8")
    assert.match(route, /withDbRetry\(\(\) => botDb\(\)\.rpc\("bot_khqr_ingest"/)
    assert.match(route, /withDbRetry\(\(\) => botDb\(\)\.rpc\("bot_pool_khqr_ingest"/)
    assert.match(route, /KHQR ingest failed after \$\{attempts\} tries/)
  })
})
