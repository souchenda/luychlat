// Server only: preview-first channel posts, published ONLY with the founder's approval (lib/scheduled-posts.ts).
//
//   T−45 min  the founder's private chat gets the preview: where it goes, the poster or text, and
//             [ ✅ យល់ព្រម ] / [ 🚀 ផុសភ្លាមៗ ] / [ ❌ ផ្អាកថ្ងៃនេះ ]
//   button    approve (published at T), publish now, or pause today's post
//   T         approved → published by the timer; not approved → held, never published (founder, 18/10/2026)
//
// Every post is a public.scheduled_posts row that leaves PENDING exactly once (bot_post_take), so a
// button pressed at 06:59:59 and the 07:00 timer can never both publish. The orchestration takes its
// I/O as `deps` so it is tested with an in-memory fake (scheduled-posts.test.ts).
import { createHash } from "node:crypto"
import { PHOTO_CAPTION_LIMIT, postFooter, withFooter } from "@/lib/post-footer"
import { quranRefOf, verseCitation } from "@/lib/quran-verse"
import { getQuranVerses } from "@/lib/server/quran-verses"

import { holidayMessage, holidayMoment, holidayPostHtml } from "@/lib/holiday-lifecycle"
import { dueAction, endOfCambodiaDay, isPreviewed, silentPost, isReplaceCallback, kmClock, parseReplaceCallback, parseScheduledPostCallback, REPLACEABLE, replaceButtons, replacedNote, replacePreviewText, reminderLevel, urgentReminderButtons, urgentReminderText, plannedIslamicPosts, plannedPosts, previewButtons, previewText, atMinute, EVENT_LEAD_MIN, type PostKind, type PostStatus, type Targets, pastedCardBody, promptStep, changeSummary, type PostSnapshot } from "@/lib/scheduled-posts"
import { eveningButtons } from "@/lib/evening-reminder"
import { getChannelPostButtons } from "@/lib/server/channel-buttons"
import { eveningText, morningPoster, morningText, publishMorningToFacebook, fbLog } from "@/lib/server/community-routine"
import { bulletinPreview, islamicBulletinText, publishBulletin } from "@/lib/server/community-bulletin"
import { communityChannel, communityChannelConfigured, founderApproved, islamicChannel, islamicChannelConfigured } from "@/lib/server/channel"
import { formatHijri, toHijri, type HijriDate } from "@/lib/islamic"
import { channelFor, dailyLessonReady, dateOf, islamicCaptionHtml, kmDay, islamicPlannedPosts, islamicPostContent, type IslamicKind, type IslamicPostContent } from "@/lib/islamic-channel"
import { islamicPoster, islamicPosterReady } from "@/lib/server/islamic-poster"
import { silPosterContent } from "@/lib/sil-poster"
import { renderSilPoster, silPosterReady } from "@/lib/server/sil-poster"
import { DILEMMA_MINUTE, DILEMMA_POSTERS_ENABLED, DILEMMA_WEEKDAYS, dilemmaOfDay, dilemmaPostText } from "@/lib/money-dilemmas"
import { FAMILIAR_TAG, familiarOfDay, familiarPoster, familiarPostText } from "@/lib/familiar"
import { tipPoster } from "@/lib/server/tip-poster"
import { specialPoster, telegramPhoto } from "@/lib/server/special-poster"
import { renderDilemmaPoster } from "@/lib/server/dilemma-poster"
import { posterAssetsReady } from "@/lib/server/poster-kit"
import { posterPreview, publishFestivalPoster } from "@/lib/server/festival-poster"
import { spotlightPoster } from "@/lib/server/spotlight-poster"
import { spotlightCaption, spotlightHtml } from "@/lib/spotlight"
import { logEvent } from "@/lib/server/events"
import { facebookConfig, facebookHolidayMessage, publishLogged, publishPhotoToFacebook, publishTextToFacebook, shouldPublishToFacebook } from "@/lib/server/facebook-publisher"
import { holidayPoster } from "@/lib/server/holiday-poster"
import { monumentLayout, nationalAssetsFor, nationalAssetsReady, nationalDayPoster, portraitCredit } from "@/lib/server/national-day-poster"
import { holidayRouteAllowed, nationalCaptionHtml, nationalCaptionText, nationalChannel, nationalDateNote, nationalDayByKey, nationalDaysToPreview, PUBLISH_MINUTE, royalNumerals } from "@/lib/calendar/cambodia-holidays"
import { withKhmerDigits } from "@/lib/server/numerals"
import { quietly } from "@/lib/server/quiet-post"
import { editingMessage } from "@/lib/server/edit-in-place"
import { publishWindow, spacingWait, windowRefusal } from "@/lib/publish-window"
import { currentMarket, phnomPenhToday } from "@/lib/server/market-sync"
import { fuelPoster } from "@/lib/server/fuel-poster"
import { fuelPosterContent, type FuelPoster } from "@/lib/fuel-poster"
import { fuelCaption, newPricesText } from "@/lib/fuel-post"
import { sendMorningPush } from "@/lib/server/web-push"
import { botDb, botKey, tg } from "@/lib/server/telegram-bot"
import { sendPosterPhoto } from "@/lib/server/tip-bot"
import { founderChats, marketingChats } from "@/lib/server/admin-routes"

/** One approval card: where it is, whether it is a photo, and which poster it shows (`img`, posterPrint). */
export type Preview = { chat: number; msg: number; photo: boolean; img?: string }

/** A poster's fingerprint: a card whose poster changed gets the new image, not only the new caption (founder, 31/10/2026). */
export const posterPrint = (png: Buffer) => createHash("sha256").update(png).digest("hex").slice(0, 16)
export type PostRow = {
  id: number
  kind: PostKind
  post_key: string
  payload: Record<string, string | null>
  publish_at: string
  status: PostStatus
  previews: Preview[]
  /** Who tapped ✅ / 🚀 / ❌ (bot_post_set_decider) and when (decided_at, set by bot_post_take). */
  decided_name?: string | null
  decided_username?: string | null
  decided_at?: string | null
  decided_how?: "approve" | "publish" | "pause" | null
  /** Where it went and what was published — for REPLACE OLD WITH NEW (migration 20270200000000). */
  telegram_message_id?: number | null
  facebook_post_id?: string | null
  content_hash?: string | null
  /** What went out (Task #462): the caption and the poster's fingerprint — for the 🔄 card's «what changed». */
  published_body?: string | null
  published_poster?: string | null
  replace_status?: "PENDING" | "APPROVED" | "REPLACING" | "DONE" | "KEPT" | null
  /** Urgent reminders sent while it waited past its time (bot_post_remind_claim). */
  reminders?: number
}

/** REPLACE OLD WITH NEW (founder, 20/10/2026) — optional, so a test harness without it still runs the rest. */
export type ReplaceDeps = {
  publishedToday(): Promise<PostRow[]>
  /** What the post would publish now (poster and caption), or null for a kind that is never replaced. */
  contentHash(row: PostRow): Promise<string | null>
  setHash(id: number, hash: string, snapshot?: PostSnapshot): Promise<void>
  /** The caption and the poster's fingerprint as the post would go out now (Task #462). */
  snapshot?(row: PostRow): Promise<PostSnapshot>
  /** Asks once (PENDING); false when it was already asked or is being replaced. */
  replaceAsk(id: number): Promise<boolean>
  /** An approver's 🔄 / ❌; throws «super admin only» for anyone else. */
  replaceDecide(id: number, replace: boolean, chatId: number): Promise<string>
  /** The approved replacements, each claimed once. */
  replaceTake(): Promise<PostRow[]>
  /**
   * The new version INTO the published message (founder, 21/10/2026 — Task #441): `publish` runs with its channel send
   * turned into an edit of that message and its Page post into an edit of that post — silent, nothing new is posted and
   * nothing is deleted. True when the channel message was edited.
   */
  editInPlace(row: PostRow, publish: () => Promise<Published>): Promise<boolean>
  replaceDone(id: number, ok: boolean, ids: Published, hash: string | null, removed: boolean): Promise<void>
  /** The founder's private chat: the replacement's outcome. */
  notify(text: string): Promise<void>
}

export type SchedulerDeps = {
  schedule(kind: PostKind, postKey: string, payload: Record<string, string | null>, publishAt: string): Promise<(PostRow & { created: boolean }) | null>
  /** PENDING → status once; null when it had already left PENDING. Throws «super admin only» for another chat. */
  take(id: number, status: Exclude<PostStatus, "PENDING">, chatId?: number): Promise<PostRow | null>
  /** Where it went: the channel message id and the Facebook post id — so it can be edited or removed later. */
  recordIds(id: number, ids: Published): Promise<void>
  /** The Telegram name and @username of the person who decided — labels the card; the audit log already has it. */
  setDecider?(id: number, tg: number, name: string | null, username: string | null, how: "approve" | "publish" | "pause"): Promise<void>
  get(id: number): Promise<PostRow | null>
  due(): Promise<PostRow[]>
  setPreviews(id: number, previews: Preview[]): Promise<void>
  adminChats(): Promise<number[]>
  /** The preview's content: the poster (or null for a text post) and the post as plain text. */
  content(row: PostRow): Promise<{ png: Buffer | null; body: string; review?: string }>
  targets(row: PostRow): Targets
  publish(row: PostRow): Promise<Published>
  sendPreview(chat: number, png: Buffer | null, text: string, buttons: ReturnType<typeof previewButtons>): Promise<number | null>
  /** The card's caption and buttons; with `png`, its image too (editMessageMedia) — only when the poster changed. */
  editPreview(p: Preview, text: string, buttons: ReturnType<typeof previewButtons>, png?: Buffer | null): Promise<void>
  answer(callbackId: string, text: string, alert?: boolean): Promise<void>
  /** [ ✏️ កែអត្ថបទ ]: a «reply here» prompt under the card (its reply edits the caption — editCardByReply). */
  promptEdit?(chat: number, cardMsg: number): Promise<void>
  /** The card was decided: its open ✏️ prompt, if any, is deleted (Task #459). */
  promptDone?(chat: number, cardMsg: number): Promise<void>
  now(): number
  log(level: "info" | "warn" | "error", message: string): void
  replace?: ReplaceDeps
  /** The founder's urgent reminders for a post still waiting at its time (founder, 20/10/2026). */
  remind?: { claim(id: number, level: number): Promise<boolean>; founderChats(): Promise<number[]> }
  /**
   * Everything said about one post — its card, reminders, publishing — runs through this: a royal or national
   * commemoration keeps the Khmer numerals there, every other post is 0-9 (founder, 21/10/2026 — Task #440).
   */
  scope?<T>(row: PostRow, fn: () => Promise<T>): Promise<T>
  /** Runs a new post's sending without ringing the members' phones when it is a routine one (SILENT_KINDS). */
  quiet?<T>(row: PostRow, fn: () => Promise<T>): Promise<T>
  /**
   * Anti-flood (Task #441): the public channel a post goes to, and when that channel last got a broadcast — at most one
   * per CHANNEL_SPACING_MIN; posts ready together are spaced out (the founder's 🚀 goes at once).
   */
  channelOf?(row: PostRow): string
  lastBroadcast?(channel: string): Promise<number | null>
  noteBroadcast?(channel: string, at: number): void
}

