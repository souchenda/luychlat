-- The Water Festival, 23/11/2026 (founder, 23/11/2026): the text-only poster was refused and the founder's artwork took
-- its place (6750ebe), but a redrawn card only edits its caption and the card of 21/11 sits far up in «LCA Approval» —
-- the founder could not find it. The card is withdrawn and sent again with the new poster (REPREVIEW_READY
-- «water-festival-art»), only while it still waits for the founder's tap.
update public.scheduled_posts
   set payload = payload || jsonb_build_object('repreview', 'water-festival-art')
 where kind = 'NATIONAL_DAY' and post_key = 'water-festival-2026-11-23' and status = 'PENDING';
