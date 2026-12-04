// «ក្រុមជំនួយ អេប លុយឆ្លាត» — the support team bot (founder, 3/12/2026: half of the first 12 members signed up and never
// recorded anything; «make it the support team bot, not me in person»). Pure: the texts, the buttons and the parsing.
// The server part is lib/server/support-bot.ts; the database part is migration 20270314000000_support_bot.sql.
//
// • First steps: a member with no entry yet hears from the team once a day after sign-up and once two days later —
//   in the bot's private chat when Telegram is linked, else a note in the app's 🔔 — never more, never at night, and
//   never again once the first entry exists. The bot says it is the support team, never the founder in person.
// • Questions: «💬 សួរក្រុមជំនួយ» asks for the question as a reply; it becomes a support ticket (the same as the app's
//   Help page) and reaches the founder's private chat — a member's words never go to a group. The answer typed in
//   Admin reaches the member's private chat.

export type BotLang = "km" | "en"
export type FirstStage = 1 | 3
export type FirstAction = "voice" | "photo" | "help"

export const SUPPORT_SIGN: Record<BotLang, string> = { km: "— ក្រុមជំនួយ អេប លុយឆ្លាត", en: "— App Luy Chlat support team" }

/** Telegram's callback data: «fs:voice», «fs:photo», «fs:help». */
export const FIRST_STEPS_CB = "fs:"
const ACTIONS: FirstAction[] = ["voice", "photo", "help"]
export const isFirstStepsCallback = (data: string | undefined) => Boolean(data?.startsWith(FIRST_STEPS_CB))
export function firstStepsAction(data: string | undefined): FirstAction | null {
  const a = data?.slice(FIRST_STEPS_CB.length) as FirstAction | undefined
  return data?.startsWith(FIRST_STEPS_CB) && a && ACTIONS.includes(a) ? a : null
}

/** Quiet hours: the team writes only between 09:00 and 19:59, Cambodia time. */
export const firstStepsHour = (hour: number) => hour >= 9 && hour < 20

/** A name worth greeting: a masked default («•••222») or an empty one is none. */
export const greetName = (name: string | null | undefined, lang: BotLang) =>
  name && name.trim() && !name.startsWith("•") ? name.trim() : lang === "km" ? "បង" : "there"

export function firstStepsText(stage: FirstStage, name: string | null | undefined, lang: BotLang): string {
  const who = greetName(name, lang)
  if (lang === "en") {
    return stage === 1
      ? [
          `👋 Hi ${who}! This is the App Luy Chlat support team.`,
          "",
          "Starting is easy: just type what you spent or earned here, e.g. «coffee 8000៛» or «salary 500$», and it goes into the app at once.",
          "",
          "Or tap a button below to see other ways.",
          "",
          SUPPORT_SIGN.en,
        ].join("\n")
      : [
          `🙂 ${who}, is anything unclear or not working? The support team is happy to help.`,
          "",
          "Tip: hold 🎙️ and say «vegetables 20000 riel» — that is recorded too.",
          "",
          SUPPORT_SIGN.en,
        ].join("\n")
  }
  return stage === 1
    ? [
        `👋 សួស្តី ${who}! នេះជាក្រុមជំនួយ អេប លុយឆ្លាត។`,
        "",
        "ចាប់ផ្ដើមងាយណាស់៖ គ្រាន់តែវាយចំណាយ ឬចំណូលនៅទីនេះ ឧ. «កាហ្វេ 8000៛» ឬ «ប្រាក់ខែ 500$» វានឹងចូលក្នុងអេបភ្លាមៗ។",
        "",
        "ឬចុចប៊ូតុងខាងក្រោម ដើម្បីមើលវិធីផ្សេងទៀត។",
        "",
        SUPPORT_SIGN.km,
      ].join("\n")
    : [
        `🙂 ${who} តើមានអ្វីពិបាក ឬមិនច្បាស់ទេ? ក្រុមជំនួយរីករាយនឹងជួយបង។`,
        "",
        "គន្លឹះ៖ ចុចសង្កត់ 🎙️ ហើយនិយាយ «ទិញបន្លែ ម្ភៃពាន់រៀល» ក៏កត់បានដែរ។",
        "",
        SUPPORT_SIGN.km,
      ].join("\n")
}

/** Two buttons a row at most (thumb-friendly), the question on its own row. */
export function firstStepsKeyboard(lang: BotLang) {
  const label =
    lang === "en"
      ? { voice: "🎙️ Record by voice", photo: "📸 Snap a receipt", help: "💬 Ask the support team" }
      : { voice: "🎙️ កត់ដោយសំឡេង", photo: "📸 ថតបង្កាន់ដៃ", help: "💬 សួរក្រុមជំនួយ" }
  return {
    inline_keyboard: [
      [
        { text: label.voice, callback_data: `${FIRST_STEPS_CB}voice` },
        { text: label.photo, callback_data: `${FIRST_STEPS_CB}photo` },
      ],
      [{ text: label.help, callback_data: `${FIRST_STEPS_CB}help` }],
    ],
  }
}

