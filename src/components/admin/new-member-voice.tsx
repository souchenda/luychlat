"use client"

import { useEffect } from "react"

import { speakKhmer } from "@/lib/khmer-voice"
import { phoneQuiet } from "@/lib/native-keepalive"
import { NEW_MEMBER_POLL_MS, newMemberSpeech, readSeen, writeSeen } from "@/lib/new-member-voice"
import { usePlan } from "@/lib/plan"
import { readVoiceGender } from "@/lib/soundbox"
import { getSupabaseBrowserClient } from "@/lib/supabase/client"

type Answer = { now: string; members: { at: string; name: string | null }[] }

/**
 * «បង មានសមាជិកថ្មីចុះឈ្មោះហើយ ឈ្មោះ …» (founder, 10/12/2026): the founder's phone says it in its Khmer voice, like the
 * welcome greeting — super admins only, while the app is on screen, never on Silent / Vibrate. The first check on a
 * device only sets the mark (no backlog read aloud); then every minute, and at once when the app comes back on screen.
 */
export function NewMemberVoice() {
  const { plan } = usePlan()
  const superAdmin = plan.staff_role === "super_admin"

  useEffect(() => {
    if (!superAdmin) return
    let busy = false
    let gone = false
    async function check() {
      if (busy || gone || document.visibilityState !== "visible") return
      busy = true
      try {
        const supabase = getSupabaseBrowserClient()
        if (!supabase) return
        let local: Storage | null = null
        try {
          local = window.localStorage
        } catch {}
        const { data, error } = await supabase.rpc("admin_new_members_since", { p_since: readSeen(local) })
        if (error || !data || gone) return
        const answer = data as Answer
        writeSeen(local, answer.now)
        const text = newMemberSpeech(answer.members.map((m) => m.name))
        if (!text) return
        const quiet = await phoneQuiet()
        if (quiet === "silent" || quiet === "vibrate") return
        await speakKhmer(text, readVoiceGender(local))
      } finally {
        busy = false
      }
    }
    void check()
    const timer = window.setInterval(() => void check(), NEW_MEMBER_POLL_MS)
    const onShow = () => void check()
    document.addEventListener("visibilitychange", onShow)
    return () => {
      gone = true
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", onShow)
    }
  }, [superAdmin])

  return null
}
