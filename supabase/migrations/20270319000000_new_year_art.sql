-- New Year 2027 (founder, 31/12/2026 — «មិនទាន់យកជាការបានទេ»): the text-only card left the poster's middle empty; the
-- app now draws fireworks over the year in gold (national-day-poster.ts › newYearArt). A redrawn card only edits its
-- caption, so the waiting card is withdrawn and sent again with the new poster (REPREVIEW_READY «new-year-art»), only
-- while it still waits for the founder's tap.
update public.scheduled_posts
   set payload = payload || jsonb_build_object('repreview', 'new-year-art')
 where kind = 'NATIONAL_DAY' and post_key = 'new-year-2027-01-01' and status = 'PENDING';
