// «ព្រឹត្តិការណ៍ពិសេស» — a special event post (founder, 2/12/2026: «what do we post about today's trending?» — the
// UNESCO listing of the Khmer wedding). A super admin sends the bot, in a private chat, a photo captioned
//
//   /special <a kicker — optional, e.g. «អបអរសាទរ ការចុះបញ្ជី»> | <the title>
//   <a subtitle — optional, the lines up to a blank line>
//
//   <the post's text — optional; else the title and subtitle>
//
// The bot draws the branded poster around the photo (lib/server/special-poster.ts) and previews it in «LCA Approval»
// (scheduled_posts, kind SPECIAL): published only on ✅ / 🚀 — at once, the community channel and the Facebook Page,
// never @LuyChlatIslamic. Silence = HOLD until midnight, then expired unpublished.

/** `kicker`: the gold label above the title («អបអរសាទរ …» — founder, 2/12/2026), written before «|» on the title line. */
export type SpecialEvent = { kicker: string | null; title: string; subtitle: string | null; text: string }

export const SPECIAL_TITLE_MAX = 60
export const SPECIAL_KICKER_MAX = 40
export const SPECIAL_SUBTITLE_MAX = 120
/** The post's words, leaving room for the footer under a photo (Telegram's 1,024-character caption). */
export const SPECIAL_TEXT_MAX = 800

export const isSpecialCommand = (caption: string | null | undefined) => /^\s*\/special(@\w+)?(\s|$)/i.test(caption ?? "")

/** How to use it — the bot's answer to a /special without a photo or without a title. */
export const SPECIAL_HELP = [
  "📸 ព្រឹត្តិការណ៍ពិសេស — ផ្ញើរូបមួយមក bot ជាមួយ Caption៖",
  "",
  "/special អបអរសាទរ | ចំណងជើង",
  "ចំណងជើងរង (បើមាន)",
  "",
  "អត្ថបទប្រកាស (បើមាន)",
  "",
  `ពាក្យមុន «|» ជាស្លាកមាសលើចំណងជើង (បើមាន)។ ចំណងជើងមិនលើស ${SPECIAL_TITLE_MAX} តួ។ Bot ធ្វើ Poster ហើយផ្ញើទៅ «LCA Approval» — ផ្សាយតែពេលបងចុច ✅ ប៉ុណ្ណោះ។`,
].join("\n")

/** The caption read as the event, or the reason it can't be (shown to the sender in Khmer). */
export function parseSpecialCaption(caption: string): { ok: true; event: SpecialEvent } | { ok: false; reason: string } {
  const lines = caption.replace(/\r/g, "").replace(/^\s*\/special(@\w+)?[ \t]*/i, "").split("\n")
  const head = (lines.shift() ?? "").trim()
  const bar = head.indexOf("|")
  const kicker = bar === -1 ? null : head.slice(0, bar).trim() || null
  const title = (bar === -1 ? head : head.slice(bar + 1)).trim()
  if (!title) return { ok: false, reason: SPECIAL_HELP }
  if (kicker && [...kicker].length > SPECIAL_KICKER_MAX) return { ok: false, reason: `⚠️ ស្លាកលើចំណងជើងវែងពេក — សូមកុំឱ្យលើស ${SPECIAL_KICKER_MAX} តួ។` }
  if ([...title].length > SPECIAL_TITLE_MAX) return { ok: false, reason: `⚠️ ចំណងជើងវែងពេក (${[...title].length} តួ) — សូមកុំឱ្យលើស ${SPECIAL_TITLE_MAX} តួ។` }
  const blank = lines.findIndex((l) => !l.trim())
  const subLines = (blank === -1 ? lines : lines.slice(0, blank)).map((l) => l.trim()).filter(Boolean)
  const subtitle = subLines.join(" ").trim() || null
  if (subtitle && [...subtitle].length > SPECIAL_SUBTITLE_MAX) return { ok: false, reason: `⚠️ ចំណងជើងរងវែងពេក — សូមកុំឱ្យលើស ${SPECIAL_SUBTITLE_MAX} តួ។` }
  const body = (blank === -1 ? "" : lines.slice(blank + 1).join("\n")).trim()
  const text = body || [title, subtitle].filter(Boolean).join("\n")
  if ([...text].length > SPECIAL_TEXT_MAX) return { ok: false, reason: `⚠️ អត្ថបទប្រកាសវែងពេក — សូមកុំឱ្យលើស ${SPECIAL_TEXT_MAX} តួ (រួមទាំង Footer ក្រោមរូប)។` }
  return { ok: true, event: { kicker, title, subtitle, text } }
}

/** The sender's answer once the card is in «LCA Approval» (or why it is not). */
export function specialQueuedText(cards: number): string {
  return cards
    ? `✅ បង Poster «ព្រឹត្តិការណ៍ពិសេស» នៅក្នុង «LCA Approval» ហើយ (${cards} កាត) — ចុច ✅ ដើម្បីផ្សាយភ្លាមទៅ Telegram Channel និង Facebook Page។ មិនចុចទេ មិនផ្សាយ។`
    : "⚠️ បង កាតមិនទាន់ទៅដល់ «LCA Approval» ទេ — Bot នឹងសាកម្ដងទៀតក្នុងមួយនាទី។ មិនផ្សាយទេ រហូតដល់បងចុច ✅។"
}