export function howToText(action: Exclude<FirstAction, "help">, lang: BotLang): string {
  if (lang === "en") {
    return action === "voice"
      ? "🎙️ Hold the microphone in Telegram and speak normally, e.g. «fuel 20000 riel». We listen and record it in the app — you can check and edit it there."
      : "📸 Take a photo of a receipt, a bill or a bank transfer screenshot and send it here. We read the amount and record it for you — you can check and edit it in the app."
  }
  return action === "voice"
    ? "🎙️ ចុចសង្កត់រូបមីក្រូហ្វូនក្នុង Telegram ហើយនិយាយធម្មតា ឧ. «ចាក់សាំង ម្ភៃពាន់រៀល»។ យើងស្ដាប់ ហើយកត់ចូលអេបជូនបង — បងពិនិត្យ និងកែបានក្នុងអេប។"
    : "📸 ថតបង្កាន់ដៃ វិក្កយបត្រ ឬ Screenshot ប្រាក់ផ្ទេរពីធនាគារ ហើយផ្ញើមកទីនេះ។ យើងអានចំនួនទឹកប្រាក់ ហើយកត់ជូនបង — បងពិនិត្យ និងកែបានក្នុងអេប។"
}

/** The prompt sent with Telegram's force_reply; the member's reply to it is the question. */
export const helpPromptText = (lang: BotLang) =>
  lang === "en"
    ? "💬 Write your question or problem in one message, as a reply to this one. The support team answers here (Monday–Friday, 08:00–17:00)."
    : "💬 សូមសរសេរសំណួរ ឬបញ្ហារបស់បងក្នុងសារមួយ ដោយចុច Reply លើសារនេះ។ ក្រុមជំនួយនឹងឆ្លើយតបនៅទីនេះ (ថ្ងៃច័ន្ទ–សុក្រ 08:00–17:00)។"

export type TicketResult = "ok" | "short" | "limit"
export function ticketResultText(r: TicketResult, lang: BotLang): string {
  const km = {
    ok: "✅ ទទួលបានហើយ! ក្រុមជំនួយនឹងឆ្លើយតបនៅទីនេះឆាប់ៗ។",
    short: "✍️ សូមសរសេរឱ្យលម្អិតបន្តិច (យ៉ាងតិច 5 តួអក្សរ) ហើយចុច Reply លើសារមុនម្ដងទៀត។",
    limit: "🙏 សំណួរមុនៗរបស់បង កំពុងរង់ចាំចម្លើយ ដូច្នេះសារនេះមិនទាន់បានផ្ញើទេ។ ក្រុមជំនួយនឹងឆ្លើយតបឆាប់ៗ។",
  }
  const en = {
    ok: "✅ Got it! The support team will answer here soon.",
    short: "✍️ Please write a little more (at least 5 characters) and reply to the previous message again.",
    limit: "🙏 Your earlier questions are still waiting for an answer, so this one wasn't sent. The support team will answer soon.",
  }
  return (lang === "en" ? en : km)[r]
}

/** The support team's answer, typed in Admin › Support, in the member's private chat. */
export const supportReplyText = (reply: string, lang: BotLang) =>
  `${lang === "en" ? "💬 The App Luy Chlat support team replied:" : "💬 ក្រុមជំនួយ អេប លុយឆ្លាត បានឆ្លើយតប៖"}\n\n${reply.trim()}`

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
const CATEGORY_KM: Record<string, string> = { PAYMENT: "ការបង់ប្រាក់", BUG: "បញ្ហាអេប", FEATURE: "សំណើមុខងារ", OTHER: "សំណួរ" }

/** A new question → the founder's private chat (HTML): who, from where, the words, and where to answer. */
export function ticketAlertText(t: { name: string | null; account: string; category: string; message: string; via: "bot" | "app"; url: string }): string {
  const who = t.name && !t.name.startsWith("•") ? t.name : t.account || "—"
  return [
    `🆘 <b>សំណួរថ្មីពីសមាជិក</b> · ${esc(CATEGORY_KM[t.category] ?? t.category)} · ${t.via === "bot" ? "ពី Bot" : "ពីអេប"}`,
    `${esc(who)}${t.name && t.account ? ` · ${esc(t.account)}` : ""}`,
    "",
    esc(t.message.trim().slice(0, 1500)),
    "",
    `ឆ្លើយក្នុង Admin › ជំនួយ៖ ${t.url}/admin`,
  ].join("\n")
}

/** The app's 🔔 note for a member without Telegram (first step only). */
export const APP_NOTE = {
  title: "👋 ក្រុមជំនួយ អេប លុយឆ្លាត",
  message:
    "ចាប់ផ្ដើមងាយណាស់៖ ចុច «កត់ត្រារហ័ស» លើទំព័រដើម ហើយកត់ចំណាយដំបូងរបស់បង ឧ. កាហ្វេ 8,000 ៛។ ភ្ជាប់ «តេលេក្រាមបត» ក្នុងការកំណត់ ដើម្បីកត់ដោយសំឡេង ឬថតបង្កាន់ដៃ។ មានសំណួរ? ចូល ម៉ឺនុយ › «ជំនួយ និងទំនាក់ទំនង»។",
}
