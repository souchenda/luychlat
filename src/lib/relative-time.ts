// «2 ម៉ោងមុន», «1 ខែមុន» — how long ago, in Khmer (founder, 3/12/2026: Admin's member list read «1 month ago» beside
// «សកម្មចុងក្រោយ»). Whole units, rounded down like date-fns' strict distance; 0-9 digits (Task #440). Pure.

const UNITS: [ms: number, km: string][] = [
  [365 * 86_400_000, "ឆ្នាំ"],
  [30 * 86_400_000, "ខែ"],
  [86_400_000, "ថ្ងៃ"],
  [3_600_000, "ម៉ោង"],
  [60_000, "នាទី"],
]

/** `then` and `now` in milliseconds. Under a minute: «អម្បាញ់មិញ». A future time: «2 ថ្ងៃទៀត». */
export function khmerAgo(then: number, now: number = Date.now()): string {
  const diff = now - then
  const abs = Math.abs(diff)
  for (const [ms, unit] of UNITS) {
    if (abs >= ms) return `${Math.floor(abs / ms)} ${unit}${diff >= 0 ? "មុន" : "ទៀត"}`
  }
  return "អម្បាញ់មិញ"
}
