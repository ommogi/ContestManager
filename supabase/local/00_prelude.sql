-- 00_prelude.sql — se ejecuta antes del volcado del esquema.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Supabase concede por defecto todo objeto nuevo de `public` a anon y
-- authenticated. El volcado solo retira permisos a PUBLIC, así que sin esto
-- los RPC que 0063 revocó volverían a ser ejecutables en local y la base
-- sería más permisiva que producción. El propio volcado restaura estos
-- valores por defecto al final.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated, service_role;
