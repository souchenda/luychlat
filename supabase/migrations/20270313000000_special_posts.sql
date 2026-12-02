-- «ព្រឹត្តិការណ៍ពិសេស» (founder, 2/12/2026 — lib/special-event.ts): a super admin's photo captioned /special becomes a branded
-- poster previewed in «LCA Approval», published to the community channel and the Facebook Page only on ✅ / 🚀 — never on
-- the auto-publish list (post_auto_publish unchanged), never @LuyChlatIslamic. The kind list only grows.

alter table public.scheduled_posts drop constraint if exists scheduled_posts_kind_check;
alter table public.scheduled_posts add constraint scheduled_posts_kind_check check (kind in (
  'MORNING', 'HOLIDAY', 'FUEL', 'EVENING', 'SPOTLIGHT', 'BULLETIN', 'RATES', 'POSTER', 'HOLYDAY', 'DILEMMA',
  'ISLAMIC_DAILY', 'ISLAMIC_FAST', 'ISLAMIC_JUMUAH', 'ISLAMIC_QUIZ', 'ISLAMIC_MORNING', 'ISLAMIC_IFTAR', 'ISLAMIC_NIGHT',
  'ISLAMIC_BULLETIN', 'NATIONAL_DAY', 'FAMILIAR', 'SPECIAL'
));
