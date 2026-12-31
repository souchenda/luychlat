/**
 * The New Year countdowns (founder, 31/12/2026 — «a countdown like this»): the international New Year (from 00:00 on
 * 31 December to midnight) and the Khmer New Year (from 00:00 on 11 April to 00:00 on 14 April, the first day of the
 * festival as the cultural calendar keeps it — lib/cultural-calendar.ts). Counted to Cambodia's midnight (UTC+7, no
 * daylight saving), never the device's own time zone. The Khmer New Year's exact moment («ទេវតាចុះ») changes every
 * year and is not computed here: the countdown names the day, not the angel's hour (no silent guessing). Pure
 * (countdown.test.ts).
 */
export type CountdownKey = "new_year" | "khmer_new_year"

export type Countdown = { key: CountdownKey; /** The year that begins. */ year: number; /** Cambodia midnight, ms. */ target: number }

const CAMBODIA_OFFSET_MS = 7 * 3_600_000

/** 00:00 Cambodia time on y-m-d (m 1–12), as epoch ms. */
export const cambodiaMidnight = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) - CAMBODIA_OFFSET_MS

/** How long before its moment each countdown shows. */
const WINDOW_DAYS: Record<CountdownKey, number> = { new_year: 1, khmer_new_year: 3 }

/**
 * The countdown running at `now`, or null. Ends at its moment exactly; a page left open across midnight keeps the
 * one it has (see `remaining`) and shows the wish.
 */
export function activeCountdown(now: number): Countdown | null {
  const shifted = new Date(now + CAMBODIA_OFFSET_MS)
  const y = shifted.getUTCFullYear()
  const list: Countdown[] = [
    { key: "khmer_new_year", year: y, target: cambodiaMidnight(y, 4, 14) },
    { key: "new_year", year: y + 1, target: cambodiaMidnight(y + 1, 1, 1) },
  ]
  for (const c of list) {
    const from = c.target - WINDOW_DAYS[c.key] * 86_400_000
    if (now >= from && now < c.target) return c
  }
  return null
}

/** What is left, floored to the second; all zero (and `done`) once the moment has come. */
export function remaining(now: number, target: number) {
  const left = Math.max(0, Math.floor((target - now) / 1000))
  return {
    done: left === 0,
    days: Math.floor(left / 86_400),
    hours: Math.floor((left % 86_400) / 3_600),
    minutes: Math.floor((left % 3_600) / 60),
    seconds: left % 60,
  }
}

/** Two digits, 0-9 (CLAUDE.md: international digits on every screen). */
export const pad2 = (n: number) => String(n).padStart(2, "0")

/** The full-screen countdown once a day: the key holds the Cambodia day it last opened. */
export const countdownShownKey = (key: CountdownKey) => `${key}_countdown_shown_date`
