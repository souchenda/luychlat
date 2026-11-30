/**
 * The picture guide inside the app (founder, 30/11/2026): screen by screen, a real screenshot with red numbers and
 * the numbered steps they match — like luychlat.com/manual's getting-started chapter, which is the only public part.
 * The rest is for members only (the founder's choice: «a competitor should not learn the whole product from a public
 * page»), so these chapters live here, behind sign-in, and never on the website.
 *
 * The screenshots (public/guide/*.jpg) come from the manual's demo account «ចិន្ដា» (scripts/manual-demo-seed.mjs) —
 * made-up money, never a member's. Each pin is a position on its picture in %, one per step, in the same order.
 * Words say «what to tap and what you see», never how a feature works inside.
 */
import type { Bilingual } from "./content"

export type GuidePin = { x: number; y: number }
export type GuideStep = { text: Bilingual; pin?: GuidePin }
export type GuideChapter = {
  id: "record" | "wallets" | "bills" | "debts" | "goals" | "budgets" | "reports"
  title: Bilingual
  lead: Bilingual
  image: string
  alt: Bilingual
  steps: GuideStep[]
  tip?: Bilingual
}

export const CHAPTERS: GuideChapter[] = [
  {
    id: "record",
    title: { km: "កត់ចំណាយ ឬចំណូល", en: "Record spending or income" },
    lead: { km: "រាល់ពេលចាយ ឬទទួលលុយ កត់វាក្នុងរយៈពេលតិចជាង 10 វិនាទី។", en: "Every time money goes out or comes in, record it in under 10 seconds." },
    image: "/guide/record-menu.jpg",
    alt: { km: "ប៊ូតុង + កត់ត្រា និងម៉ឺនុយរបស់វា", en: "The + Record button and its menu" },
    steps: [
      { text: { km: "ចុចប៊ូតុង <b>+ កត់ត្រា</b> ធំនៅកណ្ដាលខាងក្រោម។", en: "Tap the big <b>+ Record</b> button at the bottom." }, pin: { x: 62, y: 94.6 } },
      { text: { km: "<b>ចំណូល</b> — ប្រាក់ខែ ប្រាក់លក់ដូរ ឬលុយដែលគេឲ្យ។", en: "<b>Income</b> — salary, sales or money you were given." }, pin: { x: 20, y: 77.7 } },
      { text: { km: "<b>ចំណាយ</b> — អាហារ សាំង ថ្លៃផ្ទះ … (មើលរូបបន្ទាប់)។", en: "<b>Expense</b> — food, fuel, rent … (see the next picture)." }, pin: { x: 20, y: 82.5 } },
      { text: { km: "<b>ផ្ទេរប្រាក់</b> — ពីកាបូបមួយទៅកាបូបមួយទៀត ឧ. ដកលុយពី ATM ចូលសាច់ប្រាក់។ ការផ្ទេរមិនមែនជាចំណាយទេ។", en: "<b>Transfer</b> — from one wallet to another, e.g. cash from an ATM. A transfer is not spending." }, pin: { x: 20, y: 87.5 } },
    ],
  },
  {
    id: "record",
    title: { km: "ផ្ទាំងកត់ចំណាយ", en: "The expense sheet" },
    lead: { km: "បំពេញពីលើចុះក្រោម ហើយចុច «រក្សាទុក» នៅខាងក្រោម។", en: "Fill it in from top to bottom, then tap «Save» at the bottom." },
    image: "/guide/expense.jpg",
    alt: { km: "ផ្ទាំងកត់ចំណាយ", en: "The expense sheet" },
    steps: [
      { text: { km: "វាយ <b>ចំនួនទឹកប្រាក់</b> (ឧ. 15000)។", en: "Type the <b>amount</b> (e.g. 15000)." }, pin: { x: 50, y: 22.6 } },
      { text: { km: "ជ្រើសរូបិយប័ណ្ណ <b>$</b> ឬ <b>៛</b>។ បើខុសពីកាបូប អេបប្ដូរតាមអត្រាប្ដូរប្រាក់ ហើយបង្ហាញឲ្យអ្នកឃើញ។", en: "Choose <b>$</b> or <b>៛</b>. If it differs from the wallet, the app converts it at the exchange rate and shows you." }, pin: { x: 78, y: 17 } },
      { text: { km: "ជ្រើស <b>កាបូប</b> ដែលលុយចេញ — សាច់ប្រាក់ ABA ACLEDA …", en: "Choose the <b>wallet</b> the money left — cash, ABA, ACLEDA …" }, pin: { x: 80, y: 34.1 } },
      { text: { km: "ជ្រើស <b>ប្រភេទ</b> ដោយចុចម្ដង។ «បន្ថែមប្រភេទ» បើគ្មានប្រភេទដែលអ្នកចង់បាន។", en: "Choose the <b>category</b> in one tap. «Add category» if yours is missing." }, pin: { x: 25, y: 42.5 } },
      { text: { km: "សម្រាប់អាហារ៖ ជ្រើស <b>ពេលបាយ</b> (ស្រេចចិត្ត)។", en: "For food: choose the <b>meal</b> (optional)." }, pin: { x: 92, y: 77.2 } },
      { text: { km: "<b>ចាំបាច់ ឬ ចំណង់</b> — ជួយឲ្យអ្នកឃើញនៅចុងខែ ថាលុយទៅលើអ្វីដែលត្រូវការពិត ឬអ្វីដែលចង់បាន។", en: "<b>Need or want</b> — at the end of the month you see how much went on needs and how much on wants." }, pin: { x: 5, y: 91.2 } },
      { text: { km: "រំកិលចុះ៖ កាលបរិច្ឆេទ កំណត់ចំណាំ (ឧ. បាយថ្ងៃត្រង់) រូបវិក្កយបត្រ (ស្រេចចិត្ត) រួចចុច <b>រក្សាទុក</b>។", en: "Scroll down: the date, a note (e.g. lunch), a receipt photo (optional), then tap <b>Save</b>." } },
    ],
    tip: {
      km: "លឿនជាងនេះ៖ ផ្ញើរូបស្លីបធនាគារ ឬនិយាយ «កាហ្វេ 2 ដុល្លារ» ទៅ @luychlat_bot ក្នុង Telegram — វាកត់ចូលអេបឲ្យ ហើយសួរអ្នកវិញពេលមិនច្បាស់។",
      en: "Faster: send a bank slip photo or say «coffee 2 dollars» to @luychlat_bot on Telegram — it records it in the app and asks you when it is unsure.",
    },
  },
  {
    id: "wallets",
    title: { km: "កាបូប និងគណនីធនាគារ", en: "Wallets and bank accounts" },
    lead: { km: "កាបូបនីមួយៗ = កន្លែងមួយដែលលុយរបស់អ្នកនៅ៖ ហោប៉ៅ ABA ACLEDA Wing …", en: "Each wallet is one place your money sits: your pocket, ABA, ACLEDA, Wing …" },
    image: "/guide/wallets.jpg",
    alt: { km: "ទំព័រកាបូប", en: "The wallets page" },
    steps: [
      { text: { km: "<b>សមតុល្យសរុប</b> ជារៀល និងដុល្លារ។ ចុចរូបភ្នែក ដើម្បីបង្ហាញ ឬលាក់។", en: "The <b>total balance</b> in riel and dollars. Tap the eye to show or hide it." }, pin: { x: 79, y: 19.3 } },
      { text: { km: "<b>បន្ថែមកាបូប</b> — ជ្រើសធនាគារ (មានឡូហ្គោផ្លូវការ) រូបិយប័ណ្ណ និងសមតុល្យដែលមានពេលនេះ។", en: "<b>Add wallet</b> — choose the bank (with its official logo), the currency and what is in it today." }, pin: { x: 6, y: 37.7 } },
      { text: { km: "<b>ផ្ទេរប្រាក់</b> រវាងកាបូប — ពីដុល្លារទៅរៀលក៏បាន តាមអត្រាដែលអ្នកដាក់។", en: "<b>Transfer</b> between wallets — dollars to riel too, at the rate you set." }, pin: { x: 54, y: 37.7 } },
      { text: { km: "បង្ហាញ <b>ទាំងអស់</b> តែ <b>ធនាគារ</b> ឬតែ <b>សាច់ប្រាក់</b>។", en: "Show <b>All</b>, only <b>Banks</b> or only <b>Cash</b>." }, pin: { x: 4.5, y: 50.5 } },
      { text: { km: "ចុចកាបូបមួយ ដើម្បីមើលប្រតិបត្តិការរបស់វា។ <b>⋯</b> ដើម្បីកែ ដាក់ជាកាបូបចម្បង ឬលុប។", en: "Tap a wallet to see its transactions. <b>⋯</b> to edit it, make it the main wallet or delete it." }, pin: { x: 6, y: 77 } },
    ],
    tip: {
      km: "នៅចុងសប្ដាហ៍ ប្រៀបធៀបសមតុល្យក្នុងអេបជាមួយអេបធនាគារ។ បើខុស ចុចកាបូបនោះ ហើយកែតម្រូវសមតុល្យ — អេបកត់ត្រាភាពខុសគ្នាជាប្រតិបត្តិការមួយ ដើម្បីឲ្យប្រវត្តិនៅត្រឹមត្រូវ។",
      en: "At the end of the week, compare each balance with your bank app. If one differs, open that wallet and adjust it — the app records the difference as a transaction so your history stays right.",
    },
  },
  {
    id: "bills",
    title: { km: "វិក្កយបត្រប្រចាំខែ", en: "Monthly bills" },
    lead: { km: "ភ្លើង ទឹក អ៊ីនធឺណិត ថ្លៃផ្ទះ — អេបរំលឹកមុនថ្ងៃបង់ ក្នុងអេប និងតាម Telegram។", en: "Electricity, water, internet, rent — the app reminds you before the due day, in the app and on Telegram." },
    image: "/guide/bills.jpg",
    alt: { km: "បញ្ជីវិក្កយបត្រ", en: "The bills list" },
    steps: [
      { text: { km: "វិក្កយបត្រនីមួយៗ ជាមួយថ្ងៃត្រូវបង់ និងចំនួនថ្ងៃដែលនៅសល់ (ពណ៌ទឹកក្រូច = ក្នុងសប្ដាហ៍នេះ)។", en: "Each bill with its due day and the days left (orange = this week)." }, pin: { x: 4.5, y: 19.5 } },
      { text: { km: "បង់រួច? ចុច <b>បង់រួច</b> — អេបកត់ចំណាយចូលកាបូប ហើយរំលឹកខែក្រោយ។", en: "Paid? Tap <b>Paid</b> — the app records the expense from the wallet and moves on to next month." }, pin: { x: 72, y: 21 } },
      { text: { km: "មានឡានអគ្គិសនី? <b>សាកឡាននៅផ្ទះ</b> — កត់ kWh ដែលសាក (រួមក្នុងថ្លៃភ្លើងរួចហើយ មិនកាត់ពីកាបូបទេ)។", en: "An electric car? <b>Home charging</b> — note the kWh charged (already in the electricity bill, nothing taken from a wallet)." }, pin: { x: 4.5, y: 63.7 } },
      { text: { km: "បន្ថែមវិក្កយបត្រថ្មី៖ ចុច <b>+ បន្ថែម</b> នៅខាងលើទំព័រ ជ្រើសប្រភេទ ចំនួន និងថ្ងៃបង់។", en: "Add a bill: tap <b>+ Add</b> at the top of the page, choose the kind, the amount and the due day." } },
    ],
  },
  {
    id: "debts",
    title: { km: "បំណុល និងកម្ចី", en: "Debts and loans" },
    lead: { km: "កម្ចីធនាគារ លុយខ្ចីពីបងប្អូន ឬលុយដែលគេជំពាក់អ្នក — នៅកន្លែងតែមួយ។", en: "Bank loans, money borrowed from family, or money owed to you — in one place." },
    image: "/guide/debts.jpg",
    alt: { km: "ទំព័របំណុល", en: "The debts page" },
    steps: [
      { text: { km: "<b>គណនាកម្ចី</b> — មើលការបង់ប្រចាំខែ និងការប្រាក់ មុនពេលខ្ចី។", en: "<b>Loan calculator</b> — see the monthly payment and the interest before you borrow." }, pin: { x: 44, y: 11.2 } },
      { text: { km: "<b>កត់បំណុល</b> — ឈ្មោះអ្នកឲ្យខ្ចី ចំនួន ការប្រាក់ និងថ្ងៃត្រូវសង។ កម្ចីធនាគារ៖ ថតរូបតារាងបង់ប្រាក់ អេបបំពេញឲ្យ។", en: "<b>Record a debt</b> — the lender, the amount, the interest and the due date. A bank loan: photograph its payment schedule and the app fills it in." }, pin: { x: 70, y: 11.2 } },
      { text: { km: "<b>ត្រូវសងគេ</b> ឬ <b>គេជំពាក់យើង</b>។", en: "<b>I owe</b> or <b>Owed to me</b>." }, pin: { x: 4.5, y: 24.2 } },
      { text: { km: "<b>នៅខ្វះសរុប</b> — បំណុលទាំងអស់ដែលមិនទាន់សងរួច។", en: "<b>Still to repay</b> — every debt not yet settled." }, pin: { x: 4.5, y: 57.3 } },
      { text: { km: "កម្ចីនីមួយៗ៖ របារបង្ហាញភាគរយដែលសងរួច ហើយស្លាកបង្ហាញពេលនៅសល់ (បៃតង = ច្រើនជាង 7 ថ្ងៃ · ទឹកក្រូច = 1–7 ថ្ងៃ · ក្រហម = ដល់ថ្ងៃ)។ ចុចវា ដើម្បីកត់ការសង។", en: "Each loan: the bar shows how much is repaid and the badge the time left (green = more than 7 days · orange = 1–7 days · red = due). Tap it to record a repayment." }, pin: { x: 4.5, y: 72 } },
    ],
  },
  {
    id: "goals",
    title: { km: "គោលដៅសន្សំ", en: "Savings goals" },
    lead: { km: "សន្សំសម្រាប់អ្វីមួយ៖ មូលនិធិបន្ទាន់ ម៉ូតូ ការសិក្សាកូន …", en: "Save for something: an emergency fund, a motorbike, a child's school …" },
    image: "/guide/goals.jpg",
    alt: { km: "ទំព័រគោលដៅសន្សំ", en: "The savings goals page" },
    steps: [
      { text: { km: "<b>+ គោលដៅថ្មី</b> — ឈ្មោះ ចំនួនដែលចង់បាន និងថ្ងៃដែលចង់បាន។", en: "<b>+ New goal</b> — a name, the amount you want and by when." }, pin: { x: 70, y: 18.5 } },
      { text: { km: "<b>សន្សំបានសរុប</b> — ជាទ្រព្យសម្បត្តិរបស់អ្នក មិនមែនជាចំណាយទេ។", en: "<b>Total saved</b> — it is still yours, not spending." }, pin: { x: 4.5, y: 29 } },
      { text: { km: "ភាគរយដែលសម្រេចបាន និង <b>ត្រូវសន្សំប្រចាំខែ</b> ដើម្បីទាន់ថ្ងៃកំណត់។", en: "The share reached and <b>to save each month</b> to make it in time." }, pin: { x: 72, y: 41.2 } },
      { text: { km: "<b>ដាក់ប្រាក់សន្សំ</b> — ផ្ទេរពីកាបូបមួយចូលគោលដៅ។", en: "<b>Add savings</b> — transfer from a wallet into the goal." }, pin: { x: 6, y: 58.7 } },
      { text: { km: "<b>ដកចេញ</b> — ពេលត្រូវការលុយនោះពិតប្រាកដ។", en: "<b>Withdraw</b> — when you really need that money." }, pin: { x: 56, y: 58.7 } },
    ],
    tip: {
      km: "ពេលអ្នកកត់ប្រាក់ខែ អេបស្នើចំនួនដែលគួរដាក់ចូលគោលដៅដែលជិតដល់ថ្ងៃ — គ្មានលុយណាផ្លាស់ទីទេ លុះត្រាតែអ្នកចុច ✅។",
      en: "When you record your salary, the app suggests what to put into the goal due soonest — nothing moves until you tap ✅.",
    },
  },
  {
    id: "budgets",
    title: { km: "ថវិកាប្រចាំខែ", en: "Monthly budgets" },
    lead: { km: "កំណត់ថាខែនេះចាយប៉ុន្មានលើអ្វី ហើយអេបព្រមានមុនពេលហួស។", en: "Decide how much to spend on what this month; the app warns you before you go over." },
    image: "/guide/budgets.jpg",
    alt: { km: "ទំព័រផែនការថវិកា", en: "The budget page" },
    steps: [
      { text: { km: "<b>ថវិកា</b> និង <b>សន្សំ</b> នៅកន្លែងតែមួយ។", en: "<b>Budget</b> and <b>Savings</b> side by side." }, pin: { x: 4.5, y: 12.4 } },
      { text: { km: "<b>+ កំណត់ថវិកា</b> — ជ្រើសប្រភេទចំណាយ និងចំនួនក្នុងមួយខែ។", en: "<b>+ Set budget</b> — choose a spending category and the amount for a month." }, pin: { x: 70, y: 18.5 } },
      { text: { km: "ប្ដូរខែ ដើម្បីមើលខែមុនៗ។", en: "Switch months to look back." }, pin: { x: 15, y: 24.7 } },
      { text: { km: "ថវិកាសរុបដែលប្រើអស់ ជាភាគរយ — គម្រោង ចំណាយពិត និងនៅសល់។", en: "How much of the whole budget is used — planned, spent and left." }, pin: { x: 30, y: 49 } },
      { text: { km: "ប្រភេទនីមួយៗ៖ <b>ល្អ</b> ឬ <b>ជិតដល់កម្រិតកំណត់</b> (ពី 70%)។ អេប និង bot ព្រមានអ្នកនៅពេលចាយ។", en: "Each category: <b>Good</b> or <b>Near the limit</b> (from 70%). The app and the bot warn you as you spend." }, pin: { x: 4.5, y: 76.3 } },
    ],
  },
  {
    id: "reports",
    title: { km: "របាយការណ៍", en: "Reports" },
    lead: { km: "លុយចូលប៉ុន្មាន ចេញប៉ុន្មាន ហើយទៅលើអ្វីខ្លះ — ប្រចាំខែ។", en: "How much came in, how much went out and on what — month by month." },
    image: "/guide/reports.jpg",
    alt: { km: "ទំព័ររបាយការណ៍", en: "The reports page" },
    steps: [
      { text: { km: "ជ្រើស <b>ខែ</b>។", en: "Choose the <b>month</b>." }, pin: { x: 22, y: 19.6 } },
      { text: { km: "<b>កាបូបទាំងអស់</b> ឬកាបូបតែមួយ។", en: "<b>All wallets</b> or just one." }, pin: { x: 4.5, y: 26 } },
      { text: { km: "បង្ហាញជា <b>៛</b> ឬ <b>$</b>។", en: "Show it in <b>៛</b> or <b>$</b>." }, pin: { x: 71, y: 26 } },
      { text: { km: "<b>សាច់ប្រាក់ចូល</b> និង <b>សាច់ប្រាក់ចេញ</b> — ការផ្ទេររវាងកាបូបមិនរាប់ទេ។", en: "<b>Money in</b> and <b>money out</b> — transfers between your wallets are not counted." }, pin: { x: 4.5, y: 37.3 } },
      { text: { km: "<b>ចំណាយតាមប្រភេទ</b> ពីច្រើនទៅតិច។ «វិភាគលម្អិត» ដើម្បីមើលជ្រៅ។ នាំចេញជាឯកសារ នៅខាងក្រោមទំព័រ។", en: "<b>Spending by category</b>, largest first. «Details» to dig in. Export a file at the bottom of the page." }, pin: { x: 4.5, y: 53 } },
    ],
  },
]
