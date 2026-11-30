/**
 * Twelve NEW halal-finance lessons for @LuyChlatIslamic (founder, 30/11/2026 — «the same lessons again and again»: the 14 of
 * ISLAMIC_TIPS came back every 14 days). Drafted by the engineering team for the Islamic advisor Nuryerny Ahmad: every
 * lesson is `pending` (never posted until she has reviewed it) and its story is a `draft`.
 *
 * Plain Khmer for a market seller or a mother: short sentences, everyday words, Cambodian examples, digits 0-9. Every
 * source was opened and checked on 30/11/2026 — the note above each lesson says where and how it is graded. The Khmer of
 * an ayah or a hadith gives its meaning, not the Arabic itself, to be confirmed by the advisor. Pure data.
 */
import * as G from "@/lib/islamic/glossary"
import type { IslamicTip } from "@/lib/islamic-tips"

const quran = (surah: string, s: number, a: number) => ({ label: `${surah} ${s}:${a}`, url: `https://quran.com/${s}/${a}` })
const bukhari = (n: number) => ({ label: `Sahih al-Bukhari ${n}`, url: `https://sunnah.com/bukhari:${n}` })
const muslim = (n: number) => ({ label: `Sahih Muslim ${n}`, url: `https://sunnah.com/muslim:${n}` })

const SAYS = `${G.PROPHET_FULL} មានប្រសាសន៍ថា៖`
const ALLAH_SAYS = "អល់ឡោះមានបន្ទូលថា៖"
const STORY_HADITH = "📖 ដំណើររឿងប្រវត្តិ (ដំណើរដើមទងនៃហាទីស)៖"
const STORY_AYAH = "📖 ដំណើររឿងប្រវត្តិ (ដំណើរដើមទងនៃអាយ៉ាត់)៖"

