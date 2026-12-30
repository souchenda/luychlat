// A weekly refresh whose source was down is tried again the next day, not a week later (founder, 30/12/2026 — the
// Sunday OpenStreetMap refresh of the ATM and mosque finders failed 3 Sundays of 4, 6–20/12/2026). Pure
// (weekly-retry.test.ts); the server side is lib/server/claim-daily.ts.

/** The answer of a refresh that did not work (the source unreachable, the store refused, a short answer kept the old). */
export const refreshFailed = (result: string) => /failed|unreachable|skipped/.test(result)

/** The day after «YYYY-MM-DD». */
export function nextDay(day: string): string {
  const d = new Date(`${day}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

/** The retry marker of a job (bot_daily_runs.job ≤ 40 characters). */
export const retryJob = (job: string) => `${job}-retry`

/**
 * Whether a refresh may try today: its own weekday (Sunday = 0), or any day the previous try failed (`retryPending`),
 * from its start time on. Once a day at most — the caller still claims the day.
 */
export function refreshDue(weekday: number, minuteOfDay: number, opts: { weekday: number; startMinute: number; retryPending: boolean }): boolean {
  if (minuteOfDay < opts.startMinute) return false
  return weekday === opts.weekday || opts.retryPending
}
