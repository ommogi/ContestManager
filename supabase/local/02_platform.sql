-- 02_platform.sql — lo que producción tiene fuera de `public`, que el volcado
-- de 01_schema.sql no incluye. Copiado del catálogo de producción.

-- El volcado deja search_path vacío y otros ajustes en la sesión.
RESET ALL;

-- Auth
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
CREATE TRIGGER backfill_member_links AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.backfill_contest_members_for_new_user();

-- Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.scores, public.notifications;

-- Storage: buckets
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES
  ('org_logos', 'org_logos', true, 2097152, ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
  ('contest-assets', 'contest-assets', true, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp']),
  ('avatars', 'avatars', true, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('inscription-uploads', 'inscription-uploads', false, 26214400, NULL)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage: políticas
CREATE POLICY "Users read own avatar" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY "Users upload own avatar" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY "Users update own avatar" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY "Users delete own avatar" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

CREATE POLICY "org_logos: authenticated upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'org_logos' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY "org_logos: uploader update/delete" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'org_logos' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  WITH CHECK (bucket_id = 'org_logos' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

CREATE POLICY "contest_assets: organizer writes own cover" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'contest-assets' AND (storage.foldername(name))[1] = 'covers' AND public.is_contest_organizer(((storage.foldername(name))[2])::uuid))
  WITH CHECK (bucket_id = 'contest-assets' AND (storage.foldername(name))[1] = 'covers' AND public.is_contest_organizer(((storage.foldername(name))[2])::uuid));

CREATE POLICY "inscription-uploads: participant reads own" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'inscription-uploads' AND (storage.foldername(name))[2] = (SELECT auth.uid())::text);
CREATE POLICY "inscription-uploads: organizers read contest" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'inscription-uploads' AND public.is_contest_member(((storage.foldername(name))[1])::uuid));

-- El cron de purga (0062) se omite: necesita secretos de Vault y llamaría a
-- la app cada 15 minutos.