export type Published = { telegram: number | null; facebook: string | null }

export type Callback = { id: string; data?: string; from?: { id: number; first_name?: string; last_name?: string; username?: string }; message?: { message_id: number; photo?: unknown[]; chat: { id: number; type: string } } }

export function createScheduler(d: SchedulerDeps) {
  const scoped = <T>(row: PostRow, fn: () => Promise<T>) => (d.scope ? d.scope(row, fn) : fn())

  async function render(row: PostRow, status: PostStatus) {
    const content = await d.content(row)
    const png = content.png
    // An approver's reply to the card replaced the caption (founder, 20/10/2026): the card shows it, and who / when.
    const body = row.payload.caption ? `${row.payload.caption}\n\n${editedLine(row)}` : content.body
    const targets = d.targets(row)
    const decider = { name: row.decided_name ?? null, username: row.decided_username ?? null, at: row.decided_at ?? null, how: row.decided_how ?? null }
    const now = new Date(d.now()).toISOString()
    return { png, text: previewText({ kind: row.kind, targets, publishAt: row.publish_at, body, status, decider, now, review: content.review }), buttons: previewButtons(row.id, status, targets, row.kind, { publishAt: row.publish_at, now }) }
  }

  const sendPreviews = (row: PostRow) => scoped(row, () => sendPreviewsNow(row))
  async function sendPreviewsNow(row: PostRow) {
    const { png, text, buttons } = await render(row, row.status)
    const previews: Preview[] = []
    for (const chat of await d.adminChats()) {
      const msg = await d.sendPreview(chat, png, text, buttons)
      if (msg) previews.push({ chat, msg, photo: Boolean(png), ...(png ? { img: posterPrint(png) } : {}) })
    }
    await d.setPreviews(row.id, previews)
    // Never a misleading reason (22/10/2026): no approval chat at all, or chats that did not receive the card.
    const chats = (await d.adminChats()).length
    d.log(
      previews.length ? "info" : "warn",
      previews.length
        ? `Preview of ${row.kind} ${row.post_key} sent to ${previews.length} chat(s)`
        : chats
          ? `Preview of ${row.kind} ${row.post_key}: not delivered to the ${chats} approval chat(s) — tried again next minute`
          : `Preview of ${row.kind} ${row.post_key}: no super admin chat — it can't be approved, so it will NOT be published`,
    )
  }

  const refresh = (row: PostRow) =>
    scoped(row, async () => {
      const { png, text, buttons } = await render(row, row.status)
      // A better poster since the card was sent (a deploy, a fix): the card shows it — never an old image under a new
      // caption. Once per change: each card remembers the poster it shows (`img`).
      const print = png ? posterPrint(png) : null
      let swapped = false
      const previews = row.previews ?? []
      for (const p of previews) {
        const swap = Boolean(p.photo && png && p.img !== print)
        await d.editPreview(p, text, buttons, swap ? png : null)
        if (swap) {
          p.img = print!
          swapped = true
        }
      }
      if (swapped) await d.setPreviews(row.id, previews)
    })

  const publishTaken = (row: PostRow, how: string) => scoped(row, () => publishTakenNow(row, how))
  async function publishTakenNow(row: PostRow, how: string) {
    // The post's hours, checked again at the very send (Task #441): a morning post never goes out after 11:00.
    const window = publishWindow(row.kind, d.now())
    if (!window.ok) {
      d.log("error", `${row.kind} ${row.post_key} NOT published (${how}) — outside its hours (${window.reason})`)
      return refresh(row)
    }
    try {
      const ids = await (d.quiet ? d.quiet(row, () => d.publish(row)) : d.publish(row))
      if (ids.telegram && d.channelOf) d.noteBroadcast?.(d.channelOf(row), d.now())
      await d.recordIds(row.id, ids)
      d.log("info", `${row.kind} ${row.post_key} published (${how}) · Telegram ${ids.telegram ?? "—"} · Facebook ${ids.facebook ?? "—"}`)
      // What was published, so a later, better version of today's post is noticed (REPLACE OLD WITH NEW).
      const hash = d.replace ? await d.replace.contentHash(row) : null
      if (hash) await d.replace!.setHash(row.id, hash, await d.replace!.snapshot?.(row))
    } catch (e) {
      d.log("error", `${row.kind} ${row.post_key} publish failed (${how}): ${e instanceof Error ? e.message : String(e)}`)
    }
    await refresh(row)
  }

  /**
   * Schedule a post (idempotent). A pending post with no preview yet gets one while its time is still
   * ahead — a new one, or one re-armed for a fresh preview (status back to PENDING, previews emptied).
   */
  async function schedulePost(kind: PostKind, postKey: string, payload: Record<string, string | null>, publishAt: string, opts: { late?: boolean } = {}) {
    const row = await d.schedule(kind, postKey, payload, publishAt)
    // A post that waits for the founder's decision is previewed; of the factual feeds (AUTO_PUBLISH_KINDS, created
    // APPROVED, published at their time) only the safety net is — the 05:30 prayer times, the evening before with ❌
    // and reply-editing (founder, 21/10/2026). The bulletin and the NBC rates publish silently (19/10/2026).
    const previewable = Boolean(row && isPreviewed(row.kind, row.status))
    // A fresh card while the post's time is still ahead — or, for a re-preview (`late`), until its day ends: a held post
    // can still be approved until midnight (founder, 21/10/2026 — lesson 14 corrected after its 08:00).
    const open = opts.late ? d.now() < endOfCambodiaDay(Date.parse(row?.publish_at ?? "")) : d.now() < Date.parse(row?.publish_at ?? "")
    if (row && previewable && !row.previews?.length && open && (row.created || (await d.adminChats()).length))
      await sendPreviews(row)
    return row
  }

  /**
   * The timer: an APPROVED post at its time is published once; one nobody approved is held (never
   * published by the timer) and expires when far too late. The database refuses a timer publish of
   * anything not approved (bot_post_take), so this can never post an unvetted text.
   */
  async function processDue() {
    for (const row of await d.due()) {
      const action = dueAction(row.publish_at, d.now(), row.status)
      if (action === "hold") await remindFounder(row)
      if (action === "wait" || action === "hold") continue
      let late = false
      if (action === "publish") {
        // Outside its hours (a morning post after 11:00, a bedtime one outside 19:00–23:00): expired, never published.
        late = !publishWindow(row.kind, d.now()).ok
        // Anti-flood: the channel had a broadcast in the last 30 minutes — this one waits its turn (next minute's tick).
        if (!late && d.channelOf && d.lastBroadcast && spacingWait(await d.lastBroadcast(d.channelOf(row)), d.now()) > 0) continue
      }
      const taken = await d.take(row.id, action === "publish" && !late ? "PUBLISHED" : "EXPIRED")
      if (!taken) continue // a button got there first
      if (action === "publish" && !late) await publishTaken(taken, "approved")
      else {
        d.log("warn", `${row.kind} ${row.post_key} not published — ${late ? "outside its hours (Task #441)" : row.status === "APPROVED" ? "approved but more than 90 min late" : "never approved"}`)
        await refresh(taken)
      }
    }
  }

  /**
   * A post still waiting at its time (founder, 20/10/2026): NOT published — an urgent reminder goes to the founder's
   * private chat (at its time, again an hour later), each claimed once, with [ ✅ អនុម័ត និងផ្សាយឥឡូវនេះ ]
   * [ ❌ ផ្អាកថ្ងៃនេះ ]. The card joins the post's previews, so his tap updates it and the «LCA Approval» card alike.
   */
  const remindFounder = (row: PostRow) => scoped(row, () => remindFounderNow(row))
  async function remindFounderNow(row: PostRow) {
    const r = d.remind
    const level = reminderLevel(row.publish_at, d.now())
    if (!r || row.status !== "PENDING" || level === 0 || (row.reminders ?? 0) >= level) return
    // A special event is the founder's own, sent a minute ago: no «ដល់ម៉ោងហើយ» at once — only the hour-later nudge.
    if (row.kind === "SPECIAL" && level < 2) return
    // Its hours are over (a morning post after 11:00): nothing to remind — it can no longer be published.
    if (!publishWindow(row.kind, d.now()).ok) return
    if (!(await r.claim(row.id, level))) return
    const { body } = await d.content(row)
    const title = body.split("\n").map((l) => l.trim()).find(Boolean)?.slice(0, 90) ?? ""
    const text = urgentReminderText({ kind: row.kind, title, publishAt: row.publish_at, level: level as 1 | 2 })
    const added: Preview[] = []
    for (const chat of await r.founderChats()) {
      const msg = await d.sendPreview(chat, null, text, urgentReminderButtons(row.id))
      if (msg) added.push({ chat, msg, photo: false })
    }
    if (added.length) await d.setPreviews(row.id, [...(row.previews ?? []), ...added])
    d.log(added.length ? "warn" : "error", `${row.kind} ${row.post_key} waiting at its time — urgent reminder ${level} sent to ${added.length} founder chat(s)`)
  }

  /** Every minute: schedule what is in its preview window, then publish what is due. */
  async function tick(day: string, minutes: number, hijriOf?: (day: string) => HijriDate | null) {
    // The Islamic channel's posts only when the Hijri calendar is given (the real tick); the same preview and gate.
    for (const p of [...plannedPosts(day, minutes), ...(hijriOf ? plannedIslamicPosts(day, minutes, hijriOf) : [])]) await schedulePost(p.kind, p.postKey, p.payload, atMinute(day, p.publishMinute))
    await processDue()
    await replaceDue()
    await checkVersions()
  }

  /**
   * REPLACE OLD WITH NEW (founder, 20/10/2026): an approved replacement is published first, then the old message is
   * deleted — the post is never missing; if the new one can't be sent, the old stays and it is tried again.
   */
  async function replaceDue() {
    const r = d.replace
    if (!r) return
    for (const row of await r.replaceTake()) {
      // A retired or live-feed kind is never republished, even when a 🔄 was tapped before it was retired
      // (20/10/2026 — the deleted channel quiz was retried every minute): left claimed, never sent.
      if (!REPLACEABLE(row.kind)) {
        d.log("warn", `${row.kind} ${row.post_key}: not replaceable — the 🔄 is ignored, nothing is published`)
        continue
      }
      // Into the published message, silently (Task #441) — never a delete and a new post at the bottom of the feed.
      let edited = false
      try {
        edited = await scoped(row, () => r.editInPlace(row, () => d.publish(row)))
      } catch (e) {
        d.log("error", `${row.kind} ${row.post_key}: the update could not be edited in: ${e instanceof Error ? e.message : String(e)}`)
      }
      const ids: Published = { telegram: row.telegram_message_id ?? null, facebook: row.facebook_post_id ?? null }
      // Done either way (no retry every minute): edited, or the published version stays exactly as it was.
      await r.replaceDone(row.id, true, ids, edited ? await r.contentHash(row) : (row.content_hash ?? null), false)
      // What is in the channel now, kept for the next «what changed» (Task #462).
      if (edited) await r.setHash(row.id, (await r.contentHash(row)) ?? "", await r.snapshot?.(row))
      d.log(edited ? "info" : "warn", `${row.kind} ${row.post_key} ${edited ? "updated in place" : "NOT updated — the published version stays; nothing new was posted"} · Telegram ${ids.telegram ?? "—"}`)
      await r.notify(replacedNote(row.kind, row.post_key, { edited, telegram: ids.telegram }))
    }
  }

  // Each published version is compared once per process (a deploy brings the new code — that is when it changes).
  const compared = new Map<number, string>()
  /** Today's published posts whose content is now different: the new version is previewed with [ 🔄 ] [ ❌ ]. */
  async function checkVersions() {
    const r = d.replace
    if (!r) return
    for (const row of await r.publishedToday()) {
      if (!row.content_hash || !REPLACEABLE(row.kind) || compared.get(row.id) === row.content_hash) continue
      if (row.replace_status === "APPROVED" || row.replace_status === "REPLACING") continue
      // A 🔄 still waiting when the content changed again (founder, 24/10/2026 — Task #485: the wording refined after the
      // first card): the newest version previewed once more after the deploy — either card's tap publishes what is current.
      const waiting = row.replace_status === "PENDING"
      compared.set(row.id, row.content_hash)
      const now = await r.contentHash(row)
      if (!now || now === row.content_hash || (!waiting && !(await r.replaceAsk(row.id)))) continue
      const sent = await scoped(row, async () => {
        const { png, body } = await d.content(row)
        // «✍️ ចំណុចកែប្រែ ៖ …» — against what went out (Task #462).
        const after = (await r.snapshot?.(row)) ?? { body, poster: null }
        const summary = changeSummary({ body: row.published_body ?? null, poster: row.published_poster ?? null }, { body: after.body ?? body, poster: after.poster })
        let n = 0
        for (const chat of await d.adminChats()) if (await d.sendPreview(chat, png, replacePreviewText(row.kind, body, summary), replaceButtons(row.id))) n++
        return n
      })
      d.log(sent ? "info" : "warn", `${row.kind} ${row.post_key}: a new version — the replacement preview sent to ${sent} chat(s)`)
    }
  }

  /** [ 🔄 ជំនួសដោយកំណែថ្មី ] / [ ❌ រក្សាកំណែចាស់ ] — an approver's tap (checked and audited in the database). */
  async function onReplaceCallback(cb: Callback) {
    const parsed = parseReplaceCallback(cb.data)
    const chat = cb.message?.chat
    const actor = chat?.type === "private" ? chat.id : cb.from?.id
    const r = d.replace
    if (!parsed || !chat || !actor || !r) return d.answer(cb.id, "")
    let status: string
    try {
      status = await r.replaceDecide(parsed.id, parsed.replace, actor)
    } catch (e) {
      return d.answer(cb.id, /super admin only/.test(e instanceof Error ? e.message : String(e)) ? "សម្រាប់អ្នកអនុម័តប៉ុណ្ណោះ។" : "មិនអាចរក្សាទុកបានទេ។ សូមសាកម្ដងទៀត។", true)
    }
    const who = [cb.from?.first_name, cb.from?.last_name].filter(Boolean).join(" ").trim() || (cb.from?.username ? `@${cb.from.username}` : "—")
    const at = kmClock(new Date(d.now()).toISOString())
    if (cb.message) {
      const line = status === "APPROVED" ? `🔄 បានយល់ព្រមឱ្យជំនួសដោយ៖ 👤 ${who} · ⏰ ${at}` : status === "KEPT" ? `❌ រក្សាកំណែចាស់ដោយ៖ 👤 ${who} · ⏰ ${at}` : "✅ បានសម្រេចរួចហើយ"
      await d.editPreview({ chat: chat.id, msg: cb.message.message_id, photo: Boolean(cb.message.photo) }, line, [])
    }
    if (status === "KEPT") {
      // The newer version was seen and kept out: not asked again for it.
      const row = await d.get(parsed.id)
      const hash = row ? await r.contentHash(row) : null
      if (hash) await r.setHash(parsed.id, hash)
      return d.answer(cb.id, "❌ រក្សាកំណែចាស់")
    }
    await d.answer(cb.id, status === "APPROVED" ? "🔄 កំពុងជំនួស…" : "បានសម្រេចរួចហើយ។")
    if (status === "APPROVED") await replaceDue()
  }

  /** [ ✅ យល់ព្រម ] / [ 🚀 ផុសភ្លាមៗ ] / [ ❌ ផ្អាកថ្ងៃនេះ ] — from a super admin: their private chat, or the marketing group (the person who tapped is checked). */
  async function onCallback(cb: Callback) {
    if (isReplaceCallback(cb.data)) return onReplaceCallback(cb)
    const parsed = parseScheduledPostCallback(cb.data)
    const chat = cb.message?.chat
    const actor = chat?.type === "private" ? chat.id : cb.from?.id
    if (!parsed || !chat || !actor) return d.answer(cb.id, "")
    // ✏️ edits, never decides (founder, 21/10/2026): a prompt under the card; the approver's reply becomes the caption.
    if (parsed.action === "edit") {
      // Answered first (Task #459): the button stops spinning at once, so it is not tapped again; one prompt per card.
      await d.answer(cb.id, "✏️ សូម Reply ជាមួយអត្ថបទថ្មី")
      if (cb.message) await d.promptEdit?.(chat.id, cb.message.message_id)
      return
    }
    // ✅ on a post whose time has passed (held, waiting for a tap — founder, 21/10/2026): published at once. Approved
    // only, the timer would expire it once 90 minutes late and the approval would be lost.
    if (parsed.action === "approve") {
      const current = await d.get(parsed.id)
      if (current && d.now() >= Date.parse(current.publish_at)) parsed.action = "publish"
    }
    // Outside the post's hours, a ✅ / 🚀 publishes nothing (Task #441): the morning posts until 11:00, the bedtime
    // ones 19:00–23:00 — the card stays as it is and the approver is told why.
    if (parsed.action === "publish") {
      const current = await d.get(parsed.id)
      const window = current ? publishWindow(current.kind, d.now()) : ({ ok: true } as const)
      if (!window.ok) return d.answer(cb.id, windowRefusal(window.reason), true)
    }
    let taken: PostRow | null
    try {
      taken = await d.take(parsed.id, parsed.action === "publish" ? "PUBLISHED" : parsed.action === "approve" ? "APPROVED" : "PAUSED", actor)
    } catch (e) {
      return d.answer(cb.id, /super admin only/.test(e instanceof Error ? e.message : String(e)) ? "សម្រាប់ Super Admin ប៉ុណ្ណោះ។" : "មិនអាចរក្សាទុកបានទេ។ សូមសាកម្ដងទៀត។", true)
    }
    if (!taken) {
      const row = await d.get(parsed.id)
      const why = row?.status === "PUBLISHED" ? "✅ បានផ្សាយរួចហើយ។" : row?.status === "PAUSED" ? "❌ បានផ្អាករួចហើយ។" : row?.status === "EXPIRED" ? "⌛ ផុតពេលហើយ។" : "រកមិនឃើញការផ្សាយនេះទេ។"
      if (row) await refresh(row)
      return d.answer(cb.id, why, true)
    }
    // The card names who decided and when, for every approver in «LCA Approval» (founder, 20/10/2026).
    const how = parsed.action === "publish" ? "publish" : parsed.action === "approve" ? "approve" : "pause"
    const tgId = cb.from?.id ?? actor
    const name = [cb.from?.first_name, cb.from?.last_name].filter(Boolean).join(" ").trim() || null
    const username = cb.from?.username ?? null
    await d.setDecider?.(taken.id, tgId, name, username, how)
    taken = { ...taken, decided_name: name, decided_username: username, decided_at: new Date(d.now()).toISOString(), decided_how: how }
    if (parsed.action === "publish") {
      await d.answer(cb.id, "🚀 កំពុងផ្សាយ…")
      await publishTaken(taken, "founder")
    } else if (parsed.action === "approve") {
      await d.answer(cb.id, "✅ បានយល់ព្រម — នឹងផ្សាយតាមម៉ោង")
      await refresh(taken)
    } else {
      await d.answer(cb.id, "❌ បានផ្អាក")
      await refresh(taken)
    }
    // Decided: any ✏️ prompt still open under its cards is deleted (Task #459) — nothing left to reply to.
    for (const p of taken.previews ?? []) await d.promptDone?.(p.chat, p.msg)
  }

  return { tick, processDue, schedulePost, onCallback, replaceDue, checkVersions, refresh }
}

