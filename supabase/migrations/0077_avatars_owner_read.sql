-- 0077_avatars_owner_read.sql
-- Changing the profile picture failed with "new row violates row-level
-- security policy".
--
-- settings.vue uploads with `upsert: true`, which Storage runs as
-- INSERT … ON CONFLICT DO UPDATE. Under RLS Postgres only allows that when a
-- SELECT policy lets the caller see the row. 0020 dropped "Public read avatars"
-- to stop anyone listing the bucket, and nothing replaced it, so the upsert has
-- been refused ever since.
--
-- This gives each user read access to their own folder only, the same scope
-- the INSERT / UPDATE / DELETE policies already use. Listing stays closed to
-- everyone else; public URLs keep being served by the CDN as before.
DROP POLICY IF EXISTS "Users read own avatar" ON storage.objects;
CREATE POLICY "Users read own avatar"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );
