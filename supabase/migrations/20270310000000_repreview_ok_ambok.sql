-- «អកអំបុក និងសំពះព្រះខែ», 24/11/2026 (founder, 23/11/2026): the first poster's date line crossed the father's face;
-- the greeting moved into the sky. A redrawn card keeps its old picture, so a card already in «LCA Approval» is withdrawn
-- and sent again with the new poster (REPREVIEW_READY «ok-ambok-text»), only while it waits for the founder's tap.
update public.scheduled_posts
   set payload = payload || jsonb_build_object('repreview', 'ok-ambok-text')
 where kind = 'NATIONAL_DAY' and post_key = 'ok-ambok-2026-11-24' and status = 'PENDING';