// ─── The real bot ────────────────────────────────────────────────────────────

/** A holy-day post on the Sil day itself (not the eve): its poster content (lib/sil-poster.ts), else null. */
function silDayOf(row: PostRow) {
  if (row.kind !== "HOLYDAY" || !row.post_key.startsWith("holy-day-today")) return null
  const day = String(row.payload.day ?? row.post_key.slice(-10))
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? silPosterContent(day) : null
}

const stripHtml = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")

function holidayOf(row: PostRow) {
  const m = holidayMoment(String(row.payload.day))
  return m && m.stage === row.payload.stage ? m : null
}

/** A royal or national commemoration (royalNumerals): its card and post keep the Khmer numerals (Task #440). */
function royalRow(row: Pick<PostRow, "kind" | "payload">): boolean {
  if (row.kind !== "NATIONAL_DAY") return false
  const d = nationalDayByKey(String(row.payload.key))
  return Boolean(d && royalNumerals(d))
}

const realDeps = (): SchedulerDeps => ({
  scope: (row, fn) => (royalRow(row) ? withKhmerDigits(fn) : fn()),
  quiet: (row, fn) => (silentPost(row.kind) ? quietly(fn) : fn()),
  async schedule(kind, postKey, payload, publishAt) {
    const { data, error } = await botDb().rpc("bot_post_schedule", { p_key: botKey(), p_kind: kind, p_post_key: postKey, p_payload: payload, p_publish_at: publishAt })
    if (error) logEvent("error", "scheduled-posts", `Schedule ${kind} ${postKey} failed: ${error.message}`, { fold: true })
    return (data as (PostRow & { created: boolean }) | null) ?? null
  },
  async take(id, status, chatId) {
    const { data, error } = await botDb().rpc("bot_post_take", { p_key: botKey(), p_id: id, p_status: status, p_chat_id: chatId ?? null })
    if (error) throw new Error(error.message)
    const row = data as PostRow | null
    return row?.id ? row : null
  },
  async recordIds(id, ids) {
    const { error } = await botDb().rpc("bot_post_record_ids", { p_key: botKey(), p_id: id, p_telegram: ids.telegram, p_facebook: ids.facebook })
    if (error) logEvent("warn", "scheduled-posts", `Post ${id}: ids not recorded: ${error.message}`, { fold: true })
  },
  async setDecider(id, tg, name, username, how) {
    const { error } = await botDb().rpc("bot_post_set_decider", { p_key: botKey(), p_id: id, p_tg: tg, p_name: name, p_username: username, p_how: how })
    if (error) logEvent("warn", "scheduled-posts", `Post ${id}: decider not recorded: ${error.message}`, { fold: true })
  },
  async get(id) {
    const { data } = await botDb().rpc("bot_post_get", { p_key: botKey(), p_id: id })
    const row = data as PostRow | null
    return row?.id ? row : null
  },
  async due() {
    const { data } = await botDb().rpc("bot_posts_due", { p_key: botKey() })
    return (data as PostRow[] | null) ?? []
  },
  async setPreviews(id, previews) {
    await botDb().rpc("bot_post_set_previews", { p_key: botKey(), p_id: id, p_previews: previews })
  },
  // The marketing chat (or topic) when set, else the super admins' private chats (lib/chat-route.ts).
  adminChats: () => marketingChats(),
  async content(row) {
    // The morning post and the holiday notes always preview as their poster; a drawing failure is
    // logged and the preview still goes out (as text) so the founder is never left without one.
    const poster = (draw: () => Buffer) => {
      try {
        return draw()
      } catch (e) {
        logEvent("error", "scheduled-posts", `Poster for ${row.kind} ${row.post_key} failed: ${e instanceof Error ? e.message : String(e)}`)
        return null
      }
    }
    const day = String(row.payload.day ?? "")
    switch (row.kind) {
      case "MORNING":
        return { png: poster(() => morningPoster(day)), body: stripHtml(morningText(day)) }
      case "HOLIDAY": {
        const m = holidayOf(row)
        return { png: m ? poster(() => holidayPoster(m)) : null, body: m ? stripHtml(holidayPostHtml(m)) : "—" }
      }
      case "EVENING":
        return { png: null, body: stripHtml(eveningText(day)) }
      case "SPOTLIGHT":
        return { png: poster(() => spotlightPoster()), body: stripHtml(spotlightHtml()) }
      case "BULLETIN":
      case "RATES":
        return { png: null, body: stripHtml(await bulletinPreview(row.kind)) }
      case "POSTER": {
        const p = posterPreview(String(row.payload.key))
        return { png: p?.png ?? null, body: p?.caption ?? "—" }
      }
      case "HOLYDAY": {
        const sil = silDayOf(row)
        if (sil) await silPosterReady
        return { png: sil ? poster(() => renderSilPoster(sil)) : null, body: String(row.payload.text ?? "—") }
      }
      case "DILEMMA": {
        // Text only: the canvas poster is experimental and off (DILEMMA_POSTERS_ENABLED — founder, 20/10/2026).
        const d = dilemmaOfDay(day)
        await posterAssetsReady
        return { png: DILEMMA_POSTERS_ENABLED && d.poster ? poster(() => renderDilemmaPoster(d.poster!).png) : null, body: dilemmaPostText(d) }
      }
      case "FAMILIAR": {
        // «ធ្លាប់ទេ?» on the approved tip poster (v3): the pain as the headline, the app's answer as the gold takeaway.
        const f = familiarOfDay(day)
        await posterAssetsReady
        return { png: poster(() => tipPoster(familiarPoster(f), day, { tag: FAMILIAR_TAG })), body: familiarPostText(f) }
      }
      case "SPECIAL": {
        // «ព្រឹត្តិការណ៍ពិសេស» (founder, 2/12/2026): the founder's photo in the branded frame, his words as the caption.
        const png = await specialPng(row)
        return { png, body: String(row.payload.text ?? "—") + (png ? "" : "\n\nℹ️ មិនអាចទាញរូបពី Telegram បានទេ — សូមផ្ញើរូបម្ដងទៀត។") }
      }
      case "NATIONAL_DAY": {
        // A national day or royal ceremony (founder, 20/10/2026): the poster and its caption.
        const d = nationalDayByKey(String(row.payload.key))
        const day = String(row.payload.day ?? "")
        if (!d) return { png: null, body: "—" }
        await nationalAssetsReady
        // The approver is told when an official portrait the day should carry is not on the server yet.
        const missing = d.assets?.portrait && !monumentLayout(d) && !nationalAssetsFor(d).portrait ? "\n\nℹ️ មិនទាន់មានព្រះឆាយាល័ក្ខណ៍ផ្លូវការលើ Server ទេ (public/images/holidays) — ផ្ទាំងនេះជាអក្សរ។" : ""
        // …and when the founder's photographic backdrop is not there yet (the plain emerald is used, never clipart).
        const noBackdrop = d.assets?.backdrop && !nationalAssetsFor(d).backdrop ? "\n\nℹ️ មិនទាន់មានផ្ទាំងខាងក្រោយរូបថតផ្លូវការ (bg_royal_coronation.jpg) — ប្រើពណ៌បៃតងធម្មតា។" : ""
        const credit = portraitCredit(d)
        const dateNote = nationalDateNote(d)
        return { png: poster(() => nationalDayPoster(d, day).png), body: nationalCaptionText(d, day) + (credit ? `\n${credit}` : "") + missing + noBackdrop + (dateNote ? `\n\n${dateNote}` : "") }
      }
      case "FUEL": {
        // The fuel price poster (founder, 21/10/2026 — «text-only fuel posts get low reach»), with the post as its caption.
        const f = await fuelPosterOf(row)
        if (f) await posterAssetsReady
        return { png: f ? poster(() => fuelPoster(f)) : null, body: (await fuelTextOf(row)) ?? String(row.payload.telegram ?? "—") }
      }
      case "ISLAMIC_BULLETIN":
        return { png: null, body: stripHtml((await islamicBulletinNow()) ?? "—") }
      case "ISLAMIC_MORNING":
      case "ISLAMIC_DAILY":
      case "ISLAMIC_JUMUAH":
      case "ISLAMIC_IFTAR":
      case "ISLAMIC_FAST":
      case "ISLAMIC_NIGHT": {
        // The poster the channel will get, with its caption (founder, 18/10/2026: never text-only).
        const c = await islamicContent(row.kind, day)
        await islamicPosterReady
        return { png: poster(() => islamicPoster(c)), body: stripHtml(islamicCaptionHtml(c)), review: c.review }
      }
      default:
        return { png: null, body: String(row.payload.telegram ?? "—") }
    }
  },
  targets(row) {
    // The Islamic channel's own posts: there only, never the general channel or the Page — also the Islamic holidays.
    if (channelFor(row.kind) === "islamic" || islamicNationalDay(row)) return { telegram: islamicChannelConfigured(), facebook: false, channel: "islamic" }
    const fb = Boolean(facebookConfig())
    const telegram = communityChannelConfigured()
    if (row.kind === "MORNING") return { telegram, facebook: fb && shouldPublishToFacebook({ kind: "morning" }) }
    if (row.kind === "NATIONAL_DAY") return { telegram, facebook: fb && shouldPublishToFacebook({ kind: "national" }) }
    if (row.kind === "HOLIDAY") return { telegram, facebook: fb && shouldPublishToFacebook({ kind: "holiday" }) }
    if (row.kind === "SPOTLIGHT") return { telegram, facebook: fb && shouldPublishToFacebook({ kind: "spotlight" }) }
    if (row.kind === "DILEMMA") return { telegram, facebook: fb && shouldPublishToFacebook({ kind: "dilemma" }) }
    if (row.kind === "FAMILIAR") return { telegram, facebook: fb && shouldPublishToFacebook({ kind: "familiar" }) }
    if (row.kind === "SPECIAL") return { telegram, facebook: fb && shouldPublishToFacebook({ kind: "special" }) }
    // The Sil day post publishes on its own now (founder, 2/11/2026), so it reaches the channel only — the Page stays behind a tap.
    if (row.kind === "EVENING" || row.kind === "BULLETIN" || row.kind === "RATES" || row.kind === "POSTER" || row.kind === "HOLYDAY") return { telegram, facebook: false }
    return { telegram: telegram && Boolean(row.payload.telegram), facebook: fb && Boolean(row.payload.facebook) }
  },
  async publish(row) {
    // Called only for a post the database let leave PENDING / APPROVED by the founder's decision
    // (bot_post_take): the approval that opens the channel and the Page.
    const approval = founderApproved(`${row.kind} ${row.post_key}`)
    // One routing rule (lib/islamic-channel.ts channelFor): Islamic posts → @LuyChlatIslamic, all else → the general channel.
    const islamic = channelFor(row.kind) === "islamic" || islamicNationalDay(row)
    const chat = islamic ? islamicChannel(approval) : communityChannel(approval)
    const buttons = await getChannelPostButtons()
    const ids: Published = { telegram: null, facebook: null }
    const sentText = async (text: string, html: boolean) => {
      const res = await tg<{ message_id: number }>("sendMessage", { chat_id: chat, text, ...(html ? { parse_mode: "HTML" } : {}), disable_web_page_preview: true, ...buttons })
      return res.ok && res.result ? res.result.message_id : null
    }
    // An edited caption (an approver's reply to the card, founder 20/10/2026): the post's own poster, its channel and
    // the Page as usual, with the approver's words — and the standard footer where the post has one.
    if (row.payload.caption) {
      const nationalDay = row.kind === "NATIONAL_DAY" ? nationalDayByKey(String(row.payload.key)) : null
      if (nationalDay && !holidayRouteAllowed(nationalDay, islamic ? "islamic" : "community")) return ids
      const { png } = await this.content(row)
      const targets = this.targets(row)
      const footer = FOOTER_KINDS.has(row.kind) ? (platform: "telegram" | "facebook") => postFooter(islamic ? "islamic" : "community", platform) : null
      const words = String(row.payload.caption)
      // HTML on Telegram (the footer's inline links): the approver's words escaped, the footer as it is.
      const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      const tgText = footer ? withFooter(esc(words), footer("telegram"), png ? 1024 : 4096) : esc(words)
      const fbText = footer ? withFooter(words, footer("facebook"), 60_000) : words
      if (chat && targets.telegram) ids.telegram = png ? ((await sendPosterPhoto(chat, png, tgText, { reply_markup: buttons.reply_markup })) ?? (await sentText(tgText, true))) : await sentText(tgText, true)
      if (!islamic && targets.facebook && facebookConfig()) {
        const fb = await publishLogged(`${row.kind} ${row.post_key} (edited caption)`, () => (png ? publishPhotoToFacebook(approval, png, fbText) : publishTextToFacebook(approval, fbText)), fbLog)
        if (fb?.ok) ids.facebook = fb.postId
      }
      if (row.kind === "MORNING") {
        const { data: first } = await botDb().rpc("bot_claim_daily", { p_key: botKey(), p_job: "push-morning", p_day: String(row.payload.day) })
        if (first === true) await sendMorningPush()
      }
      return ids
    }
    if (row.kind === "NATIONAL_DAY") {
      // The commemoration poster: the community channel and the Page, once approved (founder, 20/10/2026).
      const d = nationalDayByKey(String(row.payload.key))
      const day = String(row.payload.day ?? "")
      if (!d) return ids
      // STRICT RELIGIOUS SEPARATION (founder, 20/10/2026): a holiday reaches only its allowed channels — never a
      // Buddhist, Chinese or civic day in @LuyChlatIslamic, never an Islamic day in the general channel or on the Page.
      if (!holidayRouteAllowed(d, islamic ? "islamic" : "community")) {
        logEvent("error", "scheduled-posts", `${d.key}: refused — not allowed on the ${islamic ? "Islamic" : "general"} channel (religious separation)`)
        return ids
      }
      await nationalAssetsReady
      const png = nationalDayPoster(d, day).png
      // The photo's credit, as its licence asks (README.txt).
      const credit = portraitCredit(d)
      const html = nationalCaptionHtml(d, day) + (credit ? `\n${credit}` : "")
      if (chat) ids.telegram = (await sendPosterPhoto(chat, png, html, { reply_markup: buttons.reply_markup })) ?? (await sentText(html, true))
      if (holidayRouteAllowed(d, "facebook") && facebookConfig() && shouldPublishToFacebook({ kind: "national" })) {
        const fb = await publishLogged(`national day ${d.key} ${day}`, () => publishPhotoToFacebook(approval, png, nationalCaptionText(d, day) + (credit ? `\n${credit}` : "")), fbLog)
        if (fb?.ok) ids.facebook = fb.postId
      }
      return ids
    }
    if (row.kind === "ISLAMIC_BULLETIN") {
      // The Islamic market bulletin (founder, 20/10/2026): @LuyChlatIslamic only — never the general channel.
      const text = await islamicBulletinNow()
      if (chat && text) ids.telegram = await sentText(text, true)
      return ids
    }
    if (islamic) {
      // Never a lesson without its story context (founder, 25/10/2026 — Task #498, Nuryerny Ahmad's standard).
      if (row.kind === "ISLAMIC_DAILY" && !dailyLessonReady(String(row.payload.day))) {
        logEvent("error", "scheduled-posts", `ISLAMIC_DAILY ${row.post_key}: refused — the lesson has no story context (Task #498)`)
        return ids
      }
      // The poster with its caption (text only if the image can't be sent, so the post is never lost).
      const c = await islamicContent(row.kind as IslamicKind, String(row.payload.day))
      await islamicPosterReady
      // The Islamic footer (the Islamic channel and hashtags — never the general community; lib/post-footer.ts).
      const caption = withFooter(islamicCaptionHtml(c), postFooter("islamic"))
      if (chat) ids.telegram = (await sendPosterPhoto(chat, islamicPoster(c), caption, { reply_markup: buttons.reply_markup })) ?? (await sentText(caption, true))
      return ids
    }
    if (row.kind === "MORNING") {
      const day = String(row.payload.day)
      const caption = withFooter(morningText(day), postFooter("community"))
      if (chat) ids.telegram = (await sendPosterPhoto(chat, morningPoster(day), caption, { reply_markup: buttons.reply_markup })) ?? (await sentText(caption, true))
      if (facebookConfig() && shouldPublishToFacebook({ kind: "morning" })) {
        const fb = await publishMorningToFacebook(approval, day)
        if (fb?.ok) ids.facebook = fb.postId
      }
      // Phones that turned on notifications: the same quote, only now that it is published (a pause
      // stops it too) and once a day. The in-app ☀️ card follows the same status (morning_post_published).
      const { data: first } = await botDb().rpc("bot_claim_daily", { p_key: botKey(), p_job: "push-morning", p_day: day })
      if (first === true) await sendMorningPush()
      return ids
    }
    if (row.kind === "HOLIDAY") {
      const m = holidayOf(row)
      if (!m) return ids
      // The poster with the note as its caption (text only if the image can't be sent).
      const png = holidayPoster(m)
      const caption = withFooter(holidayPostHtml(m), postFooter("community"))
      if (chat) ids.telegram = (await sendPosterPhoto(chat, png, caption, { reply_markup: buttons.reply_markup })) ?? (await sentText(caption, true))
      if (facebookConfig() && shouldPublishToFacebook({ kind: "holiday" })) {
        const { title, body } = holidayMessage(m)
        const fb = await publishLogged(`holiday note (${row.post_key})`, () => publishPhotoToFacebook(approval, png, facebookHolidayMessage(title, body)), fbLog)
        if (fb?.ok) ids.facebook = fb.postId
      }
      return ids
    }
    if (row.kind === "EVENING") {
      // A light text message with ONE button to the bot (lib/evening-reminder.ts eveningButtons).
      if (chat) {
        const res = await tg<{ message_id: number }>("sendMessage", {
          chat_id: chat,
          text: withFooter(eveningText(String(row.payload.day)), postFooter("community"), 4096),
          parse_mode: "HTML",
          disable_web_page_preview: true,
          reply_markup: eveningButtons(),
        })
        ids.telegram = res.ok && res.result ? res.result.message_id : null
      }
      return ids
    }
    if (row.kind === "SPOTLIGHT") {
      const png = spotlightPoster()
      if (chat) ids.telegram = (await sendPosterPhoto(chat, png, spotlightHtml(), { reply_markup: buttons.reply_markup })) ?? (await sentText(spotlightHtml(), true))
      if (facebookConfig() && shouldPublishToFacebook({ kind: "spotlight" })) {
        const fb = await publishLogged("weekly spotlight", () => publishPhotoToFacebook(approval, png, spotlightCaption()), fbLog)
        if (fb?.ok) ids.facebook = fb.postId
      }
      return ids
    }
    if (row.kind === "BULLETIN" || row.kind === "RATES") {
      ids.telegram = await publishBulletin(approval, row.kind)
      return ids
    }
    if (row.kind === "POSTER") {
      ids.telegram = await publishFestivalPoster(approval, String(row.payload.key))
      return ids
    }
    if (row.kind === "DILEMMA") {
      // The poster with the text as its caption (or the text alone) on the community channel and the Facebook Page.
      const d = dilemmaOfDay(String(row.payload.day))
      // HTML on Telegram (the footer's inline links): the dilemma's own words escaped, the footer as it is.
      const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      const text = withFooter(esc(dilemmaPostText(d)), postFooter("community"), 4096)
      const fbText = withFooter(dilemmaPostText(d), postFooter("community", "facebook"), 60_000)
      await posterAssetsReady
      const png = DILEMMA_POSTERS_ENABLED && d.poster ? renderDilemmaPoster(d.poster).png : null
      if (chat) ids.telegram = png ? ((await sendPosterPhoto(chat, png, text, { reply_markup: buttons.reply_markup })) ?? (await sentText(text, true))) : await sentText(text, true)
      if (facebookConfig() && shouldPublishToFacebook({ kind: "dilemma" })) {
        const fb = await publishLogged(`money dilemma (${row.post_key})`, () => (png ? publishPhotoToFacebook(approval, png, fbText) : publishTextToFacebook(approval, fbText)), fbLog)
        if (fb?.ok) ids.facebook = fb.postId
      }
      return ids
    }
    if (row.kind === "FAMILIAR") {
      // «ធ្លាប់ទេ?»: the poster with its caption on the community channel and the Facebook Page.
      const f = familiarOfDay(String(row.payload.day))
      const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      const text = withFooter(esc(familiarPostText(f)), postFooter("community"), 1024)
      const fbText = withFooter(familiarPostText(f), postFooter("community", "facebook"), 60_000)
      await posterAssetsReady
      const png = tipPoster(familiarPoster(f), String(row.payload.day), { tag: FAMILIAR_TAG })
      if (chat) ids.telegram = (await sendPosterPhoto(chat, png, text, { reply_markup: buttons.reply_markup })) ?? (await sentText(text, true))
      if (facebookConfig() && shouldPublishToFacebook({ kind: "familiar" })) {
        const fb = await publishLogged(`familiar (${row.post_key})`, () => publishPhotoToFacebook(approval, png, fbText), fbLog)
        if (fb?.ok) ids.facebook = fb.postId
      }
      return ids
    }
    if (row.kind === "SPECIAL") {
      // «ព្រឹត្តិការណ៍ពិសេស»: the poster with the founder's words on the community channel and the Facebook Page — never
      // @LuyChlatIslamic (channelFor). No poster (the photo can't be fetched) → nothing is published; the card says so.
      const png = await specialPng(row)
      if (!png) {
        logEvent("error", "scheduled-posts", `SPECIAL ${row.post_key}: NOT published — the photo could not be fetched from Telegram`)
        return ids
      }
      const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      const words = String(row.payload.text ?? "")
      const text = withFooter(esc(words), postFooter("community"), 1024)
      const fbText = withFooter(words, postFooter("community", "facebook"), 60_000)
      if (chat) ids.telegram = await sendPosterPhoto(chat, png, text, { reply_markup: buttons.reply_markup })
      if (facebookConfig() && shouldPublishToFacebook({ kind: "special" })) {
        const fb = await publishLogged(`special (${row.post_key})`, () => publishPhotoToFacebook(approval, png, fbText), fbLog)
        if (fb?.ok) ids.facebook = fb.postId
      }
      return ids
    }
    if (row.kind === "HOLYDAY") {
      // A Buddhist post: the community channel (`chat` — never @LuyChlatIslamic, channelFor) and, on the Sil day, the Page.
      const sil = silDayOf(row)
      if (sil) {
        await silPosterReady
        const png = renderSilPoster(sil)
        const caption = String(row.payload.text ?? sil.title)
        if (chat) ids.telegram = (await sendPosterPhoto(chat, png, caption)) ?? (await sentText(caption, false))
        if (facebookConfig() && shouldPublishToFacebook({ kind: "silday" })) {
          const fb = await publishLogged(`Sil day poster (${row.post_key})`, () => publishPhotoToFacebook(approval, png, caption), fbLog)
          if (fb?.ok) ids.facebook = fb.postId
        }
        return ids
      }
      if (chat && row.payload.text) ids.telegram = await sentText(String(row.payload.text), false)
      return ids
    }
    if (row.kind === "FUEL") {
      // The poster with the post and the standard footer (founder, 21/10/2026) — the text alone if no poster can be drawn.
      const { png } = await this.content(row)
      // The words from the stored prices (the old «✨ ចុះឈ្មោះ…» line gone), with the compact footer and «#FuelPrice».
      const words = (await fuelTextOf(row)) ?? String(row.payload.telegram ?? "")
      const caption = fuelCaption(words, "telegram", Boolean(png))
      if (chat && words) ids.telegram = png ? ((await sendPosterPhoto(chat, png, caption, { reply_markup: buttons.reply_markup })) ?? (await sentText(fuelCaption(words, "telegram", false), true))) : await sentText(caption, true)
      const fbText = row.payload.facebook ? fuelCaption(words, "facebook") : null
      if (fbText && facebookConfig()) {
        const fb = await publishLogged("fuel price change", () => (png ? publishPhotoToFacebook(approval, png, fbText) : publishTextToFacebook(approval, fbText)), fbLog)
        if (fb?.ok) ids.facebook = fb.postId
      }
      return ids
    }
    if (chat && row.payload.telegram) ids.telegram = await sentText(row.payload.telegram, false)
    const fbMessage = row.payload.facebook
    if (fbMessage && facebookConfig()) {
      const fb = await publishLogged("fuel price change", () => publishTextToFacebook(approval, fbMessage), fbLog)
      if (fb?.ok) ids.facebook = fb.postId
    }
    return ids
  },
  async sendPreview(chat, png, text, buttons) {
    const reply_markup = { inline_keyboard: buttons }
    if (png) {
      const id = await sendPosterPhoto(chat, png, text.slice(0, 1024), { reply_markup })
      if (id) return id
      // The poster could not be attached (the reason is logged): the card still goes, as text with a note — an approval
      // is never left missing (founder, 22/10/2026 — the 23/10 card).
      text = `⚠️ មិនអាចភ្ជាប់រូប Poster បានទេ — កាតនេះជាអត្ថបទ (Poster នឹងផ្សាយដូចមុន)។

${text}`
    }
    const res = await tg<{ message_id: number }>("sendMessage", { chat_id: chat, text: text.slice(0, 4096), disable_web_page_preview: true, reply_markup })
    return res.ok && res.result ? res.result.message_id : null
  },
  async promptEdit(chat, cardMsg) {
    // One prompt per card (Task #459 — promptStep): a repeat tap within 5 s does nothing; a later one replaces the prompt.
    const key = `${chat}:${cardMsg}`
    const open = PROMPT_OF_CARD.get(key)
    const step = promptStep(open, Date.now())
    if (step === "skip") return
    PROMPT_OF_CARD.set(key, { msg: -1, at: Date.now() }) // claimed before the send: a tap during it is a repeat
    if (step === "replace" && open && open.msg > 0) await dropPrompt(chat, open.msg)
    const res = await tg<{ message_id: number }>("sendMessage", {
      chat_id: chat,
      text: "✏️ សូម Reply លើសារនេះ ជាមួយអត្ថបទថ្មីទាំងស្រុង — កាតនឹងប្តូរភ្លាមៗ។",
      reply_to_message_id: cardMsg,
      reply_markup: { force_reply: true, selective: true, input_field_placeholder: "អត្ថបទថ្មី…" },
    })
    if (res.ok && res.result) {
      rememberEditPrompt(chat, res.result.message_id, cardMsg)
      PROMPT_OF_CARD.set(key, { msg: res.result.message_id, at: Date.now() })
    } else PROMPT_OF_CARD.delete(key)
  },
  // A card decided (✅ / 🚀 / ❌): its open prompt is deleted — nothing left to reply to.
  async promptDone(chat, cardMsg) {
    const open = PROMPT_OF_CARD.get(`${chat}:${cardMsg}`)
    PROMPT_OF_CARD.delete(`${chat}:${cardMsg}`)
    if (open && open.msg > 0) await dropPrompt(chat, open.msg)
  },
  async editPreview(p, text, buttons, png) {
    const reply_markup = { inline_keyboard: buttons }
    // A new poster: the image, caption and buttons in one edit; if Telegram refuses (logged), the caption as before.
    if (p.photo && png && (await sendPosterPhoto(p.chat, png, text.slice(0, 1024), { messageId: p.msg, reply_markup }))) return
    if (p.photo) await tg("editMessageCaption", { chat_id: p.chat, message_id: p.msg, caption: text.slice(0, 1024), reply_markup })
    else await tg("editMessageText", { chat_id: p.chat, message_id: p.msg, text, disable_web_page_preview: true, reply_markup })
  },
  async answer(callbackId, text, alert = false) {
    await tg("answerCallbackQuery", { callback_query_id: callbackId, ...(text ? { text: text.slice(0, 190), show_alert: alert } : {}) })
  },
  now: () => Date.now(),
  log: (level, message) => logEvent(level, "scheduled-posts", message),
})

