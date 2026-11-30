// Where people get «អេប លុយឆ្លាត» (founder, 27/10/2026 — Task #527: «the right link is app.luychlat.com/download»): one
// public page — the Android APK with its install steps, iPhone / Web, the Telegram bot and a QR code of the page — shared
// in posts, chats and on shop posters instead of the raw .apk file. Until the Google Play launch (ROADMAP §6), the APK is
// the Android way. Pure (download-links.test.ts); the page is src/app/download/.

import { LATEST_APK } from "@/lib/apk-version"

export const DOWNLOAD_PAGE_URL = "https://app.luychlat.com/download"
/** Always the newest build (deploy/build-apk.sh keeps it). */
export const ANDROID_APK_PATH = "/LuyChlat.apk"
export const WEB_APP_URL = "https://app.luychlat.com"
export const BOT_URL = "https://t.me/luychlat_bot"

type Copy = {
  title: string
  lead: string
  android: { title: string; button: string; steps: string[]; why: string; note: string }
  iphone: { title: string; button: string; steps: string[] }
  bot: { title: string; text: string; button: string }
  qr: string
}

export const DOWNLOAD_COPY: Record<"km" | "en", Copy> = {
  km: {
    title: "ទាញយក អេប លុយឆ្លាត",
    lead: "គ្រប់គ្រងលុយហាង និងលុយគ្រួសារ ក្នុងដៃតែមួយ។",
    android: {
      title: "📱 Android",
      button: `ទាញយក APK (កំណែ ${LATEST_APK.version})`,
      // The three warnings a new phone shows, each with the exact button (founder, 30/11/2026 — «still hard to install on
      // a new phone»: stuck at Chrome's «harmful file», «Install unknown apps» and Play Protect).
      steps: [
        "ចុច «ទាញយក APK»។ បើ Chrome សួរ «File might be harmful» ចុច «Download anyway» (ទាញយកដដែល)។",
        "បើកឯកសារ LuyChlat.apk (ចុចដំណឹង «Download complete» ឬបើក Files › Downloads)។",
        "បើទូរសព្ទសួរ «Install unknown apps» ចុច «Settings» បើក «Allow from this source» ហើយចុចត្រឡប់ក្រោយ។",
        "ចុច «Install»។ បើ Google Play Protect បង្ហាញ «Unsafe app blocked» ឬ «Scan app» ចុច «More details» រួច «Install anyway»។",
        "ចុច «Open» ហើយចូលគណនីរបស់អ្នក។",
      ],
      why: "ហេតុអ្វីមានការព្រមាន? ព្រោះ អេប លុយឆ្លាត មិនទាន់នៅលើ Google Play ទេ (មកដល់ឆាប់ៗ) — ទូរសព្ទព្រមានរាល់អេបដែលទាញយកពីគេហទំព័រ។ ទាញយកតែពី app.luychlat.com ប៉ុណ្ណោះ កុំដំឡើងឯកសារដែលគេផ្ញើក្នុង chat។",
      note: "ដំឡើងតែមួយគត់ — កុំដំឡើងម្ដងទៀតក្នុង Secure Folder ឬ Dual App ព្រោះវាមានការកំណត់ដាច់ដោយឡែក។",
    },
    iphone: {
      title: "🍎 iPhone និងកុំព្យូទ័រ",
      button: "បើក អេប លុយឆ្លាត",
      steps: ["បើក app.luychlat.com ក្នុង Safari។", "ចុច Share រួច «Add to Home Screen» — រូបអេបនឹងនៅលើអេក្រង់ដើម។"],
    },
    bot: { title: "🤖 Telegram Bot", text: "កត់ចំណាយ និងចំណូល ដោយផ្ញើសារ ឬសំឡេង។", button: "បើក @luychlat_bot" },
    qr: "ស្កេនដើម្បីបើកទំព័រនេះ",
  },
  en: {
    title: "Get App Luy Chlat",
    lead: "Your shop's money and your family's money, in one hand.",
    android: {
      title: "📱 Android",
      button: `Download APK (version ${LATEST_APK.version})`,
      steps: [
        "Tap «Download APK». If Chrome says «File might be harmful», tap «Download anyway».",
        "Open LuyChlat.apk (tap the «Download complete» notice, or Files › Downloads).",
        "If the phone asks about «Install unknown apps», tap «Settings», turn on «Allow from this source» and go back.",
        "Tap «Install». If Google Play Protect shows «Unsafe app blocked» or «Scan app», tap «More details», then «Install anyway».",
        "Tap «Open» and sign in.",
      ],
      why: "Why the warnings? App Luy Chlat is not on Google Play yet (coming soon) — phones warn about every app downloaded from a website. Download it only from app.luychlat.com, never from a file sent in a chat.",
      note: "Install it once only — not again in Secure Folder or Dual App, which keep their own settings.",
    },
    iphone: {
      title: "🍎 iPhone and computer",
      button: "Open App Luy Chlat",
      steps: ["Open app.luychlat.com in Safari.", "Tap Share, then «Add to Home Screen» — the app's icon goes on your home screen."],
    },
    bot: { title: "🤖 Telegram Bot", text: "Record spending and income by message or voice.", button: "Open @luychlat_bot" },
    qr: "Scan to open this page",
  },
}
