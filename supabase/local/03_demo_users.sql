-- 03_demo_users.sql — cuentas y organización que exige seed/demo.sql.
-- SOLO LOCAL: contraseña pública y conocida. No ejecutar en un entorno accesible.
-- Contraseña de todas las cuentas: Demo1234!

WITH demo(id, email) AS (VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001'::uuid, 'org@contestsaas.demo'),
  ('aaaaaaaa-0000-0000-0000-000000000002'::uuid, 'participante@contestsaas.demo'),
  ('aaaaaaaa-0000-0000-0000-000000000003'::uuid, 'jurado@contestsaas.demo'),
  ('bbbbbbbb-0000-0000-0000-000000000001'::uuid, 'juez1@contestsaas.demo'),
  ('bbbbbbbb-0000-0000-0000-000000000002'::uuid, 'juez2@contestsaas.demo'),
  ('bbbbbbbb-0000-0000-0000-000000000003'::uuid, 'juez3@contestsaas.demo'),
  ('bbbbbbbb-0000-0000-0000-000000000004'::uuid, 'juez4@contestsaas.demo')
), new_users AS (
  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    -- GoTrue falla al leer estas columnas si son NULL.
    confirmation_token, recovery_token, email_change, email_change_token_new
  )
  SELECT '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email,
    extensions.crypt('Demo1234!', extensions.gen_salt('bf')), now(),
    '{"provider": "email", "providers": ["email"]}', '{}', now(), now(),
    '', '', '', ''
  FROM demo
  RETURNING id, email
)
INSERT INTO auth.identities (provider_id, user_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
SELECT id::text, id, 'email',
  jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
  now(), now(), now()
FROM new_users;

-- Los perfiles los crea el trigger on_auth_user_created.
UPDATE public.profiles SET account_type = 'org_owner'
WHERE id = 'aaaaaaaa-0000-0000-0000-000000000001';

INSERT INTO public.organizations (id, owner_id, name, slug, locale)
VALUES ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001',
        'Fundació Coral Demo', 'conservatorio-demo', 'ca');

-- Después del INSERT: el trigger de bienvenida también toca los saldos.
UPDATE public.organizations SET ticket_balance = 54, activation_balance = 14
WHERE id = 'bbbbbbbb-0000-0000-0000-000000000001';