/** REPLACE OLD WITH NEW on the real bot: the database (migration 20270200000000), the channel and the Page. */
function withReplace(base: SchedulerDeps): SchedulerDeps {
  const rows = (data: unknown) => ((data as PostRow[] | null) ?? []).filter((r) => r?.id)
  const replace: ReplaceDeps = {
    async publishedToday() {
      const { data } = await botDb().rpc("bot_posts_published_today", { p_key: botKey() })
      return rows(data)
    },
    async contentHash(row) {
      if (!REPLACEABLE(row.kind)) return null
      const { png, body } = await base.content(row)
      return createHash("sha256").update(png ?? Buffer.alloc(0)).update(body).digest("hex")
    },
    async setHash(id, hash, snapshot) {
      await botDb().rpc("bot_post_set_hash", { p_key: botKey(), p_id: id, p_hash: hash, p_body: snapshot?.body ?? null, p_poster: snapshot?.poster ?? null })
    },
    async snapshot(row) {
      const { png, body } = await base.content(row)
      return { body, poster: png ? createHash("sha256").update(png).digest("hex").slice(0, 16) : null }
    },
    async replaceAsk(id) {
      const { data } = await botDb().rpc("bot_post_replace_ask", { p_key: botKey(), p_id: id })
      return data === true
    },
    async replaceDecide(id, replace, chatId) {
      const { data, error } = await botDb().rpc("bot_post_replace_decide", { p_key: botKey(), p_id: id, p_replace: replace, p_chat_id: chatId })
      if (error) throw new Error(error.message)
      return String(data)
    },
    async replaceTake() {
      const { data } = await botDb().rpc("bot_post_replace_take", { p_key: botKey() })
      return rows(data)
    },
    async editInPlace(row, publish) {
      // The update was approved (bot_post_replace_decide, or the founder's own instruction — audited). The very routing
      // publish uses (the Islamic bulletin and Islamic national days are on the Islamic channel — 21/10/2026).
      const approval = founderApproved(`update ${row.kind} ${row.post_key} in place`)
      const islamic = channelFor(row.kind) === "islamic" || islamicNationalDay(row)
      const chat = islamic ? islamicChannel(approval) : communityChannel(approval)
      if (!chat || !row.telegram_message_id) return false
      const { edited } = await editingMessage({ chat, messageId: row.telegram_message_id, facebookPostId: row.facebook_post_id ?? null }, publish)
      return edited.telegram
    },
    async replaceDone(id, ok, ids, hash, removed) {
      await botDb().rpc("bot_post_replace_done", { p_key: botKey(), p_id: id, p_ok: ok, p_telegram: ids.telegram, p_facebook: ids.facebook, p_hash: hash, p_old_removed: removed })
    },
    async notify(text) {
      let sent = 0
      for (const chat of await founderChats()) if ((await tg("sendMessage", { chat_id: chat, text, disable_web_page_preview: true })).ok) sent++
      logEvent("info", "scheduled-posts", `Replacement note sent to ${sent} chat(s)`)
    },
  }
  const remind = {
    async claim(id: number, level: number) {
      const { data } = await botDb().rpc("bot_post_remind_claim", { p_key: botKey(), p_id: id, p_level: level })
      return data === true
    },
    // The founder's private chat only — never «LCA Approval» (the group already has the card).
    founderChats: () => founderChats(),
  }
  // Anti-flood (Task #441): the channel's last broadcast — this process's own sends, and today's published posts (their
  // time, or the 🚀 tap's) so a restart does not forget the last one.
  const channelOf = (row: PostRow) => (channelFor(row.kind) === "islamic" || islamicNationalDay(row) ? "islamic" : "community")
  const lastBroadcast = async (channel: string) => {
    const now = Date.now()
    const times = (await replace.publishedToday())
      .filter((r) => channelOf(r) === channel && r.telegram_message_id)
      .map((r) => Math.max(Date.parse(r.publish_at), r.decided_how === "publish" && r.decided_at ? Date.parse(r.decided_at) : 0))
      .filter((t) => Number.isFinite(t) && t <= now)
    const mine = sentAt.get(channel)
    return times.length || mine ? Math.max(...times, mine ?? 0) : null
  }
  const noteBroadcast = (channel: string, at: number) => void sentAt.set(channel, at)
  return { ...base, replace, remind, channelOf, lastBroadcast, noteBroadcast }
}

