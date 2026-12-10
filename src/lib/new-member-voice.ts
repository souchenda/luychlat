// What the founder's app says when a new member signs up (founder, 10/12/2026 — «និយាយដូចសូមស្វាគមន៍ពេលបើកអេប»): spoken
// in the phone's Khmer voice like the welcome greeting, super admins only, while the app is open (the Telegram card rings
// otherwise). Only the name the member typed — never a phone number or email aloud. Pure (new-member-voice.test.ts).

type Store = { getItem(key: string): string | null; setItem(key: string, value: string): void }

/** The server's clock at the last check, per device: members after it are new. */
export const NEW_MEMBER_SEEN_KEY = "luychlat:new-member-seen"
/** Every minute while the app is on screen. */
export const NEW_MEMBER_POLL_MS = 60_000

/** A typed name, never the masked default («•••222») or an empty one. */
export const spokenName = (name: string | null | undefined): string | null => {
  const n = name?.trim()
  return n && !n.startsWith("•") ? n : null
}

/**
 * «បង មានសមាជិកថ្មីចុះឈ្មោះហើយ ឈ្មោះ សុខា» · «… ហើយ» (no name) · «បង មានសមាជិកថ្មី 3 នាក់ ចុះឈ្មោះហើយ» — null for none.
 * The founder is «បង» (CLAUDE.md › tone).
 */
export function newMemberSpeech(names: (string | null | undefined)[]): string | null {
  if (names.length === 0) return null
  if (names.length === 1) {
    const name = spokenName(names[0])
    return `បង មានសមាជិកថ្មីចុះឈ្មោះហើយ${name ? ` ឈ្មោះ ${name}` : ""}`
  }
  return `បង មានសមាជិកថ្មី ${names.length} នាក់ ចុះឈ្មោះហើយ`
}

export function readSeen(store: Store | null): string | null {
  try {
    return store?.getItem(NEW_MEMBER_SEEN_KEY) || null
  } catch {
    return null
  }
}
export function writeSeen(store: Store | null, at: string) {
  try {
    store?.setItem(NEW_MEMBER_SEEN_KEY, at)
  } catch {
    // private mode: not remembered
  }
}
