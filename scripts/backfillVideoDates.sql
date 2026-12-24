-- PENDING APPROVAL: Q-013 in QUESTIONS.md. Updates about 12,000 rows.
--
-- Fill missing restaurant_videos.posted_at from the video's own id, which
-- both platforms build from the upload time. No scraping. Checked on
-- 2026-12-24 against the 910 videos whose date was known: 902 agree to
-- within a day.
--
-- To undo, set posted_at back to null for the ids in the backup table.

BEGIN;

CREATE TABLE public._backup_video_dates_20261224 AS
  SELECT id FROM public.restaurant_videos WHERE posted_at IS NULL;
ALTER TABLE public._backup_video_dates_20261224 ENABLE ROW LEVEL SECURITY;

-- TikTok: the top 32 bits are Unix seconds.
UPDATE public.restaurant_videos
SET posted_at = to_timestamp(video_id::bigint >> 32)
WHERE platform = 'tiktok' AND posted_at IS NULL AND video_id ~ '^\d{18,19}$';

-- Instagram: the 11-character code is a base-64 number whose bits above the
-- 23rd are milliseconds since Instagram's own epoch, 1314220021721.
UPDATE public.restaurant_videos v
SET posted_at = to_timestamp((floor(m.media_id / 8388608) + 1314220021721) / 1000.0)
FROM (
  SELECT r.id, sum(
    (strpos('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_',
            substr(r.video_id, i, 1)) - 1)::numeric
    * power(64::numeric, 11 - i)) AS media_id
  FROM public.restaurant_videos r CROSS JOIN generate_series(1, 11) AS i
  WHERE r.platform = 'instagram' AND r.posted_at IS NULL
    AND r.video_id ~ '^[A-Za-z0-9_-]{11}$'
  GROUP BY r.id
) m
WHERE v.id = m.id;

COMMIT;