/** When each public channel last got a broadcast from this process (anti-flood, Task #441). */
const sentAt = new Map<string, number>()

// ─── The Islamic channel's posts ──────────────────────────────────────────────────────────────────

let hijriOffsetCache: { value: number; at: number } | null = null
/** The admin's Hijri offset (Super Admin › Islamic defaults), cached for 30 minutes — the same day as in the app. */
async function hijriOffset(): Promise<number> {
  if (hijriOffsetCache && Date.now() - hijriOffsetCache.at < 30 * 60_000) return hijriOffsetCache.value
  const { data } = await botDb().rpc("bot_islamic_defaults", { p_key: botKey() })
  const value = Number((data as { hijri_offset?: string } | null)?.hijri_offset ?? 0) || 0
  hijriOffsetCache = { value, at: Date.now() }
  return value
}

/** One Islamic post's content (poster and caption), with the admin's Hijri offset. */
async function islamicContent(kind: IslamicKind, day: string) {
  const offset = await hijriOffset()
  const tomorrow = new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
  return withVerse(islamicPostContent(kind, day, toHijri(dateOf(day), offset), toHijri(dateOf(tomorrow), offset)))
}

/**
 * The lesson's / Jumu'ah's cited verse in the official Khmer translation, unmodified (founder, 22/10/2026 — Task #460):
 * one to three verses from QuranEnc, with «(ស៊ូរ៉ាត់ … : អាយ៉ាត់ …)» — only when the whole caption, footer included, still
 * fits a photo caption (1,024). Unreadable or too long: the post as before, with its link to the verse.
 */
