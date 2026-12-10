import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, it } from "node:test"

import { NEW_MEMBER_SEEN_KEY, newMemberSpeech, readSeen, spokenName, writeSeen } from "./new-member-voice"

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8")

describe("the founder's app says when a new member signs up (founder, 10/12/2026)", () => {
  it("says «បង», the typed name only, a count for several, nothing for none", () => {
    assert.equal(newMemberSpeech(["សុខា"]), "បង មានសមាជិកថ្មីចុះឈ្មោះហើយ ឈ្មោះ សុខា")
    assert.equal(newMemberSpeech(["•••222"]), "បង មានសមាជិកថ្មីចុះឈ្មោះហើយ") // a masked default is no name
    assert.equal(newMemberSpeech([null]), "បង មានសមាជិកថ្មីចុះឈ្មោះហើយ")
    assert.equal(newMemberSpeech(["a", "b", "c"]), "បង មានសមាជិកថ្មី 3 នាក់ ចុះឈ្មោះហើយ")
    assert.equal(newMemberSpeech([]), null)
    assert.equal(spokenName("  "), null)
    for (const t of [newMemberSpeech(["x"]), newMemberSpeech(["x", "y"])]) assert.doesNotMatch(t!, /លោក/) // CLAUDE.md › tone
  })

  it("remembers the server's mark per device, never throws", () => {
    const m = new Map<string, string>()
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
    assert.equal(readSeen(store), null)
    writeSeen(store, "2026-12-10T03:00:00Z")
    assert.equal(m.get(NEW_MEMBER_SEEN_KEY), "2026-12-10T03:00:00Z")
    assert.equal(readSeen(store), "2026-12-10T03:00:00Z")
    const broken = { getItem: () => { throw new Error("x") }, setItem: () => { throw new Error("x") } }
    assert.equal(readSeen(broken), null)
    writeSeen(broken, "t")
  })

  it("wired: super admins only (UI and database), names never phones, quiet on Silent / Vibrate, every screen", () => {
    const sql = read("supabase/migrations/20270315000000_new_member_voice.sql")
    assert.match(sql, /if not public\.is_super_admin\(\) then raise exception 'super admin only'/)
    assert.match(sql, /revoke all on function public\.admin_new_members_since\(timestamptz\) from public, anon;/)
    assert.doesNotMatch(sql, /'(email|phone)'/) // only the typed name leaves the database
    assert.match(sql, /when p_since is null then '\[\]'::jsonb/) // the first check reads no backlog aloud
    const ui = read("src/components/admin/new-member-voice.tsx")
    assert.match(ui, /plan\.staff_role === "super_admin"/)
    assert.match(ui, /quiet === "silent" \|\| quiet === "vibrate"/)
    assert.match(ui, /writeSeen\(local, answer\.now\)/) // the server's clock, not the phone's
    assert.match(read("src/app/(app)/layout.tsx"), /<NewMemberVoice \/>/)
  })
})
