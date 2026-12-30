// Server only: «this job, once a day» (public.bot_claim_daily), remembered in this process (founder, 6/11/2026 — the
// Supabase Disk IO warning on the Free plan). The scheduler asks every minute whether a daily job may run: after 07:00
// the birthday job, after 09:00 the reaction audit, the Islamic places seed on every minute of every day … each a write
// (an insert that conflicts and a clean-up delete). Once the database has answered for a job and a day — «yours» or
// «already done» — the answer stands for that day, so it is asked once, not 1,000 times. A job that can be released and
// retried (the festival posters' bot_release_daily) keeps calling the database itself.
import { botDb, botKey } from "@/lib/server/telegram-bot"

const answered = new Map<string, boolean>()

export async function claimDaily(job: string, day: string): Promise<{ data: boolean | null }> {
  const key = `${job}|${day}`
  if (answered.has(key)) return { data: false }
  const { data, error } = await botDb().rpc("bot_claim_daily", { p_key: botKey(), p_job: job, p_day: day })
  if (error || typeof data !== "boolean") return { data: null }
  answered.set(key, data)
  // Yesterday's answers are never asked again: keep the map small.
  if (answered.size > 500) for (const k of [...answered.keys()].slice(0, 250)) answered.delete(k)
  return { data }
}

/**
 * Gives a claimed job back (founder, 30/12/2026): a «source late» note that reached no chat, or a weekly refresh whose
 * source was down, is tried again instead of counting as done. Only the jobs `bot_release_daily` lists (migration
 * 20270317000000). Forgets this process's answer too, so the next claim really asks the database.
 */
export async function releaseDaily(job: string, day: string): Promise<boolean> {
  answered.delete(`${job}|${day}`)
  const { error } = await botDb().rpc("bot_release_daily", { p_key: botKey(), p_job: job, p_day: day })
  return !error
}

const ran = new Map<string, boolean>()
/**
 * Read only: was this job claimed (or its retry written) for that day (public.bot_daily_ran)? Remembered for the day once
 * the database answered, so the every-minute tick asks once — a retry marker is written the day before.
 */
export async function dailyRan(job: string, day: string): Promise<boolean> {
  const key = `${job}|${day}`
  const known = ran.get(key)
  if (known !== undefined) return known
  const { data, error } = await botDb().rpc("bot_daily_ran", { p_key: botKey(), p_job: job, p_day: day })
  if (error || typeof data !== "boolean") return false
  ran.set(key, data)
  if (ran.size > 200) for (const k of [...ran.keys()].slice(0, 100)) ran.delete(k)
  return data
}