async function withVerse(c: IslamicPostContent): Promise<IslamicPostContent> {
  if (c.kind !== "ISLAMIC_DAILY" && c.kind !== "ISLAMIC_JUMUAH") return c
  const ref = quranRefOf(c.source.url)
  if (!ref || ref.to - ref.from > 2) return c
  const verses = await getQuranVerses(ref.sura, ref.from, ref.to)
  if (!verses) return c
  const withV = { ...c, verse: { khmer: verses.map((v) => v.khmer).join(" "), citation: verseCitation(ref.sura, ref.from, ref.to) } }
  const footer = postFooter("islamic")
  const caption = withFooter(islamicCaptionHtml(withV), footer)
  return caption.endsWith(footer) && caption.length <= PHOTO_CAPTION_LIMIT ? withV : c
}

let scheduler: ReturnType<typeof createScheduler> | null = null
const real = () => (scheduler ??= createScheduler(withReplace(realDeps())))

/** An Islamic holiday (group B): published to @LuyChlatIslamic only, never the general channel or the Page. */
const islamicNationalDay = (row: { kind: string; payload: Record<string, unknown> }) => {
  if (row.kind !== "NATIONAL_DAY") return false
  const d = nationalDayByKey(String(row.payload.key))
  return Boolean(d && nationalChannel(d) === "islamic")
}