export const NEW_ISLAMIC_TIPS: IslamicTip[] = [
  // Verified: https://sunnah.com/bukhari:2387 (Sahih al-Bukhari — sahih; Abu Hurairah: «Whoever takes the money of the
  // people with the intention of repaying it, Allah will repay it on his behalf …») and the story
  // https://sunnah.com/bukhari:2291 (sahih; the 1,000 dinars sent in a piece of wood).
  {
    id: "isl-intend-repay",
    topic: "islamic",
    pending: true,
    poster: { principle: "អ្នកខ្ចីដោយចិត្តពិតចង់សង អល់ឡោះនឹងជួយឱ្យគាត់សងរួច។", takeaway: "មុនខ្ចី គិតឱ្យច្បាស់ថានឹងសងពីលុយណា ហើយកំណត់ថ្ងៃសងឱ្យទៀង។" },
    title: { km: "ខ្ចីដោយចិត្តចង់សង", en: "Borrow meaning to repay" },
    body: {
      km: "អ្នកខ្ចីលុយគេ ដោយចិត្តពិតចង់សង អល់ឡោះនឹងជួយឱ្យគាត់សងរួច។ តែអ្នកខ្ចីដោយគិតថាមិនសង អល់ឡោះនឹងធ្វើឱ្យគាត់វិនាស។ មុនខ្ចី ចូរគិតឱ្យច្បាស់ថា នឹងសងពីលុយណា។",
      en: "Whoever borrows truly meaning to repay, Allah helps him repay; whoever borrows meaning to waste it, Allah ruins him. Before you borrow, know where the repayment will come from.",
    },
    story: {
      draft: true,
      caption: [
        "",
        STORY_HADITH,
        "ព្យាការី ﷺ ប្រាប់រឿងបុរសម្នាក់ពីសម័យមុន ដែលខ្ចីលុយគេ 1000 ឌីណារ ដោយយកអល់ឡោះជាសាក្សី។ ដល់ថ្ងៃសង គាត់រកទូកមិនបាន ក៏ដាក់លុយក្នុងដុំឈើ ហើយបណ្តែតតាមសមុទ្រ។ ម្ចាស់បំណុលរើសបានដុំឈើនោះ។ ក្រោយមក បុរសនោះនៅតែយកលុយមកសងម្តងទៀត (Sahih al-Bukhari 2291)។",
        "",
        SAYS,
        "«អ្នកណាខ្ចីលុយគេ ដោយចង់សងវិញ អល់ឡោះនឹងជួយគាត់សង។ អ្នកណាខ្ចីដោយចង់បំផ្លាញវា អល់ឡោះនឹងបំផ្លាញគាត់» (Sahih al-Bukhari 2387)។",
        "",
        "💡 មេរៀនហិរញ្ញវត្ថុ៖ មុនខ្ចី គិតឱ្យច្បាស់ថាសងពីលុយណា ហើយសងឱ្យទាន់ថ្ងៃ ទោះគ្មាននរណាទារ។",
      ],
    },
    ref: bukhari(2387),
  },
  // Verified: https://sunnah.com/bukhari:2305 (Sahih al-Bukhari — sahih; Abu Hurairah: the camel a year older given back,
  // «The best amongst you is the one who pays the rights of others generously»). The story is the hadith itself.
  {
    id: "isl-repay-best",
    topic: "islamic",
    pending: true,
    poster: { principle: "អ្នកល្អបំផុតក្នុងចំណោមយើង គឺអ្នកដែលសងគេបានល្អ។", takeaway: "សងឱ្យគ្រប់ ទាន់ពេល ហើយអរគុណអ្នកដែលឱ្យខ្ចី ឈ្មោះល្អមានតម្លៃជាងលុយ។" },
    title: { km: "អ្នកល្អ គឺអ្នកសងល្អ", en: "The best are those who repay well" },
    body: {
      km: `${G.PROPHET_FULL} ជំពាក់គេអូដ្ឋមួយ ហើយបានសងវិញនូវអូដ្ឋដែលល្អជាង។ សងបំណុលឱ្យគ្រប់ ទាន់ពេល និងដោយចិត្តល្អ នេះជាលក្ខណៈរបស់មនុស្សល្អ។`,
      en: "The Prophet ﷺ owed a man a camel and paid him back with a better one. Repay in full, on time and with a good heart — that is the mark of a good person.",
    },
    story: {
      draft: true,
      caption: [
        "",
        STORY_HADITH,
        "Abu Hurairah បានរាយការណ៍ថា៖ ព្យាការី ﷺ ជំពាក់បុរសម្នាក់នូវអូដ្ឋមួយ។ ពេលគាត់មកទារ គេរកអូដ្ឋអាយុដូចគ្នាមិនឃើញ ឃើញតែអូដ្ឋចាស់ជាងមួយឆ្នាំ ដែលល្អជាង។ ព្យាការីថា «ឱ្យគាត់ទៅ»។ បុរសនោះនិយាយថា «លោកសងខ្ញុំគ្រប់ សូមអល់ឡោះតបស្នងលោកវិញ»។",
        "",
        SAYS,
        "«អ្នកល្អបំផុតក្នុងចំណោមអ្នករាល់គ្នា គឺអ្នកដែលសងសិទ្ធិគេបានល្អបំផុត» (Sahih al-Bukhari 2305)។",
        "",
        "💡 មេរៀនហិរញ្ញវត្ថុ៖ សងបំណុលឱ្យគ្រប់ ទាន់ពេល កុំឱ្យគេទារច្រើនដង — ឈ្មោះល្អ ធ្វើឱ្យគេហ៊ានជួយយើងម្តងទៀត។",
      ],
    },
    ref: bukhari(2305),
  },
  // Verified: https://quran.com/5/90 (Al-Ma'idah 5:90 — «Intoxicants, gambling, idols, and drawing lots for decisions are
  // all evil of Satan's handiwork. So shun them …») and the story https://sunnah.com/abudawud:3670 (Sunan Abi Dawud 3670 —
  // graded Sahih by Al-Albani: Umar's du'a «give us a satisfactory explanation about wine», then «Will ye not then
  // abstain?» — «We abstained»).
  {
    id: "isl-no-gambling",
    topic: "islamic",
    pending: true,
    poster: { principle: "ស្រា និងល្បែងស៊ីសង ជាអំពើកខ្វក់ ចូរចៀសឱ្យឆ្ងាយ។", takeaway: "លុយទិញឆ្នោត ឬភ្នាល់បាល់តាមទូរស័ព្ទ យកទៅសន្សំវិញ ទើបលុយនៅជាប់ដៃពិតៗ។" },
    title: { km: "ឆ្នោត និងការភ្នាល់ ជារបស់ហារ៉ាម", en: "Lottery and betting are forbidden" },
    body: {
      km: "ឆ្នោត ភ្នាល់បាល់ ភ្នាល់មាន់ ឬល្បែងតាមអនឡាញ សុទ្ធតែជាល្បែងស៊ីសង ដែលអល់ឡោះហាមឃាត់។ វាស៊ីលុយគ្រួសារបន្តិចម្តងៗ ហើយនាំឱ្យជំពាក់គេ។ យកលុយនោះទៅសន្សំវិញ។",
      en: "Lottery tickets, football bets, cockfight bets and online games of chance are all gambling, which Allah forbids. They eat the family's money little by little and lead to debt. Save that money instead.",
    },
    story: {
      draft: true,
      caption: [
        "",
        STORY_AYAH,
        "លោក Umar បានបួងសួងម្តងហើយម្តងទៀតថា «ឱ អល់ឡោះ! សូមបញ្ជាក់ឱ្យច្បាស់អំពីស្រា»។ ចុងក្រោយ អាយ៉ាត់ក្នុងស៊ូរ៉ាត់ Al-Ma'idah ត្រូវបានបញ្ចុះ ដោយសួរថា «តើអ្នកនឹងឈប់ឬនៅ?» លោក Umar ឆ្លើយថា «យើងឈប់ហើយ» (Sunan Abi Dawud 3670)។",
        "",
        ALLAH_SAYS,
        "«ឱ អ្នកមានជំនឿ! ស្រា ល្បែងស៊ីសង រូបបដិមា និងការចាប់ឆ្នោតទាយ ជាអំពើកខ្វក់ពីការងាររបស់សាតាំង ចូរចៀសវាង ដើម្បីឱ្យអ្នកជោគជ័យ» (ស៊ូរ៉ាត់ Al-Ma'idah: អាយ៉ាត់ 90)។",
        "",
        "💡 មេរៀនហិរញ្ញវត្ថុ៖ កុំរកលុយដោយសំណាង — លុយទិញឆ្នោត ឬភ្នាល់ ដាក់សន្សំវិញ ទើបលុយនៅជាប់ដៃ។",
      ],
    },
    ref: quran("Al-Ma'idah", 5, 90),
  },
  // Verified: https://sunnah.com/bukhari:59 (Sahih al-Bukhari — sahih; Abu Hurairah: the Bedouin who asked about the Hour,
  // «When honesty is lost, then wait for the Hour … When the power or authority comes in the hands of unfit persons»).
  {
    id: "isl-amanah",
    topic: "islamic",
    pending: true,
    poster: { principle: "ពេលភាពស្មោះត្រង់ត្រូវបាត់បង់ ចូររង់ចាំថ្ងៃបរលោក។", takeaway: "លុយគេផ្ញើ លុយហាង ឬលុយក្រុមតុងទីន ទុកដាច់ពីលុយខ្លួន ហើយកត់ត្រាឱ្យច្បាស់។" },
    title: { km: "រក្សាលុយដែលគេទុកចិត្តឱ្យកាន់", en: "Keep what is entrusted to you" },
    body: {
      km: "លុយដែលគេផ្ញើទុក លុយហាងរបស់ថៅកែ ឬលុយក្រុមតុងទីនដែលយើងកាន់ គឺជាការទុកចិត្តពីគេ។ កុំយកទៅចាយផ្ទាល់ខ្លួន ទោះតែមួយភ្លែតក៏ដោយ ហើយកត់ត្រាឱ្យច្បាស់។",
      en: "Money left with you, the shop's takings you handle for the owner, or the tontine money you hold is a trust (amanah). Never spend it on yourself, even for a moment, and keep a clear record.",
    },
    story: {
      draft: true,
      caption: [
        "",
        STORY_HADITH,
        "Abu Hurairah បានរាយការណ៍ថា៖ អារ៉ាប់វាលខ្សាច់ម្នាក់មកសួរព្យាការី ﷺ ថា «តើថ្ងៃបរលោកមកដល់ពេលណា?» ព្យាការីឆ្លើយដូចខាងក្រោម។ ពេលគាត់សួរទៀតថា «តើភាពស្មោះត្រង់បាត់យ៉ាងដូចម្តេច?» ព្យាការីឆ្លើយថា «ពេលការងារត្រូវប្រគល់ឱ្យអ្នកដែលមិនសមនឹងវា»។",
        "",
        SAYS,
        "«ពេលភាពស្មោះត្រង់ត្រូវបាត់បង់ ចូររង់ចាំថ្ងៃបរលោកចុះ» (Sahih al-Bukhari 59)។",
        "",
        "💡 មេរៀនហិរញ្ញវត្ថុ៖ លុយគេផ្ញើ ឬលុយតុងទីន ទុកដាច់ពីលុយខ្លួន កត់ត្រាឱ្យច្បាស់ ហើយប្រគល់វិញឱ្យគ្រប់។",
      ],
    },
    ref: bukhari(59),
  },
  // Verified: https://quran.com/2/188 (Al-Baqarah 2:188 — «Do not consume one another's wealth unjustly, nor deliberately
  // bribe authorities in order to devour a portion of others' property, knowing that it is a sin») and the story
  // https://sunnah.com/bukhari:7174 (sahih; Abu Humaid al-Sa'idi: the zakat collector's «gift», «Why didn't he stay at his
  // father's and mother's house …»).
  {
    id: "isl-no-bribe",
    topic: "islamic",
    pending: true,
    poster: { principle: "កុំស៊ីទ្រព្យគ្នាដោយអយុត្តិធម៌ ហើយកុំយកលុយទៅសូកអ្នកមានអំណាច។", takeaway: "រកលុយតាមផ្លូវត្រង់ លុយដែលគេឱ្យព្រោះតែតំណែង មិនមែនជាលុយរបស់យើងទេ។" },
    title: { km: "កុំសូក និងកុំស៊ីសំណូក", en: "No bribes, given or taken" },
    body: {
      km: "កុំយកលុយទៅសូកមន្ត្រី ដើម្បីបានរបស់ដែលមិនមែនជាសិទ្ធិខ្លួន ហើយកុំទទួល «កាដូ» ព្រោះតែតំណែងរបស់ខ្លួន។ លុយបែបនេះគ្មានពរជ័យទេ។",
      en: "Never pay an official to get what is not rightfully yours, and never accept a «gift» given only because of your position. Such money carries no blessing.",
    },
    story: {
      draft: true,
      caption: [
        "",
        STORY_HADITH,
        "Abu Humaid al-Sa'idi បានរាយការណ៍ថា៖ បុរសម្នាក់ដែលព្យាការី ﷺ ចាត់ឱ្យប្រមូលហ្សាកាត់ ត្រឡប់មកនិយាយថា «នេះសម្រាប់លោក ហើយនេះគេឱ្យខ្ញុំជាកាដូ»។ ព្យាការីមានប្រសាសន៍ថា «ហេតុអ្វីគាត់មិនអង្គុយនៅផ្ទះឪពុកម្តាយ ចាំមើលថាគេឱ្យកាដូគាត់ឬទេ?» (Sahih al-Bukhari 7174)។",
        "",
        ALLAH_SAYS,
        "«កុំស៊ីទ្រព្យគ្នាដោយអយុត្តិធម៌ ហើយកុំយកវាទៅសូកអ្នកមានអំណាច ដើម្បីស៊ីទ្រព្យគេ ទាំងដឹងថាជាបាប» (ស៊ូរ៉ាត់ Al-Baqarah: អាយ៉ាត់ 188)។",
        "",
        "💡 មេរៀនហិរញ្ញវត្ថុ៖ រកលុយតាមផ្លូវត្រង់ — លុយសូក ឬកាដូព្រោះតែតំណែង គ្មានពរជ័យទេ។",
      ],
    },
    ref: quran("Al-Baqarah", 2, 188),
  },
  // Verified: https://sunnah.com/bukhari:6446 (Sahih al-Bukhari — sahih; Abu Hurairah: «Wealth is not in having many
  // possessions, but rather (true) wealth is feeling sufficiency in the soul») and the story
  // https://sunnah.com/bukhari:1469 (sahih; Abu Sa'id al-Khudri: the Ansar who asked until nothing was left).
  {
    id: "isl-rich-soul",
    topic: "islamic",
    pending: true,
    poster: { principle: "អ្នកមានពិត មិនមែនមានទ្រព្យច្រើនទេ គឺមានចិត្តគ្រប់គ្រាន់។", takeaway: "ចាយតាមចំណូលដែលមាន ហើយកុំខ្ចីលុយមកទិញរបស់ ដើម្បីតែតាមគេ។" },
    title: { km: "អ្នកមានពិត គឺចិត្តដែលគ្រប់គ្រាន់", en: "True wealth is a heart that has enough" },
    body: {
      km: "ភាពមានពិតប្រាកដ មិនមែននៅលើលុយច្រើន ផ្ទះធំ ឬម៉ូតូថ្មីទេ គឺនៅលើចិត្តដែលដឹងថាខ្លួនមានគ្រប់គ្រាន់។ ចាយតាមចំណូលដែលមាន ហើយកុំខ្ចីលុយមកតាមគេ។",
      en: "Real richness is not much money, a big house or a new motorbike — it is a heart that knows it has enough. Live on what you earn, and never borrow to keep up with others.",
    },
    story: {
      draft: true,
      caption: [
        "",
        STORY_HADITH,
        "Abu Sa'id al-Khudri បានរាយការណ៍ថា៖ អ្នកស្រុកម៉ាឌីណះខ្លះ សុំទ្រព្យពីព្យាការី ﷺ ម្តងហើយម្តងទៀត រហូតអស់ពីដៃ។ ព្យាការីមានប្រសាសន៍ថា «អ្នកណាទប់ចិត្តមិនសុំ អល់ឡោះនឹងឱ្យគាត់ស្កប់ចិត្ត ហើយអ្នកណាពឹងខ្លួនឯង អល់ឡោះនឹងឱ្យគាត់គ្រប់គ្រាន់» (Sahih al-Bukhari 1469)។",
        "",
        SAYS,
        "«ភាពមាន មិនមែនដោយមានទ្រព្យច្រើនទេ តែភាពមានពិត គឺចិត្តដែលគ្រប់គ្រាន់» (Sahih al-Bukhari 6446)។",
        "",
        "💡 មេរៀនហិរញ្ញវត្ថុ៖ ចាយតាមចំណូល មិនមែនតាមអ្នកជិតខាង — ចិត្តស្កប់ ទើបលុយនៅសល់សម្រាប់សន្សំ។",
      ],
    },
    ref: bukhari(6446),
  },
  // Verified: https://sunnah.com/muslim:2963 (Sahih Muslim — sahih; the page shows it as «Sahih Muslim 2963a», Abu
  // Hurairah: «When one of you looks at one who stands at a higher level than you in regard to wealth … he should also see
  // one who stands at a lower level») and https://sunnah.com/muslim:1054 (sahih; «He is successful who has accepted Islam,
  // who has been provided with sufficient for his want and been made contented by Allah …»).
  {
    id: "isl-look-below",
    topic: "islamic",
    pending: true,
    poster: { principle: "ចូរមើលអ្នកដែលមានតិចជាងយើង កុំមើលតែអ្នកដែលមានជាង។", takeaway: "ឈប់ប្រៀបធៀបខ្លួនជាមួយគេលើហ្វេសប៊ុក អរគុណលើអ្វីដែលមាន ហើយសន្សំបន្តិចម្តងៗ។" },
    title: { km: "មើលអ្នកដែលនៅក្រោមយើង", en: "Look at those who have less" },
    body: {
      km: "ពេលឃើញអ្នកជិតខាងទិញឡានថ្មី ឬឃើញគេដើរលេងរហូតលើហ្វេសប៊ុក ចូរនឹកដល់អ្នកដែលមានតិចជាងយើងផង។ ចិត្តនឹងស្ងប់ ហើយយើងមិនចាយហួសដៃ ដើម្បីតាមគេ។",
      en: "When a neighbour buys a new car or someone on Facebook seems always on holiday, think also of those who have less than you. Your heart settles, and you won't overspend to keep up.",
    },
    story: {
      draft: true,
      caption: [
        "",
        STORY_HADITH,
        "ព្យាការី ﷺ បង្រៀនថា៖ «អ្នកដែលជោគជ័យ គឺអ្នកដែលចូលឥស្លាម មានអាហារគ្រប់គ្រាន់ ហើយអល់ឡោះធ្វើឱ្យគាត់ស្កប់ចិត្តនឹងអ្វីដែលទ្រង់ប្រទាន» (Sahih Muslim 1054)។ ហាទីសខាងក្រោម បង្ហាញផ្លូវទៅរកចិត្តស្កប់នោះ។",
        "",
        SAYS,
        "«ពេលអ្នកណាម្នាក់ឃើញអ្នកដែលមានទ្រព្យ ឬរូបរាងល្អជាងខ្លួន ចូរមើលអ្នកដែលនៅក្រោមខ្លួនផងដែរ» (Sahih Muslim 2963)។",
        "",
        "💡 មេរៀនហិរញ្ញវត្ថុ៖ ឈប់ប្រៀបធៀបខ្លួនជាមួយគេលើហ្វេសប៊ុក — អរគុណលើអ្វីដែលមាន ហើយសន្សំបន្តិចម្តងៗ។",
      ],
    },
    ref: muslim(2963),
  },
  // Verified: https://sunnah.com/bukhari:1395 (Sahih al-Bukhari — sahih; Ibn Abbas: Mu'adh sent to Yemen, «… Zakat from
  // their property and it is to be taken from the wealthy among them and given to the poor»). The story is the hadith.
  {
    id: "isl-zakat",
    topic: "islamic",
    pending: true,
    poster: { principle: "ហ្សាកាត់ត្រូវយកពីអ្នកមាន ហើយប្រគល់ឱ្យអ្នកក្រ។", takeaway: "កត់ត្រាលុយសន្សំ មាស និងទំនិញក្នុងហាងឱ្យច្បាស់ ដើម្បីដឹងថាត្រូវចេញហ្សាកាត់ប៉ុន្មាន។" },
    title: { km: "ហ្សាកាត់ ជាចំណែករបស់អ្នកក្រ", en: "Zakat is the share of the poor" },
    body: {
      km: "ហ្សាកាត់ជាកាតព្វកិច្ច មិនមែនជាទានស្ម័គ្រចិត្តទេ។ វាជាចំណែករបស់អ្នកក្រ ដែលនៅក្នុងទ្រព្យរបស់អ្នកមាន។ កត់ត្រាលុយសន្សំ មាស និងទំនិញក្នុងហាងឱ្យច្បាស់ ដើម្បីគណនាបានត្រឹមត្រូវ។",
      en: "Zakat is a duty, not a voluntary gift: it is the poor's share within the wealth of those who have enough. Keep clear records of your savings, gold and shop stock so you can work it out correctly.",
    },
    story: {
      draft: true,
      caption: [
        "",
        STORY_HADITH,
        "Ibn Abbas បានរាយការណ៍ថា៖ ពេលព្យាការី ﷺ ចាត់លោក Mu'adh ទៅយេម៉ែន លោកផ្តាំឱ្យអញ្ជើញគេជឿលើអល់ឡោះ និងសឡាតប្រាំពេល។ បើគេទទួល ចូរប្រាប់គេថា អល់ឡោះបានដាក់ហ្សាកាត់លើទ្រព្យរបស់គេ។",
        "",
        SAYS,
        "«... ហ្សាកាត់ ត្រូវយកពីអ្នកមានក្នុងចំណោមពួកគេ ហើយប្រគល់ឱ្យអ្នកក្រក្នុងចំណោមពួកគេ» (Sahih al-Bukhari 1395)។",
        "",
        "💡 មេរៀនហិរញ្ញវត្ថុ៖ កត់ត្រាលុយសន្សំ មាស និងទំនិញក្នុងហាងពេញមួយឆ្នាំ ដើម្បីគណនាហ្សាកាត់បានត្រឹមត្រូវ។",
      ],
    },
    ref: bukhari(1395),
  },
  // Verified: https://quran.com/17/26 (Al-Isra 17:26 — «Give to close relatives their due, as well as the poor and needy
  // travellers. And do not spend wastefully»; 17:27 on the same page — «Surely the wasteful are like brothers to the
  // devils») and the story https://sunnah.com/bukhari:1477 (sahih; al-Mughira's letter to Mu'awiya: Allah hates for you
  // vain talk, wasting wealth and asking too much).
  {
    id: "isl-no-squander",
    topic: "islamic",
    pending: true,
    poster: { principle: "ចូរផ្តល់សិទ្ធិដល់សាច់ញាតិ និងអ្នកក្រ ហើយកុំបំផ្លាញទ្រព្យចោល។", takeaway: "មុនរៀបការ ឬធ្វើពិធីធំ ធ្វើថវិកាឱ្យច្បាស់ ហើយកុំខ្ចីលុយមកចាយដើម្បីតែមុខមាត់។" },
    title: { km: "កុំបំផ្លាញលុយចោល", en: "Don't squander your money" },
    body: {
      km: "ចាយលើពិធីការហួសដៃ ដើម្បីតែមុខមាត់ ឬខ្ចីលុយមកទិញរបស់ដែលមិនចាំបាច់ គឺជាការបំផ្លាញទ្រព្យ។ ចាយលើអ្វីដែលមានប្រយោជន៍ ហើយជួយឪពុកម្តាយ សាច់ញាតិ និងអ្នកក្រជាមុនសិន។",
      en: "Overspending on a wedding just for show, or borrowing for things you don't need, is squandering. Spend on what is useful, and look after parents, relatives and the poor first.",
    },
    story: {
      draft: true,
      caption: [
        "",
        STORY_HADITH,
        "លោក Mu'awiya សុំឱ្យលោក al-Mughira សរសេរប្រាប់អ្វីដែលបានឮពីព្យាការី ﷺ។ លោកសរសេរថា ព្យាការីមានប្រសាសន៍ថា «អល់ឡោះមិនពេញចិត្តបីយ៉ាង៖ ការនិយាយឥតប្រយោជន៍ ការបំផ្លាញទ្រព្យចោល និងការសុំច្រើនពេក» (Sahih al-Bukhari 1477)។",
        "",
        ALLAH_SAYS,
        "«ចូរផ្តល់សិទ្ធិដល់សាច់ញាតិ អ្នកក្រ និងអ្នកដំណើរ ហើយកុំបំផ្លាញទ្រព្យចោល។ អ្នកបំផ្លាញទ្រព្យ ដូចជាបងប្អូនរបស់សាតាំង» (ស៊ូរ៉ាត់ Al-Isra: អាយ៉ាត់ 26–27)។",
        "",
        "💡 មេរៀនហិរញ្ញវត្ថុ៖ មុនរៀបការ ឬធ្វើពិធីធំ ធ្វើថវិកាឱ្យច្បាស់ ហើយកុំខ្ចីលុយមកចាយដើម្បីមុខមាត់។",
      ],
    },
    ref: quran("Al-Isra", 17, 26),
  },
  // Verified: https://sunnah.com/bukhari:2076 (Sahih al-Bukhari — sahih; Jabir: «May Allah's mercy be on him who is lenient
  // in his buying, selling, and in demanding back his money») and the story https://sunnah.com/bukhari:2077 (sahih;
  // Hudhaifa: the man before us who told his employees to give the well-off time — «Excuse him»).
  {
    id: "isl-easy-dealing",
    topic: "islamic",
    pending: true,
    poster: { principle: "អល់ឡោះមេត្តាដល់អ្នកដែលទន់ភ្លន់ ពេលទិញ ពេលលក់ និងពេលទារលុយ។", takeaway: "ទារបំណុលដោយពាក្យសុភាព កុំធ្វើឱ្យគេខ្មាសមុខអ្នកដទៃ ហើយកុំតថ្លៃអ្នកលក់តូចៗពេក។" },
    title: { km: "ទិញ លក់ និងទារលុយ ដោយចិត្តទូលាយ", en: "Be easy when you buy, sell or collect" },
    body: {
      km: "ពេលទិញ កុំតថ្លៃអ្នកលក់តូចតាចពេក។ ពេលលក់ ដាក់តម្លៃសមរម្យ។ ពេលទារលុយ និយាយដោយសុភាព កុំធ្វើឱ្យគេខ្មាសមុខអ្នកដទៃ។ អល់ឡោះមេត្តាដល់អ្នកដែលទន់ភ្លន់។",
      en: "When buying, don't haggle a small seller down too hard. When selling, ask a fair price. When collecting money, speak kindly and never shame anyone in public. Allah's mercy is on the easy-going.",
    },
    story: {
      draft: true,
      caption: [
        "",
        STORY_HADITH,
        "Hudhaifa បានរាយការណ៍ថា ព្យាការី ﷺ ប្រាប់រឿងបុរសម្នាក់ពីសម័យមុន។ ពេលគាត់ស្លាប់ គេសួរថា «តើអ្នកធ្លាប់ធ្វើអំពើល្អអ្វី?» គាត់ឆ្លើយថា «ខ្ញុំប្រាប់អ្នកធ្វើការ ឱ្យទុកពេលដល់អ្នកជំពាក់»។ អល់ឡោះក៏លើកលែងទោសឱ្យគាត់ (Sahih al-Bukhari 2077)។",
        "",
        SAYS,
        "«សូមអល់ឡោះមេត្តាដល់អ្នកដែលទន់ភ្លន់ ពេលលក់ ពេលទិញ និងពេលទារលុយវិញ» (Sahih al-Bukhari 2076)។",
        "",
        "💡 មេរៀនហិរញ្ញវត្ថុ៖ ទារបំណុលដោយសុភាព ហើយដាក់តម្លៃសមរម្យ — អតិថិជនល្អ មានតម្លៃជាងលុយមួយថ្ងៃ។",
      ],
    },
    ref: bukhari(2076),
  },
  // Verified: https://sunnah.com/bukhari:2227 (Sahih al-Bukhari — sahih; Abu Hurairah, hadith qudsi: «I will be against
  // three persons on the Day of Resurrection … one who employs a laborer and gets the full work done by him but does not
  // pay him his wages») and the story https://sunnah.com/bukhari:2272 (sahih; the three men in the cave — the third kept
  // and grew a worker's unpaid wage, then gave him all of it).
  {
    id: "isl-pay-worker",
    topic: "islamic",
    pending: true,
    poster: { principle: "អល់ឡោះនឹងប្រឆាំងអ្នកដែលប្រើគេធ្វើការ ហើយមិនបើកប្រាក់ឈ្នួលឱ្យ។", takeaway: "បើកប្រាក់ខែកម្មករ និងអ្នកជួយលក់ឱ្យគ្រប់ ទាន់ថ្ងៃ ហើយកត់ត្រារាល់ការបើកឱ្យច្បាស់។" },
    title: { km: "បើកប្រាក់ឈ្នួលឱ្យគ្រប់ និងទាន់ពេល", en: "Pay wages in full and on time" },
    body: {
      km: "កម្មករ អ្នកជួយលក់ក្នុងហាង ឬជាងជួសជុលផ្ទះ ធ្វើការឱ្យយើងហើយ ត្រូវបើកលុយឱ្យគេគ្រប់ និងទាន់ពេល។ កុំពន្យារ ឬកាត់លុយគេដោយគ្មានហេតុផល។",
      en: "Workers, shop helpers or the builder fixing your house — once they have done the work, pay them in full and on time. Never delay or cut their pay without reason.",
    },
    story: {
      draft: true,
      caption: [
        "",
        STORY_HADITH,
        "ព្យាការី ﷺ ប្រាប់រឿងបុរសបីនាក់ ជាប់ក្នុងរូងភ្នំ ព្រោះថ្មធំបិទមាត់រូង។ អ្នកទីបីបួងសួងថា «ខ្ញុំយកប្រាក់ឈ្នួលរបស់កម្មករម្នាក់ ដែលចាកចេញដោយមិនយក ទៅរកស៊ី។ ពេលគាត់ត្រឡប់មក ខ្ញុំឱ្យគាត់ទាំងអស់ ទាំងហ្វូងសត្វ»។ ថ្មក៏រមៀលចេញ (Sahih al-Bukhari 2272)។",
        "",
        SAYS,
        "«អល់ឡោះមានបន្ទូលថា៖ យើងនឹងប្រឆាំងមនុស្សបីនាក់នៅថ្ងៃបរលោក ... ម្នាក់គឺអ្នកដែលជួលកម្មករឱ្យធ្វើការរួច ហើយមិនបើកប្រាក់ឈ្នួល» (Sahih al-Bukhari 2227)។",
        "",
        "💡 មេរៀនហិរញ្ញវត្ថុ៖ ទុកលុយប្រាក់ខែកម្មករដាច់ដោយឡែក ហើយបើកឱ្យគ្រប់ ទាន់ថ្ងៃ — ប្រាក់ឈ្នួលគេ ជាបំណុលរបស់យើង។",
      ],
    },
    ref: bukhari(2227),
  },
  // Verified: https://sunnah.com/muslim:1015 (Sahih Muslim — sahih; Abu Hurairah: «O people, Allah is Good and He therefore,
  // accepts only that which is good … his diet is unlawful … How can then his supplication be accepted?»). The story is
  // the hadith itself.
  {
    id: "isl-halal-income",
    topic: "islamic",
    pending: true,
    poster: { principle: "អល់ឡោះល្អ ហើយទ្រង់ទទួលយកតែអ្វីដែលល្អប៉ុណ្ណោះ។", takeaway: "ដឹងឱ្យច្បាស់ថាលុយមកពីណា ចំណូលតិច តែស្អាត ប្រសើរជាងចំណូលច្រើន តែមិនស្អាត។" },
    title: { km: "រកលុយតែតាមផ្លូវហាឡាល់", en: "Earn only by halal means" },
    body: {
      km: "អល់ឡោះល្អ ហើយទ្រង់ទទួលយកតែអ្វីដែលល្អ។ អាហារ សម្លៀកបំពាក់ និងផ្ទះរបស់គ្រួសារ គួរតែមកពីលុយហាឡាល់។ ចំណូលតិច តែស្អាត ប្រសើរជាងចំណូលច្រើន តែមិនស្អាត។",
      en: "Allah is good and accepts only what is good. A family's food, clothes and home should come from halal money. A small, clean income is better than a large, unclean one.",
    },
    story: {
      draft: true,
      caption: [
        "",
        STORY_HADITH,
        "Abu Hurairah បានរាយការណ៍ថា៖ ព្យាការី ﷺ និយាយអំពីបុរសម្នាក់ធ្វើដំណើរឆ្ងាយ សក់រញ៉េរញ៉ៃ ពេញដោយធូលី លើកដៃបួងសួងថា «ឱ ម្ចាស់! ឱ ម្ចាស់!» តែអាហារ ភេសជ្ជៈ និងសម្លៀកបំពាក់របស់គាត់ សុទ្ធតែហារ៉ាម។ «តើការបួងសួងរបស់គាត់ ត្រូវទទួលយ៉ាងដូចម្តេចបាន?»",
        "",
        SAYS,
        "«ឱ មនុស្សទាំងឡាយ! អល់ឡោះល្អ ហើយទ្រង់មិនទទួលយកអ្វីក្រៅពីរបស់ល្អឡើយ» (Sahih Muslim 1015)។",
        "",
        "💡 មេរៀនហិរញ្ញវត្ថុ៖ ដឹងឱ្យច្បាស់ថាលុយមកពីណា — ចំណូលតិចតែស្អាត ប្រសើរជាងចំណូលច្រើនពីការបោក ឬការប្រាក់។",
      ],
    },
    ref: muslim(1015),
  },
]
