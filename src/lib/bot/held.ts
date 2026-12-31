// Held payments (founder, 14/10/2026): money the bot could not place in a wallet without guessing — a KHQR
// sale with no wallet of the receiving bank, or a bank alert whose last digits match two or more wallets —
// waits for a tap. One button per offered wallet: "hk:<held id>:<index>"; the database books only a wallet
// that was offered.

export type HeldChoice = { id: string; name: string; currency?: string; workspace?: string }

type Button = { text: string; callback_data?: string; url?: string }

const HELD = /^hk:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}):(\d)$/

export const isHeldCallback = (data: string | undefined) => HELD.test(data ?? "")

export function parseHeldCallback(data: string | undefined): { id: string; idx: number } | null {
  const m = HELD.exec(data ?? "")
  return m ? { id: m[1], idx: Number(m[2]) } : null
}

/** One row per wallet ("👛 ACLEDA ••6222 · DL MEAT SUPPLY"), at most 8, then an optional link row. */
export function heldButtons(heldId: string, choices: HeldChoice[], link?: { text: string; url: string }): Button[][] {
  const rows: Button[][] = choices.slice(0, 8).map((c, i) => [
    { text: `👛 ${[c.name, c.workspace].filter(Boolean).join(" · ")}`.slice(0, 60), callback_data: `hk:${heldId}:${i}` },
  ])
  if (link) rows.push([{ text: link.text, url: link.url }])
  return rows
}

/**
 * A held KHQR sale is asked about again (money audit, 31/12/2026): at 09:00, 12:00 and 18:00 Cambodia time the bot
 * claims what is due — at most one reminder a day per payment (bot_held_remind_claim) — until a wallet is picked.
 */
export const HELD_REMIND_SLOTS = ["09:00", "12:00", "18:00"]
export const isHeldRemindSlot = (hour: number, minute: number) => HELD_REMIND_SLOTS.includes(`${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`)

/** «18/12/2026» from «2026-12-18» — digits 0-9 (CLAUDE.md). */
export const heldSince = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "")

/** «✖ កត់រួចហើយ» on a reminder: "hx:<held id>" closes it without booking (the owner entered it by hand). */
const HELD_DISMISS = /^hx:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/
export const isHeldDismissCallback = (data: string | undefined) => HELD_DISMISS.test(data ?? "")
export const heldDismissId = (data: string | undefined) => HELD_DISMISS.exec(data ?? "")?.[1] ?? null
export const heldDismissButton = (heldId: string, text: string) => [{ text, callback_data: `hx:${heldId}` }]