/** The posts whose caption carries the standard footer (lib/post-footer.ts — not commemorations, Sil days or feeds). */
/** The stored prices when they are the notice a FUEL post announces (post key «notice-<id>»). */
async function fuelOf(row: PostRow) {
  const fuel = (await currentMarket())?.fuel
  const notice = Number(String(row.post_key).replace(/^notice-/, ""))
  return fuel && Number.isFinite(notice) && fuel.post === notice ? { fuel, notice } : null
}

/** The fuel poster of a FUEL post. */
async function fuelPosterOf(row: PostRow): Promise<FuelPoster | null> {
  const f = await fuelOf(row)
  return f ? fuelPosterContent(f.fuel, f.fuel.previous ?? null) : null
}

/** The FUEL post's words, from the stored prices (a waiting card follows a wording change); null → the payload's. */
async function fuelTextOf(row: PostRow): Promise<string | null> {
  const f = await fuelOf(row)
  return f ? newPricesText(f.fuel, f.fuel.previous ?? null, f.notice) : null
}

const FOOTER_KINDS = new Set<string>(["MORNING", "HOLIDAY", "EVENING", "DILEMMA", "FAMILIAR", "SPECIAL", "FUEL", "ISLAMIC_MORNING", "ISLAMIC_DAILY", "ISLAMIC_JUMUAH", "ISLAMIC_IFTAR", "ISLAMIC_FAST", "ISLAMIC_NIGHT"])

/** «(✏️ បានកែសម្រួលដោយ @username ម៉ោង HH:mm)» under an edited caption on the card — the founder's wording. */
function editedLine(row: PostRow): string {
  const at = row.payload.caption_at ? kmClock(String(row.payload.caption_at)) : ""
  return `(✏️ បានកែសម្រួលដោយ ${row.payload.caption_by || "អ្នកអនុម័ត"}${at ? ` ម៉ោង ${at}` : ""})`
}

/**
 * A reply to an approval card in «LCA Approval» (founder, 20/10/2026): an approver's text becomes the waiting post's
 * caption (bot_post_edit_caption — the same check as a ✅ tap), the card is redrawn in place and the edit is logged.
 * False when the replied-to message is not a card (the reply is handled as usual).
 */
/** ✏️ prompts → their card (an hour; a restart forgets them, and a reply to the card itself still works). */
const EDIT_PROMPTS = new Map<string, { card: number; at: number }>()
/** card → its one open ✏️ prompt (Task #459). */
const PROMPT_OF_CARD = new Map<string, { msg: number; at: number }>()
/** A prompt that is done or replaced: deleted from the chat and forgotten. */
async function dropPrompt(chat: number, msg: number) {
  EDIT_PROMPTS.delete(`${chat}:${msg}`)
  await tg("deleteMessage", { chat_id: chat, message_id: msg }).catch(() => null)
}
function rememberEditPrompt(chat: number, prompt: number, card: number) {
  const now = Date.now()
  for (const [k, v] of EDIT_PROMPTS) if (now - v.at > 3_600_000) EDIT_PROMPTS.delete(k)
  EDIT_PROMPTS.set(`${chat}:${prompt}`, { card, at: now })
}

