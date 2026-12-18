# Supabase local en Docker

Copia local de Supabase para desarrollar sin tocar producción. El esquema es el
de producción; los datos son de demo.

## Uso

Requiere Docker Desktop en marcha.

```bash
npm run db:start    # levanta los contenedores (la primera vez crea la base y carga la demo)
npm run dev:local   # app contra el Supabase local
npm run db:stop     # para; los datos se conservan
npm run db:reset    # BORRA la base local y la recrea desde cero
npm run db:status   # URLs y claves
```

`npm run dev` sigue usando `.env`, es decir, el proyecto cloud.

| Servicio | URL |
|--|--|
| API | http://127.0.0.1:55321 |
| Postgres | `postgresql://postgres:postgres@127.0.0.1:55322/postgres` |
| Studio | http://127.0.0.1:55323 |
| Correos de Auth | http://127.0.0.1:55324 |

Cuentas, todas con contraseña `Demo1234!`: `org@contestsaas.demo` (organización),
`participante@contestsaas.demo`, `jurado@contestsaas.demo` y
`juez1` … `juez4@contestsaas.demo`.

## `.env.local`

No está en git. En otra máquina, créalo con los valores de
`npm run db:status -- -o env`:

| `.env.local` | Valor |
|--|--|
| `SUPABASE_URL` | `API_URL` |
| `SUPABASE_ANON_KEY` | `ANON_KEY` |
| `SUPABASE_SERVICE_KEY` | `SERVICE_ROLE_KEY` |
| `APP_BASE_URL` | `http://localhost:3000` |

Deja `RESEND_API_KEY` vacía para no enviar correos reales. Para pagos usa solo
claves `sk_test_`.

## De dónde sale la base

`supabase/migrations/` no reproduce producción desde cero: `judge_pool` y los
buckets `avatars` y `contest-assets` no se crean en ningún fichero, y hay dos
versiones `0028`. Por eso las migraciones están desactivadas en
`supabase/config.jsonc` y la base se construye, en orden, con:

1. `supabase/local/00_prelude.sql`: extensiones y permisos por defecto.
2. `supabase/local/01_schema.sql`: volcado de `public`. No editar a mano.
3. `supabase/local/02_platform.sql`: triggers de Auth, Realtime, buckets y políticas de Storage.
4. `supabase/local/03_demo_users.sql`: cuentas y organización demo.
5. `supabase/seed/demo.sql`: concursos de demo.

### Probar una migración nueva

Añade su ruta (`./migrations/00NN_nombre.sql`) a `db.seed.sql_paths` en
`supabase/config.jsonc`, justo antes de `03_demo_users.sql`, y ejecuta
`npm run db:reset`.

### Refrescar el esquema

Cuando la migración ya esté en producción, quita esa línea y vuelve a volcar
(solo estructura, sin datos):

```bash
npx -y supabase@3.7.0 db dump --remote=<project-ref> --schema public -f supabase/local/01_schema.sql
```

Si cambió algo de Storage, Auth o Realtime, actualiza `02_platform.sql` a mano.

## Cuidado

- `supabase/seed/load_demo.mjs` y `demo_files.mjs` leen siempre `.env`: escriben
  en **producción** aunque estés usando `dev:local`.
- Los puertos escuchan en toda la red local y las claves son públicas y conocidas. No metas datos
  personales reales en esta base.
- El logo y la portada por defecto se cargan del cloud (`shared/brand-assets.ts`).
- El login con Google y otros proveedores no está configurado en local.
- El cron de purga de ficheros (`0062`) no está activo en local.

## Railway o Supabase

Este stack es solo de desarrollo. Para Supabase Cloud no hay que hacer nada más.
Para Railway habría que montar Supabase self-hosted con claves propias; los
ficheros `00` a `02` de `supabase/local/` sirven de base para el esquema.
**No** uses `03_demo_users.sql` fuera de local.
