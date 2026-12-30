// A database call that lost a race, retried (founder, 30/12/2026 — two KHQR sales were lost on 24/12 and 26/12):
// the bot's RPCs run as `anon`, whose statement_timeout is 3 s; while DL Staff's ERP sync records the same sale in the
// same wallet, the ingest can wait on that row lock past it and be cancelled. Nothing was written (the statement rolled
// back) and the RPCs it guards are idempotent by reference, so another try is safe. Pure (db-retry.test.ts).

type DbError = { code?: string | null; message?: string | null } | null | undefined

/** Postgres codes that mean «try again»: statement timeout / cancel, deadlock, lock not available, serialization. */
const TRANSIENT_CODES = new Set(["57014", "40P01", "55P03", "40001"])
const TRANSIENT_TEXT = /statement timeout|canceling statement|deadlock detected|could not obtain lock|could not serialize/i

export function isTransientDbError(error: DbError): boolean {
  if (!error) return false
  return (error.code != null && TRANSIENT_CODES.has(error.code)) || TRANSIENT_TEXT.test(error.message ?? "")
}

/** The waits between tries (ms): 3 tries in all, a little apart so the other transaction can finish. */
export const DB_RETRY_DELAYS_MS = [400, 1_200] as const

/**
 * Runs `call` until it succeeds, fails for a reason another try will not fix, or the tries run out. Returns the last
 * answer and how many tries it took. Only for calls that are safe to repeat (idempotent).
 */
export async function withDbRetry<T extends { error: DbError }>(
  call: () => PromiseLike<T>,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  delays: readonly number[] = DB_RETRY_DELAYS_MS,
): Promise<T & { attempts: number }> {
  let attempt = 0
  for (;;) {
    attempt++
    const res = await call()
    if (!isTransientDbError(res.error) || attempt > delays.length) return Object.assign(res, { attempts: attempt })
    await sleep(delays[attempt - 1])
  }
}