export async function editCardByReply(chatId: number, replyTo: number, actor: number | undefined, editor: string, text: string): Promise<boolean> {
  if (!actor || !text.trim()) return false
  // A reply to a ✏️ prompt edits the card it was asked under; a reply to the card itself works as before.
  const prompt = EDIT_PROMPTS.get(`${chatId}:${replyTo}`)
  const promptMsg = prompt ? replyTo : null
  if (prompt) replyTo = prompt.card
  const { data, error } = await botDb().rpc("bot_post_edit_caption", { p_key: botKey(), p_chat_id: chatId, p_message_id: replyTo, p_actor: actor, p_text: text, p_editor: editor })
  if (!error && data && promptMsg) {
    EDIT_PROMPTS.delete(`${chatId}:${promptMsg}`)
    PROMPT_OF_CARD.delete(`${chatId}:${replyTo}`)
    await tg("deleteMessage", { chat_id: chatId, message_id: promptMsg }).catch(() => null) // the prompt is done — a clean chat
  }
  if (!error && !data) return false
  const reply = (t: string) => tg("sendMessage", { chat_id: chatId, text: t, reply_to_message_id: replyTo }).catch(() => null)
  if (error) {
    const m = error.message ?? ""
    await reply(
      /super admin only/.test(m) ? "សម្រាប់អ្នកអនុម័តប៉ុណ្ណោះ។"
      : /not_waiting/.test(m) ? "ការផ្សាយនេះបានសម្រេចរួចហើយ — មិនអាចកែបានទៀតទេ។"
      : /not_editable/.test(m) ? "ព័ត៌មានស្វ័យប្រវត្តិ (អត្រា មាស សាំង) មិនអាចកែដោយដៃបានទេ។"
      : /too_long/.test(m) ? "អត្ថបទវែងពេក — សូមកុំឱ្យលើស 900 តួអក្សរ (ការផ្សាយឥស្លាម 1,000)។"
      : "មិនអាចរក្សាទុកបានទេ។ សូមសាកម្ដងទៀត។",
    )
    return true
  }
  const row = data as PostRow
  await real().refresh(row)
  logEvent("info", "scheduled-posts", `${row.kind} ${row.post_key}: caption edited by ${editor || "an approver"} (reply to the card)`)
  await reply(`✏️ បានកែអត្ថបទរួចរាល់ — ${editor || "អ្នកអនុម័ត"}`)
  return true
}

/**
 * A pasted card (pastedCardBody): the edit goes to the latest waiting card in this chat, exactly as a reply would — the
 * same approver check, the card redrawn, a reply under it saying so. False when nothing waits here.
 */
export async function editLatestCardByPaste(chatId: number, actor: number | undefined, editor: string, text: string): Promise<boolean> {
  const body = pastedCardBody(text)
  if (!body || !actor) return false
  const { data } = await botDb().rpc("bot_posts_waiting", { p_key: botKey() })
  const cards = ((data as PostRow[] | null) ?? []).flatMap((r) => (r.previews ?? []).filter((p) => p.chat === chatId).map((p) => p.msg))
  if (!cards.length) return false
  return editCardByReply(chatId, Math.max(...cards), actor, editor, body)
}

/** Called every minute by the dispatcher. */
/** Whether this container already redrew the waiting cards (once per start — i.e. once per deploy). */
let cardsRedrawn = false

/**
 * The waiting cards redrawn in place (founder, 21/10/2026 — «Live In-Place Refresh»): after a deploy, every card still
 * waiting in «LCA Approval» (and the founder's chat) gets the current layout and wording at once, not with the next
 * post. Same message, edited; the count is logged.
 */
export async function refreshWaitingCards(): Promise<number> {
  const { data, error } = await botDb().rpc("bot_posts_waiting", { p_key: botKey() })
  if (error) {
    logEvent("warn", "scheduled-posts", `Waiting cards not redrawn: ${error.message}`, { fold: true })
    return 0
  }
  let n = 0
  for (const row of (data as PostRow[] | null) ?? []) {
    await real().refresh(row)
    n++
  }
  logEvent("info", "scheduled-posts", `Waiting approval cards redrawn in place: ${n}`, { fold: true })
  return n
}

export async function scheduledPostsTick() {
  if (!cardsRedrawn) {
    cardsRedrawn = true
    await refreshWaitingCards()
  }
  const now = phnomPenhToday()
  const offset = await hijriOffset()
  // The «repreview» flags this build may act on — add a migration's new flag here in the same commit.
  const REPREVIEW_READY = ["sleep-dua-wasl", "lesson14-hadith", "fuel-poster", "fuel-poster-v2", "sunnah-spelling", "poster-website", "fuel-pill", "fuel-withdrawn", "latin-digits", "paris-title", "holiday-back-day", "water-festival-art", "ok-ambok-text", "new-year-art"]
  await real().tick(now.day, now.hour * 60 + now.minute, (d) => toHijri(dateOf(d), offset))
  // Every holiday — national and royal, Islamic, Chinese, global (founder, 20/10/2026): previewed from 48 hours before at
  // 08:00, published at 05:00 on the day once approved (a missed preview window is caught up until then — idempotent).
  // Flagged «repreview» (a better version, e.g. with the official portrait or a poster): the old preview messages are
  // deleted from the approval room and a fresh preview is sent, once (bot_post_repreview_done clears the flag). Only a
  // flag this build knows: migrations run before the new build is live, so the old container must not consume a flag
  // meant for the new art (20/10/2026 — the HD flag was used by the previous build, which re-sent the old-size portrait).
  const repreview = async (kind: PostKind, key: string, payload: Record<string, string>, at: string) => {
    const row = await real().schedulePost(kind, key, payload, at)
    if (row?.status !== "PENDING" || !REPREVIEW_READY.includes(String(row.payload?.repreview ?? ""))) return
    let removed = 0
    for (const p of row.previews ?? []) if ((await tg("deleteMessage", { chat_id: p.chat, message_id: p.msg })).ok) removed++
    await botDb().rpc("bot_post_repreview_done", { p_key: botKey(), p_id: row.id })
    await real().schedulePost(kind, key, payload, at, { late: true })
    logEvent("info", "scheduled-posts", `${row.post_key}: the old preview withdrawn (${removed} message(s)) and sent again`)
  }
  const previewing = nationalDaysToPreview(now.day, now.hour * 60 + now.minute, offset)
  for (const { day, date } of previewing)
    await repreview("NATIONAL_DAY", `${day.key}-${date}`, { key: day.key, day: date }, atMinute(date, PUBLISH_MINUTE))
  const inWindow = new Set(previewing.map(({ day, date }) => `${day.key}-${date}`))
  // Any other waiting post flagged by a migration (e.g. a corrected du'a reading — founder, 20/10/2026).
  const { data: flagged } = await botDb().rpc("bot_posts_flagged", { p_key: botKey() })
  for (const f of (flagged as { kind: PostKind; post_key: string; payload: Record<string, string>; publish_at: string }[] | null) ?? [])
    // A national day past its 05:00 still waiting (founder, 23/11/2026 — the Water Festival's new poster) is sent again too.
    if (f.kind !== "DILEMMA" && !(f.kind === "NATIONAL_DAY" && inWindow.has(f.post_key))) await repreview(f.kind, f.post_key, f.payload, f.publish_at)
  // Today's money dilemma, from its preview time until midnight (a held post can still be approved till then).
  if (DILEMMA_WEEKDAYS.includes(new Date(`${now.day}T00:00:00Z`).getUTCDay()) && now.hour * 60 + now.minute >= DILEMMA_MINUTE - 45)
    await repreview("DILEMMA", now.day, { day: now.day }, atMinute(now.day, DILEMMA_MINUTE))
}

/**
 * /islamicpreview (admins): today's Islamic-channel posts whose time is still ahead are scheduled and previewed
 * NOW instead of 45 minutes before — published only on ✅ / 🚀 as always. Already previewed → not sent again
 * (schedulePost is idempotent), so the regular tick later never duplicates it.
 */
export async function previewIslamicNow(): Promise<string[]> {
  const now = phnomPenhToday()
  const minutes = now.hour * 60 + now.minute
  const offset = await hijriOffset()
  const plans = islamicPlannedPosts(now.day, (d) => toHijri(dateOf(d), offset), (at) => minutes < at)
  const out: string[] = []
  for (const p of plans) {
    const row = await real().schedulePost(p.kind, p.postKey, p.payload, atMinute(now.day, p.publishMinute))
    out.push(`${p.kind} ${p.postKey} → ${row ? `${row.status}${row.created ? " (ថ្មី)" : " (មានរួចហើយ)"}` : "មិនអាចរៀបចំបានទេ"}`)
  }
  return out
}

/** A fuel price change: previewed now; published only once the founder approves (at the earliest 45 minutes later, or at once with 🚀). */
export const scheduleFuelPost = (noticeId: number, telegram: string, facebook: string | null, publishAt: string) =>
  real().schedulePost("FUEL", `notice-${noticeId}`, { telegram, facebook }, publishAt)

/**
 * An event-driven post (the bulletin, the evening NBC rates, a festival poster, a holy-day note, an
 * unchanged fuel notice): held for the founder's approval — previewed at once, published only on ✅ / 🚀,
 * within 90 minutes.
 */
export const holdForApproval = (kind: PostKind, postKey: string, payload: Record<string, string | null>) =>
  real().schedulePost(kind, postKey, payload, new Date(Date.now() + EVENT_LEAD_MIN * 60_000).toISOString())

/** The special event's poster (its photo fetched by file id), or null when the photo can't be had. */
async function specialPng(row: PostRow): Promise<Buffer | null> {
  const photo = row.payload.file_id ? await telegramPhoto(String(row.payload.file_id)) : null
  if (!photo) return null
  try {
    return await specialPoster({ photo, kicker: row.payload.kicker ?? null, title: String(row.payload.title ?? ""), subtitle: row.payload.subtitle ?? null, day: String(row.payload.day ?? "") })
  } catch (e) {
    logEvent("error", "scheduled-posts", `Poster for SPECIAL ${row.post_key} failed: ${e instanceof Error ? e.message : String(e)}`)
    return null
  }
}

/** «ព្រឹត្តិការណ៍ពិសេស»: previewed in «LCA Approval» now; ✅ / 🚀 publishes it at once — silence holds it until midnight. */
export const scheduleSpecial = (postKey: string, payload: Record<string, string | null>) => holdForApproval("SPECIAL", postKey, payload)

export { isScheduledPostCallback } from "@/lib/scheduled-posts"
export const handleScheduledPostCallback = (cb: Callback) => real().onCallback(cb)

/** The Islamic market bulletin as it would go out now: the Hijri day with the admin's offset, the live rates and gold. */
async function islamicBulletinNow(): Promise<string | null> {
  const now = phnomPenhToday()
  const offset = await hijriOffset()
  const hijri = toHijri(dateOf(now.day), offset)
  return islamicBulletinText(hijri ? formatHijri(hijri, "km", { khmerDigits: true }) : "", kmDay(now.day))
}
