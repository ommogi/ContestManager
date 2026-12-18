


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE TYPE "public"."account_type" AS ENUM (
    'org_owner',
    'user'
);


ALTER TYPE "public"."account_type" OWNER TO "postgres";


CREATE TYPE "public"."category_status" AS ENUM (
    'pending',
    'active',
    'closed'
);


ALTER TYPE "public"."category_status" OWNER TO "postgres";


CREATE TYPE "public"."contest_member_invitation_status" AS ENUM (
    'pending',
    'accepted',
    'rejected'
);


ALTER TYPE "public"."contest_member_invitation_status" OWNER TO "postgres";


CREATE TYPE "public"."contest_role" AS ENUM (
    'organizer',
    'judge',
    'viewer'
);


ALTER TYPE "public"."contest_role" OWNER TO "postgres";


CREATE TYPE "public"."contest_status" AS ENUM (
    'draft',
    'active',
    'finished',
    'cancelled'
);


ALTER TYPE "public"."contest_status" OWNER TO "postgres";


CREATE TYPE "public"."contest_type" AS ENUM (
    'music',
    'general',
    'dance',
    'libre'
);


ALTER TYPE "public"."contest_type" OWNER TO "postgres";


CREATE TYPE "public"."participant_status" AS ENUM (
    'active',
    'eliminated'
);


ALTER TYPE "public"."participant_status" OWNER TO "postgres";


CREATE TYPE "public"."round_status" AS ENUM (
    'pending',
    'active',
    'closed'
);


ALTER TYPE "public"."round_status" OWNER TO "postgres";


CREATE TYPE "public"."scoring_type" AS ENUM (
    'numeric',
    'rank',
    'vote'
);


ALTER TYPE "public"."scoring_type" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."_participants_backfill_name"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  IF (TG_OP = 'INSERT' OR TG_OP = 'UPDATE') THEN
    IF NEW.first_name IS DISTINCT FROM OLD.first_name
       OR NEW.last_name IS DISTINCT FROM OLD.last_name
       OR NEW.name IS NULL OR NEW.name = '' THEN
      NEW.name := TRIM(COALESCE(NEW.first_name, '') || ' ' || COALESCE(NEW.last_name, ''));
      IF NEW.name = '' THEN NEW.name := NULL; END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."_participants_backfill_name"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."apply_round_schedule"("p_round_id" "uuid", "p_rows" "jsonb") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_status  public.round_status;
  v_foreign INTEGER;
  v_updated INTEGER;
BEGIN
  SELECT status INTO v_status FROM public.rounds WHERE id = p_round_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'round_not_found';
  END IF;
  IF v_status = 'closed' THEN
    RAISE EXCEPTION 'round_closed';
  END IF;

  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'invalid_rows';
  END IF;

  SELECT count(*) INTO v_foreign
    FROM jsonb_to_recordset(p_rows) AS r(id UUID)
    LEFT JOIN public.round_participants rp
           ON rp.id = r.id AND rp.round_id = p_round_id
   WHERE rp.id IS NULL;
  IF v_foreign > 0 THEN
    RAISE EXCEPTION 'foreign_round_participant';
  END IF;

  UPDATE public.round_participants rp
     SET performance_time     = r.performance_time,
         performance_end_time = r.performance_end_time,
         schedule_edited_at   = NULL
    FROM jsonb_to_recordset(p_rows)
         AS r(id UUID, performance_time TEXT, performance_end_time TEXT)
   WHERE rp.id = r.id
     AND rp.round_id = p_round_id;
  GET DIAGNOSTICS v_updated = ROW_COUNT;

  RETURN v_updated;
END;
$$;


ALTER FUNCTION "public"."apply_round_schedule"("p_round_id" "uuid", "p_rows" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."apply_round_schedule"("p_round_id" "uuid", "p_rows" "jsonb") IS 'Writes performance_time/performance_end_time for rows of one round in a single statement (KAN-13) and clears schedule_edited_at (KAN-15). Rejects closed rounds and ids from other rounds. Admin client only, behind requireOrgOwnerOrMember.';



CREATE OR REPLACE FUNCTION "public"."backfill_contest_members_for_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'auth', 'pg_temp'
    AS $$
BEGIN
  UPDATE public.contest_members
     SET user_id = NEW.id
   WHERE user_id IS NULL
     AND email IS NOT NULL
     AND lower(email) = lower(NEW.email);
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."backfill_contest_members_for_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."block_round_start_if_contest_not_active"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_contest_status public.contest_status;
BEGIN
  IF NEW.status = 'active' THEN
    SELECT c.status INTO v_contest_status
    FROM public.contests c
    JOIN public.categories cat ON cat.contest_id = c.id
    WHERE cat.id = NEW.category_id;

    IF v_contest_status IS DISTINCT FROM 'active' THEN
      RAISE EXCEPTION 'contest_not_active' USING
        MESSAGE = 'El concurso debe estar activo para iniciar una ronda',
        HINT    = 'Activa el concurso antes de iniciar la ronda.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."block_round_start_if_contest_not_active"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."bulk_enroll_csv"("p_contest_id" "uuid", "p_rows" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_user_id      UUID := auth.uid();
  v_org_id       UUID;
  v_owner_id     UUID;
  v_reg_starts   TIMESTAMPTZ;
  v_status       TEXT;
  v_row          JSONB;
  v_count        INT := 0;
  v_ticket_bal   INT;
  v_cat          RECORD;
  v_age          INT;
  v_current      BIGINT;
  v_participant_id UUID;
  v_inserted_ids UUID[] := ARRAY[]::UUID[];
  v_cat_ids      UUID[] := ARRAY[]::UUID[];
  v_cat_id       UUID;
  v_birthdate    DATE;
  v_dni          TEXT;
  v_email        TEXT;
  v_dup          INT;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'auth_required' USING ERRCODE = '28000'; END IF;

  SELECT organization_id, starts_at, status::TEXT
    INTO v_org_id, v_reg_starts, v_status
    FROM public.contests WHERE id = p_contest_id;
  IF v_org_id IS NULL THEN RAISE EXCEPTION 'contest_not_found'; END IF;
  IF v_status IN ('active','finished','cancelled') THEN RAISE EXCEPTION 'contest_active'; END IF;

  SELECT owner_id INTO v_owner_id FROM public.organizations WHERE id = v_org_id;
  IF v_owner_id <> v_user_id THEN RAISE EXCEPTION 'forbidden'; END IF;

  v_count := jsonb_array_length(p_rows);
  IF v_count = 0 THEN RAISE EXCEPTION 'empty_rows'; END IF;

  SELECT ticket_balance INTO v_ticket_bal
    FROM public.organizations WHERE id = v_org_id FOR UPDATE;
  IF v_ticket_bal < v_count THEN
    RAISE EXCEPTION 'insufficient_tickets: need %, have %', v_count, v_ticket_bal;
  END IF;

  FOR v_row IN SELECT * FROM jsonb_array_elements(p_rows) LOOP
    v_cat_id := (v_row->>'category_id')::UUID;
    v_dni    := NULLIF(v_row->>'dni','');
    v_email  := NULLIF(v_row->>'email','');

    SELECT * INTO v_cat FROM public.categories
     WHERE id = v_cat_id AND contest_id = p_contest_id;
    IF v_cat IS NULL THEN RAISE EXCEPTION 'category_not_found: %', v_cat_id; END IF;

    IF v_dni IS NOT NULL THEN
      SELECT COUNT(*) INTO v_dup FROM public.participants
        WHERE category_id = v_cat_id AND lower(dni) = lower(v_dni) AND status <> 'eliminated';
      IF v_dup > 0 THEN
        RAISE EXCEPTION 'already_enrolled_in_category: dni % cat %', v_dni, v_cat.name;
      END IF;
    END IF;
    IF v_email IS NOT NULL THEN
      SELECT COUNT(*) INTO v_dup FROM public.participants
        WHERE category_id = v_cat_id AND lower(email) = lower(v_email) AND status <> 'eliminated';
      IF v_dup > 0 THEN
        RAISE EXCEPTION 'already_enrolled_in_category: email % cat %', v_email, v_cat.name;
      END IF;
    END IF;

    v_birthdate := (v_row->>'birthdate')::DATE;
    v_age := date_part('year', age(COALESCE(v_reg_starts, now()), v_birthdate::timestamptz))::int;
    IF v_cat.min_age IS NOT NULL AND v_age < v_cat.min_age THEN
      RAISE EXCEPTION 'age_below_min: row % cat %', v_row, v_cat.name;
    END IF;
    IF v_cat.max_age IS NOT NULL AND v_age > v_cat.max_age THEN
      RAISE EXCEPTION 'age_above_max: row % cat %', v_row, v_cat.name;
    END IF;

    IF v_cat.max_participants IS NOT NULL THEN
      SELECT COUNT(*)::bigint INTO v_current
        FROM public.participants
       WHERE category_id = v_cat_id AND status <> 'eliminated';
      v_current := v_current + (SELECT COUNT(*) FROM unnest(v_cat_ids) x WHERE x = v_cat_id);
      IF v_current >= v_cat.max_participants THEN
        RAISE EXCEPTION 'category_full: %', v_cat.name;
      END IF;
    END IF;

    INSERT INTO public.participants(
      contest_id, category_id, user_id, name,
      first_name, last_name, birthdate, dni, country, email, phone, status,
      payment_status
    ) VALUES (
      p_contest_id, v_cat_id, NULL,
      TRIM(COALESCE(v_row->>'first_name','') || ' ' || COALESCE(v_row->>'last_name','')),
      v_row->>'first_name', v_row->>'last_name', v_birthdate,
      v_dni, NULLIF(v_row->>'country',''),
      v_email, NULLIF(v_row->>'phone',''),
      'active', 'free'
    ) RETURNING id INTO v_participant_id;

    PERFORM public.consume_ticket(v_org_id, v_participant_id, p_contest_id, 'csv_import');
    v_inserted_ids := array_append(v_inserted_ids, v_participant_id);
    v_cat_ids      := array_append(v_cat_ids, v_cat_id);
  END LOOP;

  RETURN jsonb_build_object(
    'inserted', v_count,
    'participant_ids', to_jsonb(v_inserted_ids)
  );
END; $$;


ALTER FUNCTION "public"."bulk_enroll_csv"("p_contest_id" "uuid", "p_rows" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."catalog_key"("p_value" "text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'pg_catalog', 'pg_temp'
    AS $$
  SELECT btrim(regexp_replace(
    translate(
      lower(coalesce(p_value, '')),
      'áàâäãåāąéèêëēěęíìîïīóòôöõøōőúùûüūůűñńňçčćýÿšśžźżłŀľřŕďťğ',
      'aaaaaaaaeeeeeeeiiiiioooooooouuuuuuunnncccyysszzzlllrrdtg'
    ),
    '[^a-z0-9]+', ' ', 'g'
  ))
$$;


ALTER FUNCTION "public"."catalog_key"("p_value" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."catalog_key"("p_value" "text") IS 'Accent- and case-insensitive key for catalogue names (KAN-16). Mirrored by composerKey() in shared/works-catalog.ts; keep both identical.';



CREATE OR REPLACE FUNCTION "public"."confirm_inscription_uploads"("p_contest_id" "uuid", "p_user_id" "uuid", "p_participant_id" "uuid", "p_paths" "text"[]) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_confirmed INTEGER;
BEGIN
  UPDATE public.inscription_uploads
     SET participant_id = p_participant_id,
         confirmed_at   = now(),
         purge_after    = NULL
   WHERE contest_id = p_contest_id
     AND user_id    = p_user_id
     AND confirmed_at IS NULL
     AND path = ANY(p_paths);
  GET DIAGNOSTICS v_confirmed = ROW_COUNT;

  UPDATE public.inscription_uploads
     SET purge_after = now()
   WHERE contest_id = p_contest_id
     AND user_id    = p_user_id
     AND confirmed_at IS NULL
     AND NOT (path = ANY(p_paths));

  RETURN v_confirmed;
END;
$$;


ALTER FUNCTION "public"."confirm_inscription_uploads"("p_contest_id" "uuid", "p_user_id" "uuid", "p_participant_id" "uuid", "p_paths" "text"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."consume_activation"("p_org_id" "uuid", "p_contest_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE v_new_balance INT;
BEGIN
  UPDATE public.organizations SET activation_balance = activation_balance - 1
   WHERE id = p_org_id AND activation_balance > 0
   RETURNING activation_balance INTO v_new_balance;
  IF NOT FOUND THEN RAISE EXCEPTION 'insufficient_activations'; END IF;
  INSERT INTO public.billing_transactions
    (organization_id, entity, delta, reason, contest_id, balance_after)
  VALUES (p_org_id, 'activation', -1, 'contest_activation', p_contest_id, v_new_balance);
  RETURN v_new_balance;
END; $$;


ALTER FUNCTION "public"."consume_activation"("p_org_id" "uuid", "p_contest_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."consume_ticket"("p_org_id" "uuid", "p_participant_id" "uuid", "p_contest_id" "uuid", "p_reason" "text") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE v_new_balance INT;
BEGIN
  IF p_reason NOT IN ('enrollment','csv_import','manual_add') THEN
    RAISE EXCEPTION 'invalid_reason';
  END IF;
  UPDATE public.organizations SET ticket_balance = ticket_balance - 1
   WHERE id = p_org_id AND ticket_balance > 0
   RETURNING ticket_balance INTO v_new_balance;
  IF NOT FOUND THEN RAISE EXCEPTION 'insufficient_tickets'; END IF;
  INSERT INTO public.billing_transactions
    (organization_id, entity, delta, reason, participant_id, contest_id, balance_after)
  VALUES (p_org_id, 'ticket', -1, p_reason, p_participant_id, p_contest_id, v_new_balance);
  RETURN v_new_balance;
END; $$;


ALTER FUNCTION "public"."consume_ticket"("p_org_id" "uuid", "p_participant_id" "uuid", "p_contest_id" "uuid", "p_reason" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."credit_activations"("p_org_id" "uuid", "p_quantity" integer, "p_price_cents" integer, "p_stripe_session_id" "text", "p_stripe_event_id" "text") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_new_balance INT;
BEGIN
  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'invalid_quantity';
  END IF;

  IF EXISTS (SELECT 1 FROM public.billing_transactions WHERE stripe_event_id = p_stripe_event_id) THEN
    SELECT activation_balance INTO v_new_balance FROM public.organizations WHERE id = p_org_id;
    RETURN v_new_balance;
  END IF;

  UPDATE public.organizations
     SET activation_balance = activation_balance + p_quantity
   WHERE id = p_org_id
   RETURNING activation_balance INTO v_new_balance;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'org_not_found';
  END IF;

  INSERT INTO public.billing_transactions
    (organization_id, entity, delta, reason, plan, amount_cents, stripe_session_id, stripe_event_id, balance_after)
  VALUES
    (p_org_id, 'activation', p_quantity, 'purchase_activations', NULL, p_price_cents, p_stripe_session_id, p_stripe_event_id, v_new_balance);

  RETURN v_new_balance;
END;
$$;


ALTER FUNCTION "public"."credit_activations"("p_org_id" "uuid", "p_quantity" integer, "p_price_cents" integer, "p_stripe_session_id" "text", "p_stripe_event_id" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."credit_bundle"("p_org_id" "uuid", "p_plan" "text", "p_stripe_session_id" "text", "p_stripe_event_id" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE v_tickets INT; v_activations INT; v_price_cents INT;
        v_new_tickets INT; v_new_activs INT;
BEGIN
  SELECT tickets, activations, price_cents
    INTO v_tickets, v_activations, v_price_cents
    FROM public.get_plan_bundles() WHERE plan = p_plan;
  IF v_tickets IS NULL THEN RAISE EXCEPTION 'unknown_plan: %', p_plan; END IF;
  IF EXISTS (SELECT 1 FROM public.billing_transactions WHERE stripe_event_id = p_stripe_event_id) THEN
    RETURN;
  END IF;
  UPDATE public.organizations
     SET ticket_balance = ticket_balance + v_tickets,
         activation_balance = activation_balance + v_activations
   WHERE id = p_org_id
   RETURNING ticket_balance, activation_balance INTO v_new_tickets, v_new_activs;
  IF NOT FOUND THEN RAISE EXCEPTION 'org_not_found'; END IF;
  INSERT INTO public.billing_transactions
    (organization_id, entity, delta, reason, plan, amount_cents, stripe_session_id, stripe_event_id, balance_after)
  VALUES
    (p_org_id, 'ticket',     v_tickets,     'purchase_bundle', p_plan, v_price_cents, p_stripe_session_id, p_stripe_event_id || ':t', v_new_tickets),
    (p_org_id, 'activation', v_activations, 'purchase_bundle', p_plan, NULL,          p_stripe_session_id, p_stripe_event_id,         v_new_activs);
END; $$;


ALTER FUNCTION "public"."credit_bundle"("p_org_id" "uuid", "p_plan" "text", "p_stripe_session_id" "text", "p_stripe_event_id" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."credit_tickets"("p_org_id" "uuid", "p_quantity" integer, "p_price_cents" integer, "p_stripe_session_id" "text", "p_stripe_event_id" "text") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_new_balance INT;
BEGIN
  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'invalid_quantity';
  END IF;

  -- Idempotency
  IF EXISTS (SELECT 1 FROM public.billing_transactions WHERE stripe_event_id = p_stripe_event_id) THEN
    SELECT ticket_balance INTO v_new_balance FROM public.organizations WHERE id = p_org_id;
    RETURN v_new_balance;
  END IF;

  UPDATE public.organizations
     SET ticket_balance = ticket_balance + p_quantity
   WHERE id = p_org_id
   RETURNING ticket_balance INTO v_new_balance;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'org_not_found';
  END IF;

  INSERT INTO public.billing_transactions
    (organization_id, entity, delta, reason, plan, amount_cents, stripe_session_id, stripe_event_id, balance_after)
  VALUES
    (p_org_id, 'ticket', p_quantity, 'purchase_tickets', NULL, p_price_cents, p_stripe_session_id, p_stripe_event_id, v_new_balance);

  RETURN v_new_balance;
END;
$$;


ALTER FUNCTION "public"."credit_tickets"("p_org_id" "uuid", "p_quantity" integer, "p_price_cents" integer, "p_stripe_session_id" "text", "p_stripe_event_id" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."enroll_participant"("p_token" "text", "p_category_id" "uuid", "p_first_name" "text", "p_last_name" "text", "p_birthdate" "date", "p_dni" "text", "p_country" "text", "p_email" "text", "p_phone" "text") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_contest_id UUID; v_org_id UUID; v_reg_open BOOLEAN;
  v_reg_starts TIMESTAMPTZ; v_cat RECORD; v_age INT; v_count BIGINT;
  v_org_tickets INT; v_participant_id UUID; v_dup INT;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'auth_required' USING ERRCODE = '28000'; END IF;
  SELECT id, organization_id, registration_open, starts_at
    INTO v_contest_id, v_org_id, v_reg_open, v_reg_starts
    FROM public.contests WHERE registration_token = p_token LIMIT 1;
  IF v_contest_id IS NULL THEN RAISE EXCEPTION 'contest_not_found'; END IF;
  IF NOT v_reg_open THEN RAISE EXCEPTION 'registration_closed'; END IF;

  -- Block if user is already a judge in this contest
  IF EXISTS (
    SELECT 1 FROM public.contest_members
     WHERE contest_id = v_contest_id
       AND user_id = v_user_id
       AND role = 'judge'
  ) THEN
    RAISE EXCEPTION 'user_is_judge_in_contest';
  END IF;

  SELECT COUNT(*) INTO v_dup FROM public.participants
   WHERE category_id = p_category_id AND status <> 'eliminated'
     AND (
       user_id = v_user_id
       OR (p_dni   IS NOT NULL AND p_dni   <> '' AND lower(dni)   = lower(p_dni))
       OR (p_email IS NOT NULL AND p_email <> '' AND lower(email) = lower(p_email))
     );
  IF v_dup > 0 THEN RAISE EXCEPTION 'already_enrolled_in_category'; END IF;

  SELECT ticket_balance INTO v_org_tickets FROM public.organizations WHERE id = v_org_id;
  IF v_org_tickets IS NULL OR v_org_tickets <= 0 THEN RAISE EXCEPTION 'insufficient_tickets'; END IF;
  SELECT * INTO v_cat FROM public.categories
   WHERE id = p_category_id AND contest_id = v_contest_id;
  IF v_cat IS NULL THEN RAISE EXCEPTION 'category_not_found'; END IF;
  v_age := date_part('year', age(COALESCE(v_reg_starts, now()), p_birthdate::timestamptz))::int;
  IF v_cat.min_age IS NOT NULL AND v_age < v_cat.min_age THEN RAISE EXCEPTION 'age_below_min'; END IF;
  IF v_cat.max_age IS NOT NULL AND v_age > v_cat.max_age THEN RAISE EXCEPTION 'age_above_max'; END IF;
  IF v_cat.max_participants IS NOT NULL THEN
    SELECT COUNT(*)::bigint INTO v_count FROM public.participants
     WHERE category_id = p_category_id AND status <> 'eliminated';
    IF v_count >= v_cat.max_participants THEN RAISE EXCEPTION 'category_full'; END IF;
  END IF;
  INSERT INTO public.participants(
    contest_id, category_id, user_id, name,
    first_name, last_name, birthdate, dni, country, email, phone, status
  ) VALUES (
    v_contest_id, p_category_id, v_user_id,
    TRIM(COALESCE(p_first_name,'') || ' ' || COALESCE(p_last_name,'')),
    p_first_name, p_last_name, p_birthdate, p_dni, p_country,
    p_email, p_phone, 'active'
  ) RETURNING id INTO v_participant_id;
  PERFORM public.consume_ticket(v_org_id, v_participant_id, v_contest_id, 'enrollment');
  RETURN v_participant_id;
END; $$;


ALTER FUNCTION "public"."enroll_participant"("p_token" "text", "p_category_id" "uuid", "p_first_name" "text", "p_last_name" "text", "p_birthdate" "date", "p_dni" "text", "p_country" "text", "p_email" "text", "p_phone" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."enroll_participant_paid"("p_user_id" "uuid", "p_token" "text", "p_category_id" "uuid", "p_first_name" "text", "p_last_name" "text", "p_birthdate" "date", "p_dni" "text", "p_country" "text", "p_email" "text", "p_phone" "text", "p_session_id" "text", "p_payment_intent" "text", "p_amount_cents" integer) RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_contest_id UUID; v_org_id UUID; v_reg_open BOOLEAN; v_reg_starts TIMESTAMPTZ;
  v_cat RECORD; v_age INT; v_count BIGINT;
  v_existing UUID; v_participant_id UUID; v_dup INT;
BEGIN
  SELECT id INTO v_existing FROM public.participants
   WHERE stripe_checkout_session_id = p_session_id LIMIT 1;
  IF v_existing IS NOT NULL THEN RETURN v_existing; END IF;

  SELECT id, organization_id, registration_open, starts_at
    INTO v_contest_id, v_org_id, v_reg_open, v_reg_starts
    FROM public.contests WHERE registration_token = p_token LIMIT 1;
  IF v_contest_id IS NULL THEN RAISE EXCEPTION 'contest_not_found'; END IF;
  IF NOT v_reg_open THEN RAISE EXCEPTION 'registration_closed'; END IF;

  -- Block if user is already a judge in this contest
  IF p_user_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.contest_members
     WHERE contest_id = v_contest_id
       AND user_id = p_user_id
       AND role = 'judge'
  ) THEN
    RAISE EXCEPTION 'user_is_judge_in_contest';
  END IF;

  SELECT COUNT(*) INTO v_dup FROM public.participants
   WHERE category_id = p_category_id AND status <> 'eliminated'
     AND (
       (p_user_id IS NOT NULL AND user_id = p_user_id)
       OR (p_dni   IS NOT NULL AND p_dni   <> '' AND lower(dni)   = lower(p_dni))
       OR (p_email IS NOT NULL AND p_email <> '' AND lower(email) = lower(p_email))
     );
  IF v_dup > 0 THEN RAISE EXCEPTION 'already_enrolled_in_category'; END IF;

  SELECT * INTO v_cat FROM public.categories
   WHERE id = p_category_id AND contest_id = v_contest_id;
  IF v_cat IS NULL THEN RAISE EXCEPTION 'category_not_found'; END IF;

  v_age := date_part('year', age(COALESCE(v_reg_starts, now()), p_birthdate::timestamptz))::int;
  IF v_cat.min_age IS NOT NULL AND v_age < v_cat.min_age THEN RAISE EXCEPTION 'age_below_min'; END IF;
  IF v_cat.max_age IS NOT NULL AND v_age > v_cat.max_age THEN RAISE EXCEPTION 'age_above_max'; END IF;

  IF v_cat.max_participants IS NOT NULL THEN
    SELECT COUNT(*)::bigint INTO v_count FROM public.participants
     WHERE category_id = p_category_id AND status <> 'eliminated';
    IF v_count >= v_cat.max_participants THEN RAISE EXCEPTION 'category_full'; END IF;
  END IF;

  INSERT INTO public.participants(
    contest_id, category_id, user_id, name,
    first_name, last_name, birthdate, dni, country, email, phone, status,
    payment_status, stripe_checkout_session_id, stripe_payment_intent_id, amount_paid_cents
  ) VALUES (
    v_contest_id, p_category_id, p_user_id,
    TRIM(COALESCE(p_first_name,'') || ' ' || COALESCE(p_last_name,'')),
    p_first_name, p_last_name, p_birthdate, p_dni, p_country,
    p_email, p_phone, 'active',
    'paid', p_session_id, p_payment_intent, p_amount_cents
  ) RETURNING id INTO v_participant_id;

  RETURN v_participant_id;
END; $$;


ALTER FUNCTION "public"."enroll_participant_paid"("p_user_id" "uuid", "p_token" "text", "p_category_id" "uuid", "p_first_name" "text", "p_last_name" "text", "p_birthdate" "date", "p_dni" "text", "p_country" "text", "p_email" "text", "p_phone" "text", "p_session_id" "text", "p_payment_intent" "text", "p_amount_cents" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."form_schema_core_fields_ok"("p_schema_json" "jsonb") RETURNS boolean
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  SELECT
    CASE
      WHEN jsonb_typeof(p_schema_json) <> 'array' THEN true
      WHEN NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(p_schema_json) AS f
         WHERE f.value->>'id' LIKE 'core.%'
      ) THEN true
      ELSE NOT EXISTS (
        SELECT 1
          FROM unnest(ARRAY['core.first_name', 'core.last_name', 'core.birthdate']) AS required_id
         WHERE NOT EXISTS (
           SELECT 1
             FROM jsonb_array_elements(p_schema_json) AS f
            WHERE f.value->>'id' = required_id
              AND COALESCE((f.value->>'hidden')::boolean, false) = false
              AND COALESCE((f.value->>'required')::boolean, false) = true
         )
      )
    END;
$$;


ALTER FUNCTION "public"."form_schema_core_fields_ok"("p_schema_json" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."form_schema_core_fields_ok"("p_schema_json" "jsonb") IS 'True when a schema either declares no core field at all (pre-KAN-56 shape) or carries core.first_name, core.last_name and core.birthdate as visible and required. Backs the inscription_form_schemas CHECK constraint.';



CREATE OR REPLACE FUNCTION "public"."get_categories_for_token"("p_token" "text") RETURNS TABLE("id" "uuid", "name" "text", "description" "text", "status" "text", "min_age" integer, "max_age" integer, "max_participants" integer, "current_count" bigint)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  SELECT cat.id, cat.name, cat.description, cat.status::text,
         cat.min_age, cat.max_age, cat.max_participants,
         (SELECT COUNT(*) FROM public.participants p
           WHERE p.category_id = cat.id AND p.status <> 'eliminated')::bigint AS current_count
    FROM public.categories cat
    JOIN public.contests c ON c.id = cat.contest_id
   WHERE c.registration_token = p_token
   ORDER BY cat.name ASC;
$$;


ALTER FUNCTION "public"."get_categories_for_token"("p_token" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_contest_by_token"("p_token" "text") RETURNS TABLE("id" "uuid", "slug" "text", "name" "text", "description" "text", "cover_image_url" "text", "type" "text", "status" "text", "starts_at" timestamp with time zone, "ends_at" timestamp with time zone, "registration_open" boolean, "entry_fee_cents" integer, "org_charges_enabled" boolean, "rules" "text", "settings" "jsonb")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  SELECT c.id, c.slug, c.name, c.description, c.cover_image_url,
         c.type::text, c.status::text,
         c.starts_at, c.ends_at, c.registration_open,
         COALESCE(c.entry_fee_cents, 0),
         COALESCE(o.stripe_charges_enabled, false),
         c.rules,
         c.settings
    FROM public.contests c
    JOIN public.organizations o ON o.id = c.organization_id
   WHERE c.registration_token = p_token
   LIMIT 1;
$$;


ALTER FUNCTION "public"."get_contest_by_token"("p_token" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_contest_members_with_avatar"("p_contest_id" "uuid") RETURNS TABLE("id" "uuid", "contest_id" "uuid", "user_id" "uuid", "full_name" "text", "email" "text", "role" "text", "created_at" timestamp with time zone, "updated_at" timestamp with time zone, "avatar_url" "text", "invitation_status" "text", "invitation_token" "text", "invited_at" timestamp with time zone, "responded_at" timestamp with time zone)
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  SELECT
    cm.id,
    cm.contest_id,
    cm.user_id,
    cm.full_name,
    cm.email,
    cm.role::text,
    cm.created_at,
    cm.updated_at,
    p.avatar_url,
    cm.invitation_status::text,
    cm.invitation_token,
    cm.invited_at,
    cm.responded_at
  FROM contest_members cm
  LEFT JOIN auth.users u ON lower(u.email) = lower(cm.email)
  LEFT JOIN profiles p ON p.id = u.id
  WHERE cm.contest_id = p_contest_id
  ORDER BY cm.role, cm.created_at;
$$;


ALTER FUNCTION "public"."get_contest_members_with_avatar"("p_contest_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_inscription_form_schema"("p_contest_id" "uuid") RETURNS TABLE("id" "uuid", "version" integer, "published_at" timestamp with time zone, "schema_json" "jsonb")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  SELECT s.id, s.version, s.published_at, s.schema_json
    FROM public.inscription_form_schemas s
   WHERE s.contest_id = p_contest_id
     AND s.is_published = true
   ORDER BY s.version DESC
   LIMIT 1;
$$;


ALTER FUNCTION "public"."get_inscription_form_schema"("p_contest_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_judge_pool"("p_org_id" "uuid") RETURNS TABLE("id" "uuid", "organization_id" "uuid", "created_at" timestamp with time zone, "judge_id" "uuid", "full_name" "text", "email" "text", "specialty" "text", "avatar_url" "text")
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  SELECT
    jpm.id, jpm.organization_id, jpm.created_at, jpm.judge_id,
    j.full_name, j.email, j.specialty,
    p.avatar_url
  FROM judge_pool_members jpm
  LEFT JOIN judges j ON j.id = jpm.judge_id
  LEFT JOIN auth.users u ON lower(u.email) = lower(j.email)
  LEFT JOIN profiles p ON p.id = u.id
  WHERE jpm.organization_id = p_org_id
  ORDER BY jpm.created_at DESC;
$$;


ALTER FUNCTION "public"."get_judge_pool"("p_org_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_plan_bundles"() RETURNS TABLE("plan" "text", "tickets" integer, "activations" integer, "price_cents" integer)
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  SELECT 'starter'::TEXT,     50,    1,   9000
  UNION ALL SELECT 'pro',        200,   3,  28000
  UNION ALL SELECT 'enterprise', 1000, 10, 105000;
$$;


ALTER FUNCTION "public"."get_plan_bundles"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_public_categories_by_slug"("p_slug" "text") RETURNS TABLE("id" "uuid", "name" "text", "description" "text", "status" "text", "min_age" integer, "max_age" integer, "max_participants" integer, "current_count" bigint)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  SELECT cat.id, cat.name, cat.description, cat.status::text,
         cat.min_age, cat.max_age, cat.max_participants,
         (SELECT COUNT(*) FROM public.participants p
           WHERE p.category_id = cat.id AND p.status <> 'eliminated')::bigint
    FROM public.categories cat
    JOIN public.contests c ON c.id = cat.contest_id
   WHERE c.slug = p_slug
     AND c.status IN ('active','finished')
   ORDER BY cat.name ASC;
$$;


ALTER FUNCTION "public"."get_public_categories_by_slug"("p_slug" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_public_contest_by_slug"("p_slug" "text") RETURNS TABLE("id" "uuid", "slug" "text", "name" "text", "description" "text", "cover_image_url" "text", "type" "text", "status" "text", "starts_at" timestamp with time zone, "ends_at" timestamp with time zone, "registration_open" boolean, "registration_token" "text", "entry_fee_cents" integer, "org_name" "text", "org_slug" "text", "org_charges_enabled" boolean, "rules" "text", "settings" "jsonb")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  SELECT c.id, c.slug, c.name, c.description, c.cover_image_url,
         c.type::text, c.status::text,
         c.starts_at, c.ends_at, c.registration_open, c.registration_token,
         COALESCE(c.entry_fee_cents, 0),
         o.name, o.slug,
         COALESCE(o.stripe_charges_enabled, false),
         c.rules,
         c.settings
    FROM public.contests c
    JOIN public.organizations o ON o.id = c.organization_id
   WHERE c.slug = p_slug
     AND c.status IN ('active','finished')
   LIMIT 1;
$$;


ALTER FUNCTION "public"."get_public_contest_by_slug"("p_slug" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."grant_signup_bonus"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  UPDATE public.organizations SET activation_balance = activation_balance + 1 WHERE id = NEW.id;
  INSERT INTO public.billing_transactions
    (organization_id, entity, delta, reason, balance_after)
  VALUES (NEW.id, 'activation', 1, 'signup_bonus',
          (SELECT activation_balance FROM public.organizations WHERE id = NEW.id));
  RETURN NEW;
END; $$;


ALTER FUNCTION "public"."grant_signup_bonus"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  INSERT INTO public.profiles (id)
  VALUES (NEW.id)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."handle_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."handle_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."invitation_default_expiry"() RETURNS timestamp with time zone
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO 'public', 'pg_temp'
    AS $$ SELECT now() + INTERVAL '14 days' $$;


ALTER FUNCTION "public"."invitation_default_expiry"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."invitation_default_expiry"() IS 'Default validity window for an invitation token (KAN-40). Change here and every issuing path follows, including the trigger and the resend endpoints.';



CREATE OR REPLACE FUNCTION "public"."invoke_inscription_upload_purge"() RETURNS bigint
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_base_url   TEXT;
  v_secret     TEXT;
  v_request_id BIGINT;
BEGIN
  DELETE FROM public.maintenance_runs
   WHERE ran_at < now() - interval '90 days';

  SELECT decrypted_secret INTO v_base_url
    FROM vault.decrypted_secrets WHERE name = 'maintenance_base_url';
  SELECT decrypted_secret INTO v_secret
    FROM vault.decrypted_secrets WHERE name = 'maintenance_secret';

  IF coalesce(v_base_url, '') = '' OR coalesce(v_secret, '') = '' THEN
    INSERT INTO public.maintenance_runs (job, error)
    VALUES ('purge-inscription-uploads', 'vault_secrets_missing');
    RETURN NULL;
  END IF;

  SELECT net.http_post(
    url                  := rtrim(v_base_url, '/') || '/api/maintenance/purge-inscription-uploads',
    body                 := '{}'::jsonb,
    headers              := jsonb_build_object(
                              'Content-Type', 'application/json',
                              'x-maintenance-secret', v_secret
                            ),
    timeout_milliseconds := 30000
  ) INTO v_request_id;

  RETURN v_request_id;
END;
$$;


ALTER FUNCTION "public"."invoke_inscription_upload_purge"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."invoke_inscription_upload_purge"() IS 'POSTs to /api/maintenance/purge-inscription-uploads with the Vault secret. Run by pg_cron every 15 minutes (KAN-69). Records vault_secrets_missing instead of calling when either Vault secret is absent.';



CREATE OR REPLACE FUNCTION "public"."is_contest_member"("c_id" "uuid") RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM contest_members
    WHERE contest_id = c_id
      AND user_id    = auth.uid()
      AND (role <> 'judge' OR invitation_status = 'accepted')
  ) THEN RETURN TRUE; END IF;

  IF EXISTS (
    SELECT 1
      FROM contests c
      JOIN organizations o ON o.id = c.organization_id
     WHERE c.id = c_id AND o.owner_id = auth.uid()
  ) THEN RETURN TRUE; END IF;

  RETURN FALSE;
END
$$;


ALTER FUNCTION "public"."is_contest_member"("c_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_contest_organizer"("c_id" "uuid") RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  -- Direct membership (organizer role)
  IF EXISTS (
    SELECT 1 FROM contest_members
    WHERE contest_id = c_id
      AND user_id = auth.uid()
      AND role = 'organizer'
  ) THEN
    RETURN TRUE;
  END IF;
  -- Org owner of the parent organization counts as organizer
  IF EXISTS (
    SELECT 1
      FROM contests c
      JOIN organizations o ON o.id = c.organization_id
     WHERE c.id = c_id
       AND o.owner_id = auth.uid()
  ) THEN
    RETURN TRUE;
  END IF;
  RETURN FALSE;
END;
$$;


ALTER FUNCTION "public"."is_contest_organizer"("c_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."link_contest_member_user_id"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'auth', 'pg_temp'
    AS $$
BEGIN
  IF NEW.user_id IS NULL AND NEW.email IS NOT NULL THEN
    SELECT u.id INTO NEW.user_id
      FROM auth.users u
     WHERE lower(u.email) = lower(NEW.email)
     LIMIT 1;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."link_contest_member_user_id"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."mark_inscription_uploads_for_purge"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  UPDATE public.inscription_uploads
     SET purge_after = now()
   WHERE participant_id = OLD.id;
  RETURN OLD;
END;
$$;


ALTER FUNCTION "public"."mark_inscription_uploads_for_purge"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."mark_inscription_uploads_for_purge"() IS 'Stamps a deleted participant''s uploads for purge. The FK is ON DELETE SET NULL so the ledger row survives the delete and the sweep can still find the object.';



CREATE OR REPLACE FUNCTION "public"."notify_contest_started"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  IF NEW.status = 'active' AND OLD.status <> 'active' THEN
    INSERT INTO public.notifications (user_id, type, title, body, payload)
    SELECT DISTINCT p.user_id,
           'contest_started',
           '¡El concurso ha comenzado!',
           'El concurso "' || NEW.name || '" ya está activo. ¡Mucha suerte!',
           jsonb_build_object(
             'contest_id',   NEW.id,
             'contest_name', NEW.name,
             'contest_slug', NEW.slug
           )
      FROM participants p
     WHERE p.contest_id = NEW.id
       AND p.user_id IS NOT NULL
       AND p.status = 'active';
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."notify_contest_started"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."notify_judge_assigned"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_contest_name  TEXT;
  v_contest_slug  TEXT;
  v_judge_user_id UUID;
BEGIN
  IF NEW.role <> 'judge' THEN RETURN NEW; END IF;

  IF NEW.user_id IS NOT NULL THEN
    v_judge_user_id := NEW.user_id;
  ELSIF NEW.email IS NOT NULL THEN
    SELECT id INTO v_judge_user_id FROM auth.users WHERE email = NEW.email LIMIT 1;
  END IF;

  IF v_judge_user_id IS NULL THEN RETURN NEW; END IF;

  SELECT name, slug INTO v_contest_name, v_contest_slug FROM contests WHERE id = NEW.contest_id;

  INSERT INTO public.notifications (user_id, type, title, body, payload)
  VALUES (
    v_judge_user_id,
    'judge_invitation',
    'Invitación como jurado',
    'Has sido invitado como jurado en "' || COALESCE(v_contest_name, '') || '". Acepta o rechaza la invitación.',
    jsonb_build_object(
      'contest_id',       NEW.contest_id,
      'contest_name',     v_contest_name,
      'contest_slug',     v_contest_slug,
      'invitation_token', NEW.invitation_token,
      'member_id',        NEW.id
    )
  );
  RETURN NEW;
END
$$;


ALTER FUNCTION "public"."notify_judge_assigned"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."notify_judge_pool_invited"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  target_user_id UUID;
BEGIN
  -- Try to resolve user by email
  SELECT id INTO target_user_id
  FROM auth.users
  WHERE email = NEW.email
  LIMIT 1;

  IF target_user_id IS NOT NULL THEN
    INSERT INTO notifications (user_id, type, title, body, payload)
    VALUES (
      target_user_id,
      'judge_pool_invitation',
      'Invitación al pool de jurados',
      format('Has sido invitado al pool de jurados de una organización. Revisa tu correo para aceptar o rechazar.'),
      jsonb_build_object(
        'organization_id', NEW.organization_id,
        'invitation_token', NEW.invitation_token,
        'email', NEW.email
      )
    );
  END IF;

  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."notify_judge_pool_invited"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."notify_org_participant_added"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_owner_id      UUID;
  v_contest_name  TEXT;
  v_contest_slug  TEXT;
  v_category_name TEXT;
  v_participant   TEXT;
BEGIN
  SELECT o.owner_id, c.name, c.slug, cat.name
    INTO v_owner_id, v_contest_name, v_contest_slug, v_category_name
    FROM categories cat
    JOIN contests c       ON c.id = cat.contest_id
    JOIN organizations o  ON o.id = c.organization_id
   WHERE cat.id = NEW.category_id;
  IF v_owner_id IS NULL THEN RETURN NEW; END IF;
  v_participant := TRIM(COALESCE(NEW.first_name, '') || ' ' || COALESCE(NEW.last_name, ''));
  IF v_participant = '' THEN v_participant := COALESCE(NEW.name, 'Participante'); END IF;
  INSERT INTO public.notifications (user_id, type, title, body, payload) VALUES (
    v_owner_id, 'org_participant_enrolled', 'Nueva inscripción',
    v_participant || ' se ha inscrito en "' || COALESCE(v_category_name, '') || '" (' || COALESCE(v_contest_name, '') || ').',
    jsonb_build_object('participant_id', NEW.id, 'participant_name', v_participant,
      'contest_id', NEW.contest_id, 'contest_name', v_contest_name, 'contest_slug', v_contest_slug,
      'category_id', NEW.category_id, 'category_name', v_category_name));
  RETURN NEW;
END; $$;


ALTER FUNCTION "public"."notify_org_participant_added"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."notify_org_participant_removed"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_owner_id      UUID;
  v_contest_name  TEXT;
  v_contest_slug  TEXT;
  v_category_name TEXT;
  v_participant   TEXT;
BEGIN
  SELECT o.owner_id, c.name, c.slug, cat.name
    INTO v_owner_id, v_contest_name, v_contest_slug, v_category_name
    FROM categories cat
    JOIN contests c       ON c.id = cat.contest_id
    JOIN organizations o  ON o.id = c.organization_id
   WHERE cat.id = OLD.category_id;
  IF v_owner_id IS NULL THEN RETURN OLD; END IF;
  v_participant := TRIM(COALESCE(OLD.first_name, '') || ' ' || COALESCE(OLD.last_name, ''));
  IF v_participant = '' THEN v_participant := COALESCE(OLD.name, 'Participante'); END IF;
  INSERT INTO public.notifications (user_id, type, title, body, payload) VALUES (
    v_owner_id, 'org_participant_unenrolled', 'Baja de inscripción',
    v_participant || ' ya no está inscrito en "' || COALESCE(v_category_name, '') || '" (' || COALESCE(v_contest_name, '') || ').',
    jsonb_build_object('participant_id', OLD.id, 'participant_name', v_participant,
      'contest_id', OLD.contest_id, 'contest_name', v_contest_name, 'contest_slug', v_contest_slug,
      'category_id', OLD.category_id, 'category_name', v_category_name));
  RETURN OLD;
END; $$;


ALTER FUNCTION "public"."notify_org_participant_removed"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."notify_participant_added"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_contest_name  TEXT;
  v_contest_slug  TEXT;
  v_category_name TEXT;
BEGIN
  IF NEW.user_id IS NULL THEN RETURN NEW; END IF;

  SELECT c.name, c.slug, cat.name
    INTO v_contest_name, v_contest_slug, v_category_name
    FROM categories cat
    JOIN contests c ON c.id = cat.contest_id
   WHERE cat.id = NEW.category_id;

  INSERT INTO public.notifications (user_id, type, title, body, payload)
  VALUES (
    NEW.user_id, 'contest_joined', 'Has sido inscrito en un concurso',
    'Te han inscrito en la categoría "' || COALESCE(v_category_name, '') || '" del concurso "' || COALESCE(v_contest_name, '') || '".',
    jsonb_build_object('category_id', NEW.category_id, 'contest_name', v_contest_name, 'contest_slug', v_contest_slug, 'category_name', v_category_name)
  );
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."notify_participant_added"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."notify_qualified"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_user_id      UUID;
  v_round_name   TEXT;
  v_contest_name TEXT;
  v_contest_slug TEXT;
  v_is_final     BOOLEAN;
BEGIN
  IF NEW.is_qualified IS NOT DISTINCT FROM OLD.is_qualified THEN RETURN NEW; END IF;
  IF NEW.is_qualified IS NULL THEN RETURN NEW; END IF;

  SELECT p.user_id INTO v_user_id
    FROM participants p WHERE p.id = NEW.participant_id;
  IF v_user_id IS NULL THEN RETURN NEW; END IF;

  SELECT r.name, r.is_final, c.name, c.slug
    INTO v_round_name, v_is_final, v_contest_name, v_contest_slug
    FROM rounds r
    JOIN categories cat ON cat.id = r.category_id
    JOIN contests c     ON c.id   = cat.contest_id
   WHERE r.id = NEW.round_id;

  IF NEW.is_qualified THEN
    INSERT INTO public.notifications (user_id, type, title, body, payload)
    VALUES (
      v_user_id, 'promoted',
      '¡Has pasado a la siguiente ronda!',
      'Has sido clasificado en "' || COALESCE(v_round_name,'') || '" del concurso "'
        || COALESCE(v_contest_name,'') || '".',
      jsonb_build_object(
        'round_id',    NEW.round_id,
        'round_name',  v_round_name,
        'contest_name',v_contest_name,
        'contest_slug',v_contest_slug,
        'is_final',    v_is_final
      )
    );
  ELSE
    INSERT INTO public.notifications (user_id, type, title, body, payload)
    VALUES (
      v_user_id, 'not_promoted',
      'No has pasado a la siguiente ronda',
      'No has sido clasificado en "' || COALESCE(v_round_name,'') || '" del concurso "'
        || COALESCE(v_contest_name,'') || '".',
      jsonb_build_object(
        'round_id',    NEW.round_id,
        'round_name',  v_round_name,
        'contest_name',v_contest_name,
        'contest_slug',v_contest_slug
      )
    );
  END IF;

  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."notify_qualified"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."notify_ranking_published"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_contest_name  TEXT;
  v_contest_slug  TEXT;
  v_category_name TEXT;
BEGIN
  IF NEW.is_published AND NOT OLD.is_published AND NEW.is_ranking THEN
    SELECT c.name, c.slug, cat.name
      INTO v_contest_name, v_contest_slug, v_category_name
      FROM categories cat
      JOIN contests c ON c.id = cat.contest_id
     WHERE cat.id = NEW.category_id;

    INSERT INTO public.notifications (user_id, type, title, body, payload)
    SELECT DISTINCT p.user_id,
           'ranking_published',
           'Clasificación publicada',
           'La clasificación de "' || COALESCE(v_category_name,'') || '" en "'
             || COALESCE(v_contest_name,'') || '" ya está disponible.',
           jsonb_build_object(
             'round_id',     NEW.id,
             'contest_name', v_contest_name,
             'contest_slug', v_contest_slug,
             'category_name',v_category_name
           )
      FROM participants p
     WHERE p.category_id = NEW.category_id
       AND p.user_id IS NOT NULL
       AND p.status = 'active';
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."notify_ranking_published"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."notify_schedule_assigned"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_user_id      UUID;
  v_round_name   TEXT;
  v_contest_name TEXT;
  v_contest_slug TEXT;
  v_type         TEXT;
  v_title        TEXT;
  v_body         TEXT;
  v_time_val     TEXT;
BEGIN
  IF NEW.performance_time IS NOT NULL AND OLD.performance_time IS NULL THEN
    v_type     := 'performance_assigned';
    v_time_val := NEW.performance_time;
    v_title    := 'Actuación programada';
  ELSIF NEW.rehearsal_time IS NOT NULL AND OLD.rehearsal_time IS NULL THEN
    v_type     := 'rehearsal_assigned';
    v_time_val := NEW.rehearsal_time;
    v_title    := 'Ensayo programado';
  ELSE
    RETURN NEW;
  END IF;

  SELECT p.user_id INTO v_user_id
    FROM participants p WHERE p.id = NEW.participant_id;
  IF v_user_id IS NULL THEN RETURN NEW; END IF;

  SELECT r.name, c.name, c.slug
    INTO v_round_name, v_contest_name, v_contest_slug
    FROM rounds r
    JOIN categories cat ON cat.id = r.category_id
    JOIN contests c     ON c.id   = cat.contest_id
   WHERE r.id = NEW.round_id;

  IF v_type = 'performance_assigned' THEN
    v_body := 'Tu actuación en "' || COALESCE(v_round_name,'') || '" ('
           || COALESCE(v_contest_name,'') || ') ha sido programada para las '
           || v_time_val || '.';
  ELSE
    v_body := 'Tu ensayo en "' || COALESCE(v_round_name,'') || '" ('
           || COALESCE(v_contest_name,'') || ') ha sido programado para las '
           || v_time_val || '.';
  END IF;

  INSERT INTO public.notifications (user_id, type, title, body, payload)
  VALUES (
    v_user_id, v_type, v_title, v_body,
    jsonb_build_object(
      'round_id',              NEW.round_id,
      'round_name',            v_round_name,
      'contest_name',          v_contest_name,
      'contest_slug',          v_contest_slug,
      'performance_time',      NEW.performance_time,
      'rehearsal_time',        NEW.rehearsal_time,
      'rehearsal_room',        NEW.rehearsal_room,
      'rehearsal_accompanist', NEW.rehearsal_accompanist
    )
  );
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."notify_schedule_assigned"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."rate_limit_hit"("p_key" "text", "p_window_ms" integer) RETURNS TABLE("count" integer, "reset_at" timestamp with time zone)
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  INSERT INTO public.rate_limit_buckets AS b (key, count, reset_at)
  VALUES (p_key, 1, now() + make_interval(secs => p_window_ms / 1000.0))
  ON CONFLICT (key) DO UPDATE
     SET count    = CASE WHEN b.reset_at < now() THEN 1 ELSE b.count + 1 END,
         reset_at = CASE WHEN b.reset_at < now()
                         THEN now() + make_interval(secs => p_window_ms / 1000.0)
                         ELSE b.reset_at END
  RETURNING b.count, b.reset_at;
$$;


ALTER FUNCTION "public"."rate_limit_hit"("p_key" "text", "p_window_ms" integer) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."rate_limit_hit"("p_key" "text", "p_window_ms" integer) IS 'Atomically counts one request against a bucket and returns the running count and window end. Resets the row when its window has closed, so no separate expiry pass is needed on the request path.';



CREATE OR REPLACE FUNCTION "public"."refund_ticket"("p_org_id" "uuid", "p_participant_id" "uuid", "p_contest_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_consumed   INT;
  v_already    INT;
  v_new_balance INT;
BEGIN
  -- Was a ticket consumed for this participant?
  SELECT COUNT(*) INTO v_consumed FROM public.billing_transactions
   WHERE participant_id = p_participant_id
     AND entity = 'ticket' AND delta = -1
     AND reason IN ('enrollment','csv_import','manual_add');
  IF v_consumed = 0 THEN RETURN NULL; END IF;

  -- Already refunded?
  SELECT COUNT(*) INTO v_already FROM public.billing_transactions
   WHERE participant_id = p_participant_id
     AND entity = 'ticket' AND delta = 1 AND reason = 'refund_ticket';
  IF v_already > 0 THEN RETURN NULL; END IF;

  UPDATE public.organizations
     SET ticket_balance = ticket_balance + 1
   WHERE id = p_org_id
   RETURNING ticket_balance INTO v_new_balance;
  IF NOT FOUND THEN RAISE EXCEPTION 'org_not_found'; END IF;

  INSERT INTO public.billing_transactions
    (organization_id, entity, delta, reason, participant_id, contest_id, balance_after)
  VALUES (p_org_id, 'ticket', 1, 'refund_ticket', p_participant_id, p_contest_id, v_new_balance);

  RETURN v_new_balance;
END;
$$;


ALTER FUNCTION "public"."refund_ticket"("p_org_id" "uuid", "p_participant_id" "uuid", "p_contest_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."rotate_contest_member_invitation"("p_member_id" "uuid") RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_token TEXT;
BEGIN
  UPDATE public.contest_members
     SET invitation_token      = encode(extensions.gen_random_bytes(16), 'hex'),
         invitation_expires_at = public.invitation_default_expiry(),
         invited_at            = now()
   WHERE id = p_member_id
     AND invitation_status = 'pending'
   RETURNING invitation_token INTO v_token;

  RETURN v_token;
END;
$$;


ALTER FUNCTION "public"."rotate_contest_member_invitation"("p_member_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."rotate_contest_member_invitation"("p_member_id" "uuid") IS 'Issues a fresh token and window for a pending invitation, invalidating the previous link (KAN-40). Returns NULL when the row is not pending.';



CREATE OR REPLACE FUNCTION "public"."rotate_judge_pool_invitation"("p_invitation_id" "uuid") RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_token TEXT;
BEGIN
  UPDATE public.judge_pool_invitations
     SET invitation_token      = encode(extensions.gen_random_bytes(16), 'hex'),
         invitation_expires_at = public.invitation_default_expiry(),
         invited_at            = now()
   WHERE id = p_invitation_id
     AND invitation_status = 'pending'
   RETURNING invitation_token INTO v_token;

  RETURN v_token;
END;
$$;


ALTER FUNCTION "public"."rotate_judge_pool_invitation"("p_invitation_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_judge_invitation_token"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  IF NEW.role = 'judge' AND NEW.invitation_token IS NULL THEN
    NEW.invitation_token  := encode(extensions.gen_random_bytes(16), 'hex');
    NEW.invitation_status := 'pending';
    NEW.invited_at        := COALESCE(NEW.invited_at, now());
    NEW.invitation_expires_at := COALESCE(NEW.invitation_expires_at, public.invitation_default_expiry());
  END IF;
  RETURN NEW;
END
$$;


ALTER FUNCTION "public"."set_judge_invitation_token"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_judge_pool_invitation_expiry"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  IF NEW.invitation_expires_at IS NULL THEN
    NEW.invitation_expires_at := public.invitation_default_expiry();
  END IF;
  RETURN NEW;
END
$$;


ALTER FUNCTION "public"."set_judge_pool_invitation_expiry"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_round_draw"("p_round_id" "uuid", "p_rows" "jsonb") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_status  public.round_status;
  v_foreign INTEGER;
  v_updated INTEGER;
BEGIN
  SELECT status INTO v_status FROM public.rounds WHERE id = p_round_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'round_not_found';
  END IF;
  IF v_status = 'closed' THEN
    RAISE EXCEPTION 'round_closed';
  END IF;

  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'invalid_rows';
  END IF;

  SELECT count(*) INTO v_foreign
    FROM jsonb_to_recordset(p_rows) AS r(id UUID)
    LEFT JOIN public.round_participants rp
           ON rp.id = r.id AND rp.round_id = p_round_id
   WHERE rp.id IS NULL;
  IF v_foreign > 0 THEN
    RAISE EXCEPTION 'foreign_round_participant';
  END IF;

  BEGIN
    UPDATE public.round_participants rp
       SET draw_number         = r.draw_number,
           performance_minutes = r.performance_minutes
      FROM jsonb_to_recordset(p_rows)
           AS r(id UUID, draw_number INTEGER, performance_minutes INTEGER)
     WHERE rp.id = r.id
       AND rp.round_id = p_round_id;
    GET DIAGNOSTICS v_updated = ROW_COUNT;
  EXCEPTION
    WHEN unique_violation THEN
      RAISE EXCEPTION 'duplicate_draw_number';
    WHEN check_violation THEN
      RAISE EXCEPTION 'invalid_draw_values';
  END;

  RETURN v_updated;
END;
$$;


ALTER FUNCTION "public"."set_round_draw"("p_round_id" "uuid", "p_rows" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."set_round_draw"("p_round_id" "uuid", "p_rows" "jsonb") IS 'Sets draw_number and performance_minutes for rows of one round in a single statement, so numbers can be swapped (KAN-11). Rejects closed rounds and ids from other rounds. Admin client only, behind requireOrgOwnerOrMember.';



CREATE OR REPLACE FUNCTION "public"."set_round_repertoire"("p_rp_id" "uuid", "p_items" "jsonb") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_status   public.round_status;
  v_org_id   UUID;
  v_count    INTEGER;
BEGIN
  SELECT r.status, c.organization_id
    INTO v_status, v_org_id
    FROM public.round_participants rp
    JOIN public.rounds r       ON r.id = rp.round_id
    JOIN public.categories cat ON cat.id = r.category_id
    JOIN public.contests c     ON c.id = cat.contest_id
   WHERE rp.id = p_rp_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'round_participant_not_found';
  END IF;
  IF v_status <> 'pending' THEN
    RAISE EXCEPTION 'round_locked';
  END IF;

  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'invalid_items';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM jsonb_to_recordset(p_items) AS i(work_id UUID)
      LEFT JOIN public.works w ON w.id = i.work_id AND w.organization_id = v_org_id
     WHERE w.id IS NULL
  ) THEN
    RAISE EXCEPTION 'work_other_organization';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM jsonb_to_recordset(p_items) AS i(work_id UUID)
      JOIN public.works w ON w.id = i.work_id
     WHERE w.archived_at IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM public.round_participant_works x
          WHERE x.round_participant_id = p_rp_id AND x.work_id = i.work_id
       )
  ) THEN
    RAISE EXCEPTION 'work_archived';
  END IF;

  DELETE FROM public.round_participant_works WHERE round_participant_id = p_rp_id;

  BEGIN
    INSERT INTO public.round_participant_works (round_participant_id, work_id, position, duration_seconds)
    SELECT p_rp_id, i.work_id, i.ord::INTEGER, i.duration_seconds
      FROM jsonb_to_recordset(p_items) WITH ORDINALITY AS i(work_id UUID, duration_seconds INTEGER, ord BIGINT);
    GET DIAGNOSTICS v_count = ROW_COUNT;
  EXCEPTION
    WHEN unique_violation THEN
      RAISE EXCEPTION 'duplicate_work';
    WHEN check_violation THEN
      RAISE EXCEPTION 'invalid_duration';
  END;

  RETURN v_count;
END;
$$;


ALTER FUNCTION "public"."set_round_repertoire"("p_rp_id" "uuid", "p_items" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."set_round_repertoire"("p_rp_id" "uuid", "p_items" "jsonb") IS 'Replaces a participant''s repertoire for a round (KAN-17). Pending rounds only; works from the contest''s organisation only; archived works cannot be newly added. Admin client only, behind requireContestOrganizer.';



CREATE OR REPLACE FUNCTION "public"."set_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sweep_orphan_inscription_uploads"("p_ttl_hours" integer DEFAULT 24) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_marked INTEGER;
BEGIN
  UPDATE public.inscription_uploads
     SET purge_after = now()
   WHERE confirmed_at IS NULL
     AND purge_after IS NULL
     AND created_at < now() - make_interval(hours => p_ttl_hours);
  GET DIAGNOSTICS v_marked = ROW_COUNT;
  RETURN v_marked;
END;
$$;


ALTER FUNCTION "public"."sweep_orphan_inscription_uploads"("p_ttl_hours" integer) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."sweep_orphan_inscription_uploads"("p_ttl_hours" integer) IS 'Marks uploads never attached to a participant (abandoned checkout) as purgeable after p_ttl_hours. Call from the scheduled purge endpoint, not from a request.';



CREATE OR REPLACE FUNCTION "public"."sweep_rate_limit_buckets"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_deleted INTEGER;
BEGIN
  DELETE FROM public.rate_limit_buckets WHERE reset_at < now();
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;


ALTER FUNCTION "public"."sweep_rate_limit_buckets"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_inscription_form_schema_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_inscription_form_schema_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_judge_pool_invitation_responded_at"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  IF NEW.invitation_status <> OLD.invitation_status AND NEW.invitation_status IN ('accepted', 'rejected') THEN
    NEW.responded_at := now();
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_judge_pool_invitation_responded_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."validate_form_response"("p_schema_json" "jsonb", "p_responses_json" "jsonb") RETURNS TABLE("field_id" "text", "is_valid" boolean, "error_message" "text")
    LANGUAGE "plpgsql" IMMUTABLE
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  field_record RECORD;
  response_value JSONB;
  field_type TEXT;
  is_required BOOLEAN;
  min_length INTEGER;
  max_length INTEGER;
  min_value NUMERIC;
  max_value NUMERIC;
  options JSONB;
  validation JSONB;
BEGIN
  FOR field_record IN SELECT * FROM jsonb_array_elements(p_schema_json) AS f
  LOOP
    field_id := field_record.value->>'id';
    field_type := field_record.value->>'type';
    is_required := COALESCE((field_record.value->>'required')::boolean, false);
    validation := COALESCE(field_record.value->'validation', '{}'::jsonb);
    min_length := (validation->>'minLength')::integer;
    max_length := (validation->>'maxLength')::integer;
    min_value := (validation->>'minValue')::numeric;
    max_value := (validation->>'maxValue')::numeric;
    options := field_record.value->'options';

    response_value := p_responses_json->field_id;

    IF is_required AND (response_value IS NULL OR response_value = '""' OR response_value = '[]') THEN
      is_valid := false;
      error_message := 'Campo requerido';
      RETURN NEXT;
      CONTINUE;
    END IF;

    IF response_value IS NULL OR response_value = '""' THEN
      is_valid := true;
      error_message := NULL;
      RETURN NEXT;
      CONTINUE;
    END IF;

    IF field_type = 'text' OR field_type = 'textarea' OR field_type = 'email' THEN
      IF min_length IS NOT NULL AND length(response_value#>>'{}') < min_length THEN
        is_valid := false;
        error_message := format('Mínimo %s caracteres', min_length);
        RETURN NEXT;
        CONTINUE;
      END IF;
      IF max_length IS NOT NULL AND length(response_value#>>'{}') > max_length THEN
        is_valid := false;
        error_message := format('Máximo %s caracteres', max_length);
        RETURN NEXT;
        CONTINUE;
      END IF;
    END IF;

    IF field_type = 'number' THEN
      IF min_value IS NOT NULL AND (response_value#>>'{}')::numeric < min_value THEN
        is_valid := false;
        error_message := format('Valor mínimo: %s', min_value);
        RETURN NEXT;
        CONTINUE;
      END IF;
      IF max_value IS NOT NULL AND (response_value#>>'{}')::numeric > max_value THEN
        is_valid := false;
        error_message := format('Valor máximo: %s', max_value);
        RETURN NEXT;
        CONTINUE;
      END IF;
    END IF;

    IF field_type = 'select' OR field_type = 'radio' THEN
      IF options IS NOT NULL
         AND jsonb_typeof(options) = 'array'
         AND NOT EXISTS (
           SELECT 1
             FROM jsonb_array_elements(options) AS opt
            WHERE COALESCE(opt.value->>'value', opt.value#>>'{}') = response_value#>>'{}'
         ) THEN
        is_valid := false;
        error_message := 'Opción no válida';
        RETURN NEXT;
        CONTINUE;
      END IF;
    END IF;

    is_valid := true;
    error_message := NULL;
    RETURN NEXT;
  END LOOP;
END;
$$;


ALTER FUNCTION "public"."validate_form_response"("p_schema_json" "jsonb", "p_responses_json" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."works_same_org_as_composer"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.composers c
     WHERE c.id = NEW.composer_id AND c.organization_id = NEW.organization_id
  ) THEN
    RAISE EXCEPTION 'composer_other_organization';
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."works_same_org_as_composer"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."billing_transactions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "entity" "text" NOT NULL,
    "delta" integer NOT NULL,
    "reason" "text" NOT NULL,
    "plan" "text",
    "amount_cents" integer,
    "stripe_session_id" "text",
    "stripe_event_id" "text",
    "participant_id" "uuid",
    "contest_id" "uuid",
    "balance_after" integer NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "billing_transactions_entity_check" CHECK (("entity" = ANY (ARRAY['ticket'::"text", 'activation'::"text"]))),
    CONSTRAINT "billing_transactions_plan_check" CHECK (("plan" = ANY (ARRAY['starter'::"text", 'pro'::"text", 'enterprise'::"text"]))),
    CONSTRAINT "billing_transactions_reason_check" CHECK (("reason" = ANY (ARRAY['purchase_bundle'::"text", 'purchase_tickets'::"text", 'signup_bonus'::"text", 'enrollment'::"text", 'csv_import'::"text", 'manual_add'::"text", 'contest_activation'::"text", 'admin_adjust'::"text", 'refund_ticket'::"text", 'purchase_activations'::"text"])))
);


ALTER TABLE "public"."billing_transactions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."categories" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "contest_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "order" integer DEFAULT 0 NOT NULL,
    "status" "public"."category_status" DEFAULT 'pending'::"public"."category_status" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "min_age" integer,
    "max_age" integer,
    "artistic_type" "text",
    "speciality" "text",
    "max_participants" integer
);


ALTER TABLE "public"."categories" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."composers" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "name_key" "text" GENERATED ALWAYS AS ("public"."catalog_key"("name")) STORED,
    "archived_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "composers_name_check" CHECK ((("length"("btrim"("name")) >= 1) AND ("length"("btrim"("name")) <= 200)))
);


ALTER TABLE "public"."composers" OWNER TO "postgres";


COMMENT ON TABLE "public"."composers" IS 'Composers of an organisation''s catalogue (KAN-16), each spelt once. name_key makes spellings that differ only in accents or case collide.';



CREATE TABLE IF NOT EXISTS "public"."contest_members" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "contest_id" "uuid" NOT NULL,
    "user_id" "uuid",
    "role" "public"."contest_role" DEFAULT 'viewer'::"public"."contest_role" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "email" "text",
    "full_name" "text",
    "invitation_status" "public"."contest_member_invitation_status" DEFAULT 'pending'::"public"."contest_member_invitation_status" NOT NULL,
    "invitation_token" "text",
    "invited_at" timestamp with time zone DEFAULT "now"(),
    "responded_at" timestamp with time zone,
    "invitation_expires_at" timestamp with time zone
);


ALTER TABLE "public"."contest_members" OWNER TO "postgres";


COMMENT ON COLUMN "public"."contest_members"."invitation_expires_at" IS 'When the invitation token stops being accepted (KAN-40). NULL means no expiry, which only pre-KAN-40 rows that were already answered carry.';



CREATE TABLE IF NOT EXISTS "public"."contests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "description" "text",
    "type" "public"."contest_type" DEFAULT 'music'::"public"."contest_type" NOT NULL,
    "status" "public"."contest_status" DEFAULT 'draft'::"public"."contest_status" NOT NULL,
    "is_rounds_dynamic" boolean DEFAULT false NOT NULL,
    "starts_at" timestamp with time zone,
    "ends_at" timestamp with time zone,
    "settings" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "cover_image_url" "text",
    "registration_token" "text" DEFAULT "encode"("extensions"."gen_random_bytes"(12), 'hex'::"text") NOT NULL,
    "registration_open" boolean DEFAULT true NOT NULL,
    "entry_fee_cents" integer DEFAULT 0 NOT NULL,
    "rehearsal_default_minutes" integer,
    "performance_default_minutes" integer,
    "rules" "text",
    "call_offset_minutes" integer,
    "voting_system" "text" DEFAULT 'numeric'::"text" NOT NULL,
    CONSTRAINT "contests_call_offset_minutes_range" CHECK ((("call_offset_minutes" IS NULL) OR (("call_offset_minutes" >= 0) AND ("call_offset_minutes" <= 720)))),
    CONSTRAINT "contests_voting_system_supported" CHECK (("voting_system" = ANY (ARRAY['numeric'::"text", 'binary'::"text"])))
);


ALTER TABLE "public"."contests" OWNER TO "postgres";


COMMENT ON COLUMN "public"."contests"."call_offset_minutes" IS 'Minutes before their performance that a participant is called (KAN-12). One value for the whole contest. NULL = the contest does not use call times.';



COMMENT ON COLUMN "public"."contests"."voting_system" IS 'How the jury scores this contest (KAN-23): ''numeric'' (a mark) or ''binary'' (pass / no pass). New rounds take their scoring_type from it. Locked once any score exists: changing it would reinterpret votes already cast.';



CREATE TABLE IF NOT EXISTS "public"."email_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "to_address" "text" NOT NULL,
    "template" "text" NOT NULL,
    "subject" "text" NOT NULL,
    "payload" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "provider_message_id" "text",
    "error" "text",
    "sent_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "dedupe_key" "text"
);


ALTER TABLE "public"."email_logs" OWNER TO "postgres";


COMMENT ON COLUMN "public"."email_logs"."status" IS 'pending | sent | failed | unknown. `unknown` is historical only: rows written before KAN-63 that claimed `sent` with no provider id, where delivery was never confirmed.';



COMMENT ON COLUMN "public"."email_logs"."dedupe_key" IS 'Identifies the event an e-mail belongs to (KAN-29), e.g. "enrollment_created:<participant id>". Unique where set: a retried webhook loses the insert and sends nothing.';



CREATE TABLE IF NOT EXISTS "public"."inscription_form_schemas" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "contest_id" "uuid" NOT NULL,
    "version" integer DEFAULT 1 NOT NULL,
    "is_published" boolean DEFAULT false NOT NULL,
    "schema_json" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "published_at" timestamp with time zone,
    CONSTRAINT "inscription_form_schemas_core_fields_ok" CHECK ("public"."form_schema_core_fields_ok"("schema_json"))
);


ALTER TABLE "public"."inscription_form_schemas" OWNER TO "postgres";


COMMENT ON TABLE "public"."inscription_form_schemas" IS 'Custom form schemas for contest inscriptions';



COMMENT ON COLUMN "public"."inscription_form_schemas"."schema_json" IS 'Ordered array of field definitions: [{id, type, label, required, order, hidden, validation, isCore?}]. Ids prefixed "core." are system fields (KAN-56) whose values land in participants columns, not in responses_json; core.first_name, core.last_name and core.birthdate can never be hidden, removed or made optional. The catalogue and the rules live in shared/inscription-form-core.ts.';



CREATE TABLE IF NOT EXISTS "public"."inscription_uploads" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "contest_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "participant_id" "uuid",
    "field_id" "text" NOT NULL,
    "path" "text" NOT NULL,
    "file_name" "text" NOT NULL,
    "size_bytes" bigint NOT NULL,
    "mime_type" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "confirmed_at" timestamp with time zone,
    "purge_after" timestamp with time zone,
    CONSTRAINT "inscription_uploads_size_bytes_check" CHECK (("size_bytes" > 0))
);


ALTER TABLE "public"."inscription_uploads" OWNER TO "postgres";


COMMENT ON TABLE "public"."inscription_uploads" IS 'Ledger of files uploaded for `file` form fields (KAN-59). Storage objects have no foreign keys, so this table is what lets an abandoned checkout be swept and a deleted participant''s objects be purged. responses_json holds only references.';



COMMENT ON COLUMN "public"."inscription_uploads"."purge_after" IS 'Non-NULL and in the past means the Storage object is due for deletion, by the purge endpoint. Set by the participant-delete trigger, by the orphan sweep, and for attachments discarded during confirmation. Retention after a contest ends is 365 days and is applied explicitly, never automatically.';



CREATE TABLE IF NOT EXISTS "public"."judge_pool" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "full_name" "text" NOT NULL,
    "email" "text" NOT NULL,
    "specialty" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."judge_pool" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."judge_pool_invitations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "email" "text" NOT NULL,
    "full_name" "text",
    "specialty" "text",
    "invitation_token" "text" DEFAULT "encode"("extensions"."gen_random_bytes"(16), 'hex'::"text") NOT NULL,
    "invitation_status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "invited_by" "uuid",
    "invited_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "responded_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "invitation_expires_at" timestamp with time zone,
    CONSTRAINT "judge_pool_invitations_invitation_status_check" CHECK (("invitation_status" = ANY (ARRAY['pending'::"text", 'accepted'::"text", 'rejected'::"text"])))
);


ALTER TABLE "public"."judge_pool_invitations" OWNER TO "postgres";


COMMENT ON COLUMN "public"."judge_pool_invitations"."invitation_expires_at" IS 'When the invitation token stops being accepted (KAN-40). NULL means no expiry.';



CREATE TABLE IF NOT EXISTS "public"."judge_pool_members" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "judge_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."judge_pool_members" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."judges" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "full_name" "text" NOT NULL,
    "email" "text" NOT NULL,
    "specialty" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."judges" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."maintenance_runs" (
    "id" bigint NOT NULL,
    "job" "text" NOT NULL,
    "swept" integer DEFAULT 0 NOT NULL,
    "deleted" integer DEFAULT 0 NOT NULL,
    "has_more" boolean DEFAULT false NOT NULL,
    "error" "text",
    "ran_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."maintenance_runs" OWNER TO "postgres";


COMMENT ON TABLE "public"."maintenance_runs" IS 'One row per scheduled maintenance run (KAN-69): what it swept and deleted, or why it did not run. Kept 90 days. Service role only.';



ALTER TABLE "public"."maintenance_runs" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."maintenance_runs_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."notifications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "type" "text" NOT NULL,
    "title" "text" NOT NULL,
    "body" "text" NOT NULL,
    "payload" "jsonb" DEFAULT '{}'::"jsonb",
    "read" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."notifications" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."organizations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "logo_url" "text",
    "settings" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "ticket_balance" integer DEFAULT 0 NOT NULL,
    "activation_balance" integer DEFAULT 0 NOT NULL,
    "stripe_account_id" "text",
    "stripe_onboarding_done" boolean DEFAULT false NOT NULL,
    "stripe_charges_enabled" boolean DEFAULT false NOT NULL,
    "stripe_payouts_enabled" boolean DEFAULT false NOT NULL,
    "contact_phone" "text",
    "contact_country" "text",
    "locale" "text" DEFAULT 'es'::"text" NOT NULL,
    "notification_email" "text",
    "notification_prefs" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    CONSTRAINT "organizations_locale_supported" CHECK (("locale" = ANY (ARRAY['es'::"text", 'ca'::"text"]))),
    CONSTRAINT "organizations_notification_email_format" CHECK ((("notification_email" IS NULL) OR (("length"("notification_email") <= 320) AND ("notification_email" ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'::"text"))))
);


ALTER TABLE "public"."organizations" OWNER TO "postgres";


COMMENT ON COLUMN "public"."organizations"."locale" IS 'Language of the organisation''s generated documents (KAN-19): ''es'' or ''ca''.';



COMMENT ON COLUMN "public"."organizations"."notification_email" IS 'Where the organisation''s alerts go (KAN-30). NULL = the owner''s address.';



COMMENT ON COLUMN "public"."organizations"."notification_prefs" IS 'Only the alerts that are switched OFF, as {"event": false} (KAN-30). An event missing from the map is active, so new event types need no backfill.';



CREATE TABLE IF NOT EXISTS "public"."participant_form_responses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "participant_id" "uuid" NOT NULL,
    "form_schema_id" "uuid" NOT NULL,
    "responses_json" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."participant_form_responses" OWNER TO "postgres";


COMMENT ON TABLE "public"."participant_form_responses" IS 'Participant responses to custom form fields';



COMMENT ON COLUMN "public"."participant_form_responses"."responses_json" IS 'Key-value pairs: {fieldId: value}';



CREATE TABLE IF NOT EXISTS "public"."participants" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "contest_id" "uuid" NOT NULL,
    "category_id" "uuid" NOT NULL,
    "user_id" "uuid",
    "name" "text" NOT NULL,
    "metadata" "jsonb",
    "status" "public"."participant_status" DEFAULT 'active'::"public"."participant_status" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "first_name" "text",
    "last_name" "text",
    "dni" "text",
    "birthdate" "date",
    "country" "text",
    "email" "text",
    "phone" "text",
    "payment_status" "text" DEFAULT 'free'::"text" NOT NULL,
    "stripe_payment_intent_id" "text",
    "stripe_checkout_session_id" "text",
    "amount_paid_cents" integer,
    "amount_refunded_cents" integer DEFAULT 0 NOT NULL,
    "refunded_at" timestamp with time zone,
    "stripe_refund_id" "text",
    CONSTRAINT "participants_payment_status_check" CHECK (("payment_status" = ANY (ARRAY['free'::"text", 'pending'::"text", 'paid'::"text", 'refunded'::"text", 'partial_refund'::"text"])))
);


ALTER TABLE "public"."participants" OWNER TO "postgres";


COMMENT ON COLUMN "public"."participants"."metadata" IS 'Free-form integration metadata. NOT a home for inscription form data (KAN-56): custom answers live in participant_form_responses.responses_json, versioned by form_schema_id; core values live in the typed participants columns that enroll_participant''s age and duplicate guards read. Unused as of 0053.';



CREATE TABLE IF NOT EXISTS "public"."pending_form_responses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "contest_id" "uuid" NOT NULL,
    "form_schema_id" "uuid" NOT NULL,
    "user_id" "uuid",
    "responses_json" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "consumed_at" timestamp with time zone
);


ALTER TABLE "public"."pending_form_responses" OWNER TO "postgres";


COMMENT ON TABLE "public"."pending_form_responses" IS 'Inscription form answers parked between checkout creation and the Stripe webhook (KAN-49). Referenced from Checkout Session metadata.form_draft_id.';



CREATE TABLE IF NOT EXISTS "public"."prizes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "category_id" "uuid" NOT NULL,
    "description" "text" NOT NULL,
    "winner_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."prizes" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."processed_stripe_events" (
    "stripe_event_id" "text" NOT NULL,
    "event_type" "text" NOT NULL,
    "processed_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."processed_stripe_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "full_name" "text",
    "avatar_url" "text",
    "account_type" "public"."account_type" DEFAULT 'user'::"public"."account_type" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "first_name" "text",
    "last_name" "text",
    "dni" "text",
    "country" "text",
    "phone" "text",
    "birthdate" "date"
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."rate_limit_buckets" (
    "key" "text" NOT NULL,
    "count" integer DEFAULT 0 NOT NULL,
    "reset_at" timestamp with time zone NOT NULL
);


ALTER TABLE "public"."rate_limit_buckets" OWNER TO "postgres";


COMMENT ON TABLE "public"."rate_limit_buckets" IS 'Shared rate-limit counters (KAN-37). Written only through rate_limit_hit() by the server. Rows are disposable: sweep_rate_limit_buckets() deletes closed windows and losing the table costs nothing but a reset.';



CREATE TABLE IF NOT EXISTS "public"."rehearsals" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "round_id" "uuid" NOT NULL,
    "participant_id" "uuid" NOT NULL,
    "accompanist_id" "uuid",
    "scheduled_at" timestamp with time zone NOT NULL,
    "location" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."rehearsals" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."round_participant_works" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "round_participant_id" "uuid" NOT NULL,
    "work_id" "uuid" NOT NULL,
    "position" integer NOT NULL,
    "duration_seconds" integer,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "round_participant_works_duration_seconds_check" CHECK ((("duration_seconds" IS NULL) OR (("duration_seconds" >= 1) AND ("duration_seconds" <= 7200)))),
    CONSTRAINT "round_participant_works_position_check" CHECK (("position" > 0))
);


ALTER TABLE "public"."round_participant_works" OWNER TO "postgres";


COMMENT ON TABLE "public"."round_participant_works" IS 'Repertoire of a participant in a round (KAN-17): catalogue works in playing order, with an optional length overriding the catalogue''s. Written only by set_round_repertoire(), and only while the round is pending.';



CREATE TABLE IF NOT EXISTS "public"."round_participants" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "round_id" "uuid" NOT NULL,
    "participant_id" "uuid" NOT NULL,
    "order" integer,
    "is_qualified" boolean,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "scheduled_at" timestamp with time zone,
    "location" "text",
    "rehearsal_room" "text",
    "rehearsal_pianist" "text",
    "performance_time" "text",
    "rehearsal_time" "text",
    "rehearsal_accompanist" "text",
    "final_score_override" numeric,
    "final_score_override_by" "uuid",
    "final_score_override_at" timestamp with time zone,
    "final_score_override_notes" "text",
    "rehearsal_end_time" "text",
    "performance_end_time" "text",
    "draw_number" integer,
    "performance_minutes" integer,
    "schedule_edited_at" timestamp with time zone,
    CONSTRAINT "round_participants_draw_number_positive" CHECK ((("draw_number" IS NULL) OR ("draw_number" > 0))),
    CONSTRAINT "round_participants_performance_minutes_range" CHECK ((("performance_minutes" IS NULL) OR (("performance_minutes" >= 1) AND ("performance_minutes" <= 240))))
);


ALTER TABLE "public"."round_participants" OWNER TO "postgres";


COMMENT ON COLUMN "public"."round_participants"."draw_number" IS 'Position drawn for this round (KAN-11). NULL = not drawn yet; the schedule generator refuses to run while any participant of the round lacks one. Unique per round. Distinct from "order", which is insertion order.';



COMMENT ON COLUMN "public"."round_participants"."performance_minutes" IS 'Length of this participant''s performance in this round, in minutes (KAN-11). NULL falls back to contests.performance_default_minutes.';



COMMENT ON COLUMN "public"."round_participants"."schedule_edited_at" IS 'When performance_time was last changed by hand (KAN-15). Cleared when the schedule generator rewrites the round. NULL = as generated or never scheduled.';



CREATE TABLE IF NOT EXISTS "public"."rounds" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "category_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "order" integer DEFAULT 0 NOT NULL,
    "status" "public"."round_status" DEFAULT 'pending'::"public"."round_status" NOT NULL,
    "scoring_type" "public"."scoring_type" DEFAULT 'numeric'::"public"."scoring_type" NOT NULL,
    "max_score" numeric,
    "started_at" timestamp with time zone,
    "closed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "next_round_id" "uuid",
    "is_final" boolean DEFAULT false NOT NULL,
    "is_ranking" boolean DEFAULT false NOT NULL,
    "is_published" boolean DEFAULT false NOT NULL,
    "session_date" "date",
    "session_start" time without time zone,
    "session_end" time without time zone,
    CONSTRAINT "rounds_session_window_order" CHECK ((("session_start" IS NULL) OR ("session_end" IS NULL) OR ("session_end" > "session_start")))
);


ALTER TABLE "public"."rounds" OWNER TO "postgres";


COMMENT ON COLUMN "public"."rounds"."session_date" IS 'Day the round is held (KAN-12). With session_start/session_end, the window the schedule generator fills. NULL = not using the generator.';



COMMENT ON COLUMN "public"."rounds"."session_start" IS 'Start of the round''s session window (KAN-12). Local time, no zone.';



COMMENT ON COLUMN "public"."rounds"."session_end" IS 'End of the round''s session window (KAN-12). Must be after session_start. Sessions past midnight are not supported.';



CREATE TABLE IF NOT EXISTS "public"."score_audit_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "round_id" "uuid" NOT NULL,
    "participant_id" "uuid" NOT NULL,
    "judge_id" "uuid",
    "changed_by" "uuid" NOT NULL,
    "changed_by_name" "text",
    "action" "text" NOT NULL,
    "old_value" numeric,
    "new_value" numeric,
    "notes" "text",
    "is_admin_action" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."score_audit_logs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."score_criteria" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "round_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "weight" numeric DEFAULT 1.0 NOT NULL,
    "max_value" numeric DEFAULT 10.0 NOT NULL,
    "order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."score_criteria" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."scores" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "round_id" "uuid" NOT NULL,
    "participant_id" "uuid" NOT NULL,
    "judge_id" "uuid" NOT NULL,
    "value" numeric NOT NULL,
    "criteria_scores" "jsonb",
    "notes" "text",
    "submitted_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "promote" boolean DEFAULT false NOT NULL,
    "set_by_admin" boolean DEFAULT false NOT NULL,
    "admin_user_id" "uuid"
);

ALTER TABLE ONLY "public"."scores" REPLICA IDENTITY FULL;


ALTER TABLE "public"."scores" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."waitlist" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "email" "text" NOT NULL,
    "organization" "text",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."waitlist" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."works" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "composer_id" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "title_key" "text" GENERATED ALWAYS AS ("public"."catalog_key"("title")) STORED,
    "catalog_ref" "text",
    "duration_seconds" integer,
    "archived_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "works_catalog_ref_check" CHECK ((("catalog_ref" IS NULL) OR ("length"("catalog_ref") <= 60))),
    CONSTRAINT "works_duration_seconds_check" CHECK ((("duration_seconds" IS NULL) OR (("duration_seconds" >= 1) AND ("duration_seconds" <= 7200)))),
    CONSTRAINT "works_title_check" CHECK ((("length"("btrim"("title")) >= 1) AND ("length"("btrim"("title")) <= 300)))
);


ALTER TABLE "public"."works" OWNER TO "postgres";


COMMENT ON TABLE "public"."works" IS 'Catalogue of works of an organisation (KAN-16), entered by the organisation. Archived instead of deleted once in use.';



ALTER TABLE ONLY "public"."billing_transactions"
    ADD CONSTRAINT "billing_transactions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."billing_transactions"
    ADD CONSTRAINT "billing_transactions_stripe_event_id_key" UNIQUE ("stripe_event_id");



ALTER TABLE ONLY "public"."categories"
    ADD CONSTRAINT "categories_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."composers"
    ADD CONSTRAINT "composers_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."contest_members"
    ADD CONSTRAINT "contest_members_contest_id_user_id_key" UNIQUE ("contest_id", "user_id");



ALTER TABLE ONLY "public"."contest_members"
    ADD CONSTRAINT "contest_members_invitation_token_key" UNIQUE ("invitation_token");



ALTER TABLE ONLY "public"."contest_members"
    ADD CONSTRAINT "contest_members_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."contests"
    ADD CONSTRAINT "contests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."contests"
    ADD CONSTRAINT "contests_slug_org_unique" UNIQUE ("slug", "organization_id");



ALTER TABLE ONLY "public"."email_logs"
    ADD CONSTRAINT "email_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."inscription_form_schemas"
    ADD CONSTRAINT "inscription_form_schemas_contest_id_version_key" UNIQUE ("contest_id", "version");



ALTER TABLE ONLY "public"."inscription_form_schemas"
    ADD CONSTRAINT "inscription_form_schemas_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."inscription_uploads"
    ADD CONSTRAINT "inscription_uploads_path_key" UNIQUE ("path");



ALTER TABLE ONLY "public"."inscription_uploads"
    ADD CONSTRAINT "inscription_uploads_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."judge_pool_invitations"
    ADD CONSTRAINT "judge_pool_invitations_invitation_token_key" UNIQUE ("invitation_token");



ALTER TABLE ONLY "public"."judge_pool_invitations"
    ADD CONSTRAINT "judge_pool_invitations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."judge_pool_members"
    ADD CONSTRAINT "judge_pool_members_organization_id_judge_id_key" UNIQUE ("organization_id", "judge_id");



ALTER TABLE ONLY "public"."judge_pool_members"
    ADD CONSTRAINT "judge_pool_members_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."judge_pool"
    ADD CONSTRAINT "judge_pool_organization_id_email_key" UNIQUE ("organization_id", "email");



ALTER TABLE ONLY "public"."judge_pool"
    ADD CONSTRAINT "judge_pool_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."judges"
    ADD CONSTRAINT "judges_email_key" UNIQUE ("email");



ALTER TABLE ONLY "public"."judges"
    ADD CONSTRAINT "judges_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."maintenance_runs"
    ADD CONSTRAINT "maintenance_runs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."organizations"
    ADD CONSTRAINT "organizations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."organizations"
    ADD CONSTRAINT "organizations_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."participant_form_responses"
    ADD CONSTRAINT "participant_form_responses_participant_id_form_schema_id_key" UNIQUE ("participant_id", "form_schema_id");



ALTER TABLE ONLY "public"."participant_form_responses"
    ADD CONSTRAINT "participant_form_responses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."participants"
    ADD CONSTRAINT "participants_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."pending_form_responses"
    ADD CONSTRAINT "pending_form_responses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."prizes"
    ADD CONSTRAINT "prizes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."processed_stripe_events"
    ADD CONSTRAINT "processed_stripe_events_pkey" PRIMARY KEY ("stripe_event_id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."rate_limit_buckets"
    ADD CONSTRAINT "rate_limit_buckets_pkey" PRIMARY KEY ("key");



ALTER TABLE ONLY "public"."rehearsals"
    ADD CONSTRAINT "rehearsals_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."round_participant_works"
    ADD CONSTRAINT "round_participant_works_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."round_participant_works"
    ADD CONSTRAINT "round_participant_works_round_participant_id_position_key" UNIQUE ("round_participant_id", "position");



ALTER TABLE ONLY "public"."round_participant_works"
    ADD CONSTRAINT "round_participant_works_round_participant_id_work_id_key" UNIQUE ("round_participant_id", "work_id");



ALTER TABLE ONLY "public"."round_participants"
    ADD CONSTRAINT "round_participants_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."round_participants"
    ADD CONSTRAINT "round_participants_round_draw_unique" UNIQUE ("round_id", "draw_number") DEFERRABLE;



ALTER TABLE ONLY "public"."round_participants"
    ADD CONSTRAINT "round_participants_round_id_participant_id_key" UNIQUE ("round_id", "participant_id");



ALTER TABLE ONLY "public"."rounds"
    ADD CONSTRAINT "rounds_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."score_audit_logs"
    ADD CONSTRAINT "score_audit_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."score_criteria"
    ADD CONSTRAINT "score_criteria_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."scores"
    ADD CONSTRAINT "scores_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."scores"
    ADD CONSTRAINT "scores_round_id_participant_id_judge_id_key" UNIQUE ("round_id", "participant_id", "judge_id");



ALTER TABLE ONLY "public"."waitlist"
    ADD CONSTRAINT "waitlist_email_key" UNIQUE ("email");



ALTER TABLE ONLY "public"."waitlist"
    ADD CONSTRAINT "waitlist_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."works"
    ADD CONSTRAINT "works_pkey" PRIMARY KEY ("id");



CREATE INDEX "billing_tx_contest_idx" ON "public"."billing_transactions" USING "btree" ("contest_id") WHERE ("contest_id" IS NOT NULL);



CREATE INDEX "billing_tx_org_idx" ON "public"."billing_transactions" USING "btree" ("organization_id", "created_at" DESC);



CREATE INDEX "categories_contest_id_idx" ON "public"."categories" USING "btree" ("contest_id");



CREATE UNIQUE INDEX "composers_org_name_key_unique" ON "public"."composers" USING "btree" ("organization_id", "name_key");



CREATE INDEX "contest_members_invitation_expires_idx" ON "public"."contest_members" USING "btree" ("invitation_expires_at") WHERE ("invitation_status" = 'pending'::"public"."contest_member_invitation_status");



CREATE INDEX "contest_members_invitation_token_idx" ON "public"."contest_members" USING "btree" ("invitation_token") WHERE ("invitation_token" IS NOT NULL);



CREATE UNIQUE INDEX "contests_registration_token_key" ON "public"."contests" USING "btree" ("registration_token");



CREATE INDEX "email_logs_created_at_idx" ON "public"."email_logs" USING "btree" ("created_at");



CREATE UNIQUE INDEX "email_logs_dedupe_key_unique" ON "public"."email_logs" USING "btree" ("dedupe_key") WHERE ("dedupe_key" IS NOT NULL);



CREATE INDEX "email_logs_status_idx" ON "public"."email_logs" USING "btree" ("status");



CREATE INDEX "email_logs_template_idx" ON "public"."email_logs" USING "btree" ("template");



CREATE INDEX "email_logs_to_address_idx" ON "public"."email_logs" USING "btree" ("to_address");



CREATE INDEX "idx_judge_pool_invitations_email" ON "public"."judge_pool_invitations" USING "btree" ("email");



CREATE INDEX "idx_judge_pool_invitations_org" ON "public"."judge_pool_invitations" USING "btree" ("organization_id");



CREATE INDEX "idx_judge_pool_invitations_token" ON "public"."judge_pool_invitations" USING "btree" ("invitation_token");



CREATE INDEX "idx_maintenance_runs_job_ran_at" ON "public"."maintenance_runs" USING "btree" ("job", "ran_at" DESC);



CREATE INDEX "inscription_form_schemas_contest_id_idx" ON "public"."inscription_form_schemas" USING "btree" ("contest_id");



CREATE INDEX "inscription_form_schemas_published_idx" ON "public"."inscription_form_schemas" USING "btree" ("contest_id", "is_published") WHERE ("is_published" = true);



CREATE INDEX "inscription_uploads_contest_idx" ON "public"."inscription_uploads" USING "btree" ("contest_id");



CREATE INDEX "inscription_uploads_owner_field_idx" ON "public"."inscription_uploads" USING "btree" ("contest_id", "user_id", "field_id");



CREATE INDEX "inscription_uploads_participant_idx" ON "public"."inscription_uploads" USING "btree" ("participant_id") WHERE ("participant_id" IS NOT NULL);



CREATE INDEX "inscription_uploads_pending_idx" ON "public"."inscription_uploads" USING "btree" ("created_at") WHERE (("confirmed_at" IS NULL) AND ("purge_after" IS NULL));



CREATE INDEX "inscription_uploads_purge_idx" ON "public"."inscription_uploads" USING "btree" ("purge_after") WHERE ("purge_after" IS NOT NULL);



CREATE INDEX "judge_pool_invitations_expires_idx" ON "public"."judge_pool_invitations" USING "btree" ("invitation_expires_at") WHERE ("invitation_status" = 'pending'::"text");



CREATE INDEX "notifications_read_idx" ON "public"."notifications" USING "btree" ("user_id", "read");



CREATE INDEX "notifications_user_id_idx" ON "public"."notifications" USING "btree" ("user_id");



CREATE INDEX "organizations_owner_id_idx" ON "public"."organizations" USING "btree" ("owner_id");



CREATE UNIQUE INDEX "organizations_stripe_account_uidx" ON "public"."organizations" USING "btree" ("stripe_account_id") WHERE ("stripe_account_id" IS NOT NULL);



CREATE INDEX "participant_form_responses_participant_id_idx" ON "public"."participant_form_responses" USING "btree" ("participant_id");



CREATE INDEX "participant_form_responses_schema_id_idx" ON "public"."participant_form_responses" USING "btree" ("form_schema_id");



CREATE INDEX "participants_category_status_idx" ON "public"."participants" USING "btree" ("category_id", "status") WHERE ("status" <> 'eliminated'::"public"."participant_status");



CREATE UNIQUE INDEX "participants_checkout_session_uidx" ON "public"."participants" USING "btree" ("stripe_checkout_session_id") WHERE ("stripe_checkout_session_id" IS NOT NULL);



CREATE INDEX "participants_contest_status_idx" ON "public"."participants" USING "btree" ("contest_id", "status") WHERE ("status" <> 'eliminated'::"public"."participant_status");



CREATE INDEX "participants_pi_idx" ON "public"."participants" USING "btree" ("stripe_payment_intent_id");



CREATE UNIQUE INDEX "participants_unique_category_dni" ON "public"."participants" USING "btree" ("category_id", "lower"("dni")) WHERE (("dni" IS NOT NULL) AND ("dni" <> ''::"text") AND ("status" <> 'eliminated'::"public"."participant_status"));



CREATE UNIQUE INDEX "participants_unique_category_email" ON "public"."participants" USING "btree" ("category_id", "lower"("email")) WHERE (("email" IS NOT NULL) AND ("email" <> ''::"text") AND ("status" <> 'eliminated'::"public"."participant_status"));



CREATE UNIQUE INDEX "participants_unique_category_user" ON "public"."participants" USING "btree" ("category_id", "user_id") WHERE (("user_id" IS NOT NULL) AND ("status" <> 'eliminated'::"public"."participant_status"));



CREATE UNIQUE INDEX "participants_unique_user_category" ON "public"."participants" USING "btree" ("category_id", "user_id") WHERE ("user_id" IS NOT NULL);



CREATE INDEX "pending_form_responses_created_at_idx" ON "public"."pending_form_responses" USING "btree" ("created_at") WHERE ("consumed_at" IS NULL);



CREATE INDEX "rate_limit_buckets_reset_at_idx" ON "public"."rate_limit_buckets" USING "btree" ("reset_at");



CREATE INDEX "round_participant_works_work_id_idx" ON "public"."round_participant_works" USING "btree" ("work_id");



CREATE INDEX "round_participants_participant_id_idx" ON "public"."round_participants" USING "btree" ("participant_id");



CREATE INDEX "round_participants_round_id_idx" ON "public"."round_participants" USING "btree" ("round_id");



CREATE INDEX "rounds_category_id_idx" ON "public"."rounds" USING "btree" ("category_id");



CREATE UNIQUE INDEX "rounds_one_final_per_category" ON "public"."rounds" USING "btree" ("category_id") WHERE ("is_final" = true);



CREATE UNIQUE INDEX "rounds_one_ranking_per_category" ON "public"."rounds" USING "btree" ("category_id") WHERE ("is_ranking" = true);



CREATE INDEX "score_audit_logs_participant_idx" ON "public"."score_audit_logs" USING "btree" ("participant_id", "round_id");



CREATE INDEX "score_audit_logs_round_idx" ON "public"."score_audit_logs" USING "btree" ("round_id");



CREATE INDEX "works_composer_id_idx" ON "public"."works" USING "btree" ("composer_id");



CREATE UNIQUE INDEX "works_composer_title_key_unique" ON "public"."works" USING "btree" ("composer_id", "title_key");



CREATE INDEX "works_organization_id_idx" ON "public"."works" USING "btree" ("organization_id");



CREATE OR REPLACE TRIGGER "_participants_backfill_name" BEFORE INSERT OR UPDATE ON "public"."participants" FOR EACH ROW EXECUTE FUNCTION "public"."_participants_backfill_name"();



CREATE OR REPLACE TRIGGER "handle_categories_updated_at" BEFORE UPDATE ON "public"."categories" FOR EACH ROW EXECUTE FUNCTION "public"."handle_updated_at"();



CREATE OR REPLACE TRIGGER "handle_composers_updated_at" BEFORE UPDATE ON "public"."composers" FOR EACH ROW EXECUTE FUNCTION "public"."handle_updated_at"();



CREATE OR REPLACE TRIGGER "handle_contest_members_updated_at" BEFORE UPDATE ON "public"."contest_members" FOR EACH ROW EXECUTE FUNCTION "public"."handle_updated_at"();



CREATE OR REPLACE TRIGGER "handle_contests_updated_at" BEFORE UPDATE ON "public"."contests" FOR EACH ROW EXECUTE FUNCTION "public"."handle_updated_at"();



CREATE OR REPLACE TRIGGER "handle_judge_pool_members_updated_at" BEFORE UPDATE ON "public"."judge_pool_members" FOR EACH ROW EXECUTE FUNCTION "public"."handle_updated_at"();



CREATE OR REPLACE TRIGGER "handle_judges_updated_at" BEFORE UPDATE ON "public"."judges" FOR EACH ROW EXECUTE FUNCTION "public"."handle_updated_at"();



CREATE OR REPLACE TRIGGER "handle_organizations_updated_at" BEFORE UPDATE ON "public"."organizations" FOR EACH ROW EXECUTE FUNCTION "public"."handle_updated_at"();



CREATE OR REPLACE TRIGGER "handle_participants_updated_at" BEFORE UPDATE ON "public"."participants" FOR EACH ROW EXECUTE FUNCTION "public"."handle_updated_at"();



CREATE OR REPLACE TRIGGER "handle_prizes_updated_at" BEFORE UPDATE ON "public"."prizes" FOR EACH ROW EXECUTE FUNCTION "public"."handle_updated_at"();



CREATE OR REPLACE TRIGGER "handle_profiles_updated_at" BEFORE UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "handle_rehearsals_updated_at" BEFORE UPDATE ON "public"."rehearsals" FOR EACH ROW EXECUTE FUNCTION "public"."handle_updated_at"();



CREATE OR REPLACE TRIGGER "handle_round_participants_updated_at" BEFORE UPDATE ON "public"."round_participants" FOR EACH ROW EXECUTE FUNCTION "public"."handle_updated_at"();



CREATE OR REPLACE TRIGGER "handle_rounds_updated_at" BEFORE UPDATE ON "public"."rounds" FOR EACH ROW EXECUTE FUNCTION "public"."handle_updated_at"();



CREATE OR REPLACE TRIGGER "handle_score_criteria_updated_at" BEFORE UPDATE ON "public"."score_criteria" FOR EACH ROW EXECUTE FUNCTION "public"."handle_updated_at"();



CREATE OR REPLACE TRIGGER "handle_scores_updated_at" BEFORE UPDATE ON "public"."scores" FOR EACH ROW EXECUTE FUNCTION "public"."handle_updated_at"();



CREATE OR REPLACE TRIGGER "handle_works_updated_at" BEFORE UPDATE ON "public"."works" FOR EACH ROW EXECUTE FUNCTION "public"."handle_updated_at"();



CREATE OR REPLACE TRIGGER "judge_pool_invitation_responded_at_trigger" BEFORE UPDATE ON "public"."judge_pool_invitations" FOR EACH ROW EXECUTE FUNCTION "public"."update_judge_pool_invitation_responded_at"();



CREATE OR REPLACE TRIGGER "link_member_user_id" BEFORE INSERT OR UPDATE OF "email", "user_id" ON "public"."contest_members" FOR EACH ROW EXECUTE FUNCTION "public"."link_contest_member_user_id"();



CREATE OR REPLACE TRIGGER "mark_inscription_uploads_for_purge_trigger" BEFORE DELETE ON "public"."participants" FOR EACH ROW EXECUTE FUNCTION "public"."mark_inscription_uploads_for_purge"();



CREATE OR REPLACE TRIGGER "notify_judge_pool_invited_trigger" AFTER INSERT ON "public"."judge_pool_invitations" FOR EACH ROW EXECUTE FUNCTION "public"."notify_judge_pool_invited"();



CREATE OR REPLACE TRIGGER "organizations_signup_bonus" AFTER INSERT ON "public"."organizations" FOR EACH ROW EXECUTE FUNCTION "public"."grant_signup_bonus"();



CREATE OR REPLACE TRIGGER "set_judge_pool_invitation_expiry_trigger" BEFORE INSERT ON "public"."judge_pool_invitations" FOR EACH ROW EXECUTE FUNCTION "public"."set_judge_pool_invitation_expiry"();



CREATE OR REPLACE TRIGGER "trg_block_round_start_if_contest_not_active" BEFORE INSERT OR UPDATE ON "public"."rounds" FOR EACH ROW EXECUTE FUNCTION "public"."block_round_start_if_contest_not_active"();



CREATE OR REPLACE TRIGGER "trg_notify_contest_started" AFTER UPDATE ON "public"."contests" FOR EACH ROW EXECUTE FUNCTION "public"."notify_contest_started"();



CREATE OR REPLACE TRIGGER "trg_notify_judge_assigned" AFTER INSERT ON "public"."contest_members" FOR EACH ROW EXECUTE FUNCTION "public"."notify_judge_assigned"();



CREATE OR REPLACE TRIGGER "trg_notify_org_participant_added" AFTER INSERT ON "public"."participants" FOR EACH ROW EXECUTE FUNCTION "public"."notify_org_participant_added"();



CREATE OR REPLACE TRIGGER "trg_notify_org_participant_removed" AFTER DELETE ON "public"."participants" FOR EACH ROW EXECUTE FUNCTION "public"."notify_org_participant_removed"();



CREATE OR REPLACE TRIGGER "trg_notify_participant_added" AFTER INSERT ON "public"."participants" FOR EACH ROW EXECUTE FUNCTION "public"."notify_participant_added"();



CREATE OR REPLACE TRIGGER "trg_notify_qualified" AFTER UPDATE ON "public"."round_participants" FOR EACH ROW EXECUTE FUNCTION "public"."notify_qualified"();



CREATE OR REPLACE TRIGGER "trg_notify_ranking_published" AFTER UPDATE ON "public"."rounds" FOR EACH ROW EXECUTE FUNCTION "public"."notify_ranking_published"();



CREATE OR REPLACE TRIGGER "trg_notify_schedule_assigned" AFTER UPDATE ON "public"."round_participants" FOR EACH ROW EXECUTE FUNCTION "public"."notify_schedule_assigned"();



CREATE OR REPLACE TRIGGER "trg_set_judge_invitation_token" BEFORE INSERT ON "public"."contest_members" FOR EACH ROW EXECUTE FUNCTION "public"."set_judge_invitation_token"();



CREATE OR REPLACE TRIGGER "update_inscription_form_schema_updated_at_trigger" BEFORE UPDATE ON "public"."inscription_form_schemas" FOR EACH ROW EXECUTE FUNCTION "public"."update_inscription_form_schema_updated_at"();



CREATE OR REPLACE TRIGGER "works_same_org_as_composer" BEFORE INSERT OR UPDATE OF "composer_id", "organization_id" ON "public"."works" FOR EACH ROW EXECUTE FUNCTION "public"."works_same_org_as_composer"();



ALTER TABLE ONLY "public"."billing_transactions"
    ADD CONSTRAINT "billing_transactions_contest_id_fkey" FOREIGN KEY ("contest_id") REFERENCES "public"."contests"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."billing_transactions"
    ADD CONSTRAINT "billing_transactions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."billing_transactions"
    ADD CONSTRAINT "billing_transactions_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."categories"
    ADD CONSTRAINT "categories_contest_id_fkey" FOREIGN KEY ("contest_id") REFERENCES "public"."contests"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."composers"
    ADD CONSTRAINT "composers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."contest_members"
    ADD CONSTRAINT "contest_members_contest_id_fkey" FOREIGN KEY ("contest_id") REFERENCES "public"."contests"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."contest_members"
    ADD CONSTRAINT "contest_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."contests"
    ADD CONSTRAINT "contests_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."inscription_form_schemas"
    ADD CONSTRAINT "inscription_form_schemas_contest_id_fkey" FOREIGN KEY ("contest_id") REFERENCES "public"."contests"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."inscription_uploads"
    ADD CONSTRAINT "inscription_uploads_contest_id_fkey" FOREIGN KEY ("contest_id") REFERENCES "public"."contests"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."inscription_uploads"
    ADD CONSTRAINT "inscription_uploads_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."inscription_uploads"
    ADD CONSTRAINT "inscription_uploads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."judge_pool_invitations"
    ADD CONSTRAINT "judge_pool_invitations_invited_by_fkey" FOREIGN KEY ("invited_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."judge_pool_invitations"
    ADD CONSTRAINT "judge_pool_invitations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."judge_pool_members"
    ADD CONSTRAINT "judge_pool_members_judge_id_fkey" FOREIGN KEY ("judge_id") REFERENCES "public"."judges"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."judge_pool_members"
    ADD CONSTRAINT "judge_pool_members_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."judge_pool"
    ADD CONSTRAINT "judge_pool_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."organizations"
    ADD CONSTRAINT "organizations_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."participant_form_responses"
    ADD CONSTRAINT "participant_form_responses_form_schema_id_fkey" FOREIGN KEY ("form_schema_id") REFERENCES "public"."inscription_form_schemas"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."participant_form_responses"
    ADD CONSTRAINT "participant_form_responses_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."participants"
    ADD CONSTRAINT "participants_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."participants"
    ADD CONSTRAINT "participants_contest_id_fkey" FOREIGN KEY ("contest_id") REFERENCES "public"."contests"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."participants"
    ADD CONSTRAINT "participants_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."pending_form_responses"
    ADD CONSTRAINT "pending_form_responses_contest_id_fkey" FOREIGN KEY ("contest_id") REFERENCES "public"."contests"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pending_form_responses"
    ADD CONSTRAINT "pending_form_responses_form_schema_id_fkey" FOREIGN KEY ("form_schema_id") REFERENCES "public"."inscription_form_schemas"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pending_form_responses"
    ADD CONSTRAINT "pending_form_responses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."prizes"
    ADD CONSTRAINT "prizes_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."prizes"
    ADD CONSTRAINT "prizes_winner_id_fkey" FOREIGN KEY ("winner_id") REFERENCES "public"."participants"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."rehearsals"
    ADD CONSTRAINT "rehearsals_accompanist_id_fkey" FOREIGN KEY ("accompanist_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."rehearsals"
    ADD CONSTRAINT "rehearsals_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."rehearsals"
    ADD CONSTRAINT "rehearsals_round_id_fkey" FOREIGN KEY ("round_id") REFERENCES "public"."rounds"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."round_participant_works"
    ADD CONSTRAINT "round_participant_works_round_participant_id_fkey" FOREIGN KEY ("round_participant_id") REFERENCES "public"."round_participants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."round_participant_works"
    ADD CONSTRAINT "round_participant_works_work_id_fkey" FOREIGN KEY ("work_id") REFERENCES "public"."works"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."round_participants"
    ADD CONSTRAINT "round_participants_final_score_override_by_fkey" FOREIGN KEY ("final_score_override_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."round_participants"
    ADD CONSTRAINT "round_participants_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."round_participants"
    ADD CONSTRAINT "round_participants_round_id_fkey" FOREIGN KEY ("round_id") REFERENCES "public"."rounds"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."rounds"
    ADD CONSTRAINT "rounds_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."rounds"
    ADD CONSTRAINT "rounds_next_round_id_fkey" FOREIGN KEY ("next_round_id") REFERENCES "public"."rounds"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."score_audit_logs"
    ADD CONSTRAINT "score_audit_logs_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."score_audit_logs"
    ADD CONSTRAINT "score_audit_logs_judge_id_fkey" FOREIGN KEY ("judge_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."score_audit_logs"
    ADD CONSTRAINT "score_audit_logs_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."score_audit_logs"
    ADD CONSTRAINT "score_audit_logs_round_id_fkey" FOREIGN KEY ("round_id") REFERENCES "public"."rounds"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."score_criteria"
    ADD CONSTRAINT "score_criteria_round_id_fkey" FOREIGN KEY ("round_id") REFERENCES "public"."rounds"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."scores"
    ADD CONSTRAINT "scores_admin_user_id_fkey" FOREIGN KEY ("admin_user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."scores"
    ADD CONSTRAINT "scores_judge_id_fkey" FOREIGN KEY ("judge_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."scores"
    ADD CONSTRAINT "scores_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."scores"
    ADD CONSTRAINT "scores_round_id_fkey" FOREIGN KEY ("round_id") REFERENCES "public"."rounds"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."works"
    ADD CONSTRAINT "works_composer_id_fkey" FOREIGN KEY ("composer_id") REFERENCES "public"."composers"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."works"
    ADD CONSTRAINT "works_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



CREATE POLICY "Allow delete for owners" ON "public"."judge_pool" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."organizations"
  WHERE (("organizations"."id" = "judge_pool"."organization_id") AND ("organizations"."owner_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Allow insert for owners" ON "public"."judge_pool" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."organizations"
  WHERE (("organizations"."id" = "judge_pool"."organization_id") AND ("organizations"."owner_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Allow select for owners and members" ON "public"."judge_pool" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."organizations"
  WHERE (("organizations"."id" = "judge_pool"."organization_id") AND ("organizations"."owner_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Allow update for owners" ON "public"."judge_pool" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."organizations"
  WHERE (("organizations"."id" = "judge_pool"."organization_id") AND ("organizations"."owner_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Anyone can read published form schemas" ON "public"."inscription_form_schemas" FOR SELECT USING (("is_published" = true));



CREATE POLICY "Audit logs viewable by organizer" ON "public"."score_audit_logs" FOR SELECT TO "authenticated" USING (("round_id" IN ( SELECT "r"."id"
   FROM ("public"."rounds" "r"
     JOIN "public"."categories" "c" ON (("c"."id" = "r"."category_id")))
  WHERE (EXISTS ( SELECT 1
           FROM "public"."contest_members" "cm"
          WHERE (("cm"."contest_id" = "c"."contest_id") AND ("cm"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("cm"."role" = 'organizer'::"public"."contest_role")))))));



CREATE POLICY "Categories editable by organizer" ON "public"."categories" TO "authenticated" USING ("public"."is_contest_organizer"("contest_id")) WITH CHECK ("public"."is_contest_organizer"("contest_id"));



CREATE POLICY "Categories viewable by members" ON "public"."categories" FOR SELECT TO "authenticated" USING ("public"."is_contest_member"("contest_id"));



CREATE POLICY "Contest members editable by organizer" ON "public"."contest_members" TO "authenticated" USING ("public"."is_contest_organizer"("contest_id")) WITH CHECK ("public"."is_contest_organizer"("contest_id"));



CREATE POLICY "Contest members viewable by members" ON "public"."contest_members" FOR SELECT TO "authenticated" USING ("public"."is_contest_member"("contest_id"));



CREATE POLICY "Contests are editable by organizer" ON "public"."contests" TO "authenticated" USING ("public"."is_contest_organizer"("id")) WITH CHECK ("public"."is_contest_organizer"("id"));



CREATE POLICY "Contests are viewable by members" ON "public"."contests" FOR SELECT TO "authenticated" USING ("public"."is_contest_member"("id"));



CREATE POLICY "Contests are viewable by public if not draft" ON "public"."contests" FOR SELECT USING (("status" <> 'draft'::"public"."contest_status"));



CREATE POLICY "Judge memberships are editable by organization owner" ON "public"."judge_pool_members" TO "authenticated" USING (("organization_id" IN ( SELECT "organizations"."id"
   FROM "public"."organizations"
  WHERE ("organizations"."owner_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Judge memberships viewable by owner and members" ON "public"."judge_pool_members" FOR SELECT TO "authenticated" USING ((("organization_id" IN ( SELECT "organizations"."id"
   FROM "public"."organizations"
  WHERE ("organizations"."owner_id" = ( SELECT "auth"."uid"() AS "uid")))) OR ("organization_id" IN ( SELECT "contests"."organization_id"
   FROM "public"."contests"
  WHERE "public"."is_contest_member"("contests"."id")))));



CREATE POLICY "Judges are editable by organization owner" ON "public"."judges" TO "authenticated" USING (("id" IN ( SELECT "jpm"."judge_id"
   FROM ("public"."judge_pool_members" "jpm"
     JOIN "public"."organizations" "o" ON (("o"."id" = "jpm"."organization_id")))
  WHERE ("o"."owner_id" = ( SELECT "auth"."uid"() AS "uid")))));



CREATE POLICY "Judges are viewable by organization members" ON "public"."judges" FOR SELECT TO "authenticated" USING (("id" IN ( SELECT "jpm"."judge_id"
   FROM ("public"."judge_pool_members" "jpm"
     JOIN "public"."organizations" "o" ON (("o"."id" = "jpm"."organization_id")))
  WHERE (("o"."owner_id" = ( SELECT "auth"."uid"() AS "uid")) OR (EXISTS ( SELECT 1
           FROM "public"."contests" "c"
          WHERE (("c"."organization_id" = "o"."id") AND "public"."is_contest_member"("c"."id"))))))));



CREATE POLICY "Organizations are editable by owner" ON "public"."organizations" TO "authenticated" USING (("owner_id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("owner_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Organizations are viewable by owner and contest members" ON "public"."organizations" FOR SELECT TO "authenticated" USING ((("owner_id" = ( SELECT "auth"."uid"() AS "uid")) OR ("id" IN ( SELECT "contests"."organization_id"
   FROM "public"."contests"
  WHERE "public"."is_contest_member"("contests"."id")))));



CREATE POLICY "Organizers can manage form schemas" ON "public"."inscription_form_schemas" USING ("public"."is_contest_organizer"("contest_id")) WITH CHECK ("public"."is_contest_organizer"("contest_id"));



CREATE POLICY "Organizers can read all form responses" ON "public"."participant_form_responses" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."participants" "p"
  WHERE (("p"."id" = "participant_form_responses"."participant_id") AND "public"."is_contest_member"("p"."contest_id")))));



CREATE POLICY "Participants editable by organizer" ON "public"."participants" TO "authenticated" USING ("public"."is_contest_organizer"("contest_id")) WITH CHECK ("public"."is_contest_organizer"("contest_id"));



CREATE POLICY "Participants viewable by members or themselves" ON "public"."participants" FOR SELECT TO "authenticated" USING (("public"."is_contest_member"("contest_id") OR ("user_id" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "Prizes are editable by organizer" ON "public"."prizes" TO "authenticated" USING (("category_id" IN ( SELECT "c"."id"
   FROM "public"."categories" "c"
  WHERE "public"."is_contest_organizer"("c"."contest_id")))) WITH CHECK (("category_id" IN ( SELECT "c"."id"
   FROM "public"."categories" "c"
  WHERE "public"."is_contest_organizer"("c"."contest_id"))));



CREATE POLICY "Prizes are viewable by contest members" ON "public"."prizes" FOR SELECT TO "authenticated" USING (("category_id" IN ( SELECT "c"."id"
   FROM "public"."categories" "c"
  WHERE "public"."is_contest_member"("c"."contest_id"))));



CREATE POLICY "Rehearsals are editable by organizer" ON "public"."rehearsals" TO "authenticated" USING (("round_id" IN ( SELECT "r"."id"
   FROM ("public"."rounds" "r"
     JOIN "public"."categories" "c" ON (("c"."id" = "r"."category_id")))
  WHERE "public"."is_contest_organizer"("c"."contest_id")))) WITH CHECK (("round_id" IN ( SELECT "r"."id"
   FROM ("public"."rounds" "r"
     JOIN "public"."categories" "c" ON (("c"."id" = "r"."category_id")))
  WHERE "public"."is_contest_organizer"("c"."contest_id"))));



CREATE POLICY "Rehearsals are viewable by contest members" ON "public"."rehearsals" FOR SELECT TO "authenticated" USING (("round_id" IN ( SELECT "r"."id"
   FROM ("public"."rounds" "r"
     JOIN "public"."categories" "c" ON (("c"."id" = "r"."category_id")))
  WHERE "public"."is_contest_member"("c"."contest_id"))));



CREATE POLICY "Round Participants editable by organizer" ON "public"."round_participants" TO "authenticated" USING (("id" IN ( SELECT "rp"."id"
   FROM (("public"."round_participants" "rp"
     JOIN "public"."rounds" "r" ON (("r"."id" = "rp"."round_id")))
     JOIN "public"."categories" "c" ON (("c"."id" = "r"."category_id")))
  WHERE "public"."is_contest_organizer"("c"."contest_id")))) WITH CHECK (("id" IN ( SELECT "rp"."id"
   FROM (("public"."round_participants" "rp"
     JOIN "public"."rounds" "r" ON (("r"."id" = "rp"."round_id")))
     JOIN "public"."categories" "c" ON (("c"."id" = "r"."category_id")))
  WHERE "public"."is_contest_organizer"("c"."contest_id"))));



CREATE POLICY "Round Participants viewable by members" ON "public"."round_participants" FOR SELECT TO "authenticated" USING (("id" IN ( SELECT "rp"."id"
   FROM (("public"."round_participants" "rp"
     JOIN "public"."rounds" "r" ON (("r"."id" = "rp"."round_id")))
     JOIN "public"."categories" "c" ON (("c"."id" = "r"."category_id")))
  WHERE "public"."is_contest_member"("c"."contest_id"))));



CREATE POLICY "Rounds editable by organizer" ON "public"."rounds" USING ((EXISTS ( SELECT 1
   FROM "public"."categories" "c"
  WHERE (("c"."id" = "rounds"."category_id") AND "public"."is_contest_organizer"("c"."contest_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."categories" "c"
  WHERE (("c"."id" = "rounds"."category_id") AND "public"."is_contest_organizer"("c"."contest_id")))));



CREATE POLICY "Rounds viewable by members" ON "public"."rounds" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."categories" "c"
  WHERE (("c"."id" = "rounds"."category_id") AND "public"."is_contest_member"("c"."contest_id")))));



CREATE POLICY "Score Criteria editable by organizer" ON "public"."score_criteria" TO "authenticated" USING (("id" IN ( SELECT "sc"."id"
   FROM (("public"."score_criteria" "sc"
     JOIN "public"."rounds" "r" ON (("r"."id" = "sc"."round_id")))
     JOIN "public"."categories" "c" ON (("c"."id" = "r"."category_id")))
  WHERE "public"."is_contest_organizer"("c"."contest_id")))) WITH CHECK (("id" IN ( SELECT "sc"."id"
   FROM (("public"."score_criteria" "sc"
     JOIN "public"."rounds" "r" ON (("r"."id" = "sc"."round_id")))
     JOIN "public"."categories" "c" ON (("c"."id" = "r"."category_id")))
  WHERE "public"."is_contest_organizer"("c"."contest_id"))));



CREATE POLICY "Score Criteria viewable by members" ON "public"."score_criteria" FOR SELECT TO "authenticated" USING (("id" IN ( SELECT "sc"."id"
   FROM (("public"."score_criteria" "sc"
     JOIN "public"."rounds" "r" ON (("r"."id" = "sc"."round_id")))
     JOIN "public"."categories" "c" ON (("c"."id" = "r"."category_id")))
  WHERE "public"."is_contest_member"("c"."contest_id"))));



CREATE POLICY "Scores deletable by judge" ON "public"."scores" FOR DELETE TO "authenticated" USING (("judge_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Scores insertable by judge" ON "public"."scores" FOR INSERT TO "authenticated" WITH CHECK (("judge_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Scores updatable by judge" ON "public"."scores" FOR UPDATE TO "authenticated" USING (("judge_id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("judge_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Scores viewable by judge or organizer" ON "public"."scores" FOR SELECT USING ((("judge_id" = ( SELECT "auth"."uid"() AS "uid")) OR (EXISTS ( SELECT 1
   FROM ("public"."rounds" "r"
     JOIN "public"."categories" "c" ON (("c"."id" = "r"."category_id")))
  WHERE (("r"."id" = "scores"."round_id") AND "public"."is_contest_organizer"("c"."contest_id"))))));



CREATE POLICY "Service role can insert notifications" ON "public"."notifications" FOR INSERT TO "service_role" WITH CHECK (true);



CREATE POLICY "Service role can manage email_logs" ON "public"."email_logs" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role can manage pending_form_responses" ON "public"."pending_form_responses" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role can manage processed_stripe_events" ON "public"."processed_stripe_events" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Users can read own form responses" ON "public"."participant_form_responses" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."participants" "p"
  WHERE (("p"."id" = "participant_form_responses"."participant_id") AND ("p"."user_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Users can update own notifications" ON "public"."notifications" FOR UPDATE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id")) WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can view own notifications" ON "public"."notifications" FOR SELECT TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



ALTER TABLE "public"."billing_transactions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."categories" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."composers" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "composers_organizer_read" ON "public"."composers" FOR SELECT TO "authenticated" USING (("organization_id" IN ( SELECT "c"."organization_id"
   FROM ("public"."contests" "c"
     JOIN "public"."contest_members" "m" ON (("m"."contest_id" = "c"."id")))
  WHERE (("m"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("m"."role" = 'organizer'::"public"."contest_role") AND ("m"."invitation_status" = 'accepted'::"public"."contest_member_invitation_status")))));



CREATE POLICY "composers_owner_all" ON "public"."composers" TO "authenticated" USING (("organization_id" IN ( SELECT "o"."id"
   FROM "public"."organizations" "o"
  WHERE ("o"."owner_id" = ( SELECT "auth"."uid"() AS "uid"))))) WITH CHECK (("organization_id" IN ( SELECT "o"."id"
   FROM "public"."organizations" "o"
  WHERE ("o"."owner_id" = ( SELECT "auth"."uid"() AS "uid")))));



ALTER TABLE "public"."contest_members" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."contests" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."email_logs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."inscription_form_schemas" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."inscription_uploads" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "inscription_uploads: organizers read all" ON "public"."inscription_uploads" FOR SELECT TO "authenticated" USING ("public"."is_contest_member"("contest_id"));



CREATE POLICY "inscription_uploads: owner reads own" ON "public"."inscription_uploads" FOR SELECT TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."judge_pool" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."judge_pool_invitations" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "judge_pool_invitations_select_own" ON "public"."judge_pool_invitations" FOR SELECT TO "authenticated" USING (("organization_id" IN ( SELECT "organizations"."id"
   FROM "public"."organizations"
  WHERE ("organizations"."owner_id" = ( SELECT "auth"."uid"() AS "uid")))));



ALTER TABLE "public"."judge_pool_members" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."judges" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."maintenance_runs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."notifications" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "org_owner_read_ledger" ON "public"."billing_transactions" FOR SELECT USING (("organization_id" IN ( SELECT "organizations"."id"
   FROM "public"."organizations"
  WHERE ("organizations"."owner_id" = ( SELECT "auth"."uid"() AS "uid")))));



ALTER TABLE "public"."organizations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."participant_form_responses" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."participants" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."pending_form_responses" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."prizes" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."processed_stripe_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "profiles: insert own" ON "public"."profiles" FOR INSERT WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "id"));



CREATE POLICY "profiles: select own" ON "public"."profiles" FOR SELECT USING ((( SELECT "auth"."uid"() AS "uid") = "id"));



CREATE POLICY "profiles: update own" ON "public"."profiles" FOR UPDATE USING ((( SELECT "auth"."uid"() AS "uid") = "id"));



ALTER TABLE "public"."rate_limit_buckets" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."rehearsals" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."round_participant_works" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "round_participant_works_read" ON "public"."round_participant_works" FOR SELECT TO "authenticated" USING (("round_participant_id" IN ( SELECT "rp"."id"
   FROM ((("public"."round_participants" "rp"
     JOIN "public"."rounds" "r" ON (("r"."id" = "rp"."round_id")))
     JOIN "public"."categories" "cat" ON (("cat"."id" = "r"."category_id")))
     JOIN "public"."contests" "c" ON (("c"."id" = "cat"."contest_id")))
  WHERE (("c"."organization_id" IN ( SELECT "o"."id"
           FROM "public"."organizations" "o"
          WHERE ("o"."owner_id" = ( SELECT "auth"."uid"() AS "uid")))) OR ("c"."id" IN ( SELECT "m"."contest_id"
           FROM "public"."contest_members" "m"
          WHERE (("m"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("m"."invitation_status" = 'accepted'::"public"."contest_member_invitation_status"))))))));



ALTER TABLE "public"."round_participants" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."rounds" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."score_audit_logs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."score_criteria" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."scores" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."waitlist" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."works" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "works_organizer_read" ON "public"."works" FOR SELECT TO "authenticated" USING (("organization_id" IN ( SELECT "c"."organization_id"
   FROM ("public"."contests" "c"
     JOIN "public"."contest_members" "m" ON (("m"."contest_id" = "c"."id")))
  WHERE (("m"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("m"."role" = 'organizer'::"public"."contest_role") AND ("m"."invitation_status" = 'accepted'::"public"."contest_member_invitation_status")))));



CREATE POLICY "works_owner_all" ON "public"."works" TO "authenticated" USING (("organization_id" IN ( SELECT "o"."id"
   FROM "public"."organizations" "o"
  WHERE ("o"."owner_id" = ( SELECT "auth"."uid"() AS "uid"))))) WITH CHECK (("organization_id" IN ( SELECT "o"."id"
   FROM "public"."organizations" "o"
  WHERE ("o"."owner_id" = ( SELECT "auth"."uid"() AS "uid")))));



GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



GRANT ALL ON FUNCTION "public"."_participants_backfill_name"() TO "anon";
GRANT ALL ON FUNCTION "public"."_participants_backfill_name"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."_participants_backfill_name"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."apply_round_schedule"("p_round_id" "uuid", "p_rows" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."apply_round_schedule"("p_round_id" "uuid", "p_rows" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."backfill_contest_members_for_new_user"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."backfill_contest_members_for_new_user"() TO "service_role";



GRANT ALL ON FUNCTION "public"."block_round_start_if_contest_not_active"() TO "anon";
GRANT ALL ON FUNCTION "public"."block_round_start_if_contest_not_active"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."block_round_start_if_contest_not_active"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."bulk_enroll_csv"("p_contest_id" "uuid", "p_rows" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."bulk_enroll_csv"("p_contest_id" "uuid", "p_rows" "jsonb") TO "service_role";
GRANT ALL ON FUNCTION "public"."bulk_enroll_csv"("p_contest_id" "uuid", "p_rows" "jsonb") TO "authenticated";



GRANT ALL ON FUNCTION "public"."catalog_key"("p_value" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."catalog_key"("p_value" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."catalog_key"("p_value" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."confirm_inscription_uploads"("p_contest_id" "uuid", "p_user_id" "uuid", "p_participant_id" "uuid", "p_paths" "text"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."confirm_inscription_uploads"("p_contest_id" "uuid", "p_user_id" "uuid", "p_participant_id" "uuid", "p_paths" "text"[]) TO "service_role";



REVOKE ALL ON FUNCTION "public"."consume_activation"("p_org_id" "uuid", "p_contest_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."consume_activation"("p_org_id" "uuid", "p_contest_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."consume_ticket"("p_org_id" "uuid", "p_participant_id" "uuid", "p_contest_id" "uuid", "p_reason" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."consume_ticket"("p_org_id" "uuid", "p_participant_id" "uuid", "p_contest_id" "uuid", "p_reason" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."credit_activations"("p_org_id" "uuid", "p_quantity" integer, "p_price_cents" integer, "p_stripe_session_id" "text", "p_stripe_event_id" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."credit_activations"("p_org_id" "uuid", "p_quantity" integer, "p_price_cents" integer, "p_stripe_session_id" "text", "p_stripe_event_id" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."credit_bundle"("p_org_id" "uuid", "p_plan" "text", "p_stripe_session_id" "text", "p_stripe_event_id" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."credit_bundle"("p_org_id" "uuid", "p_plan" "text", "p_stripe_session_id" "text", "p_stripe_event_id" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."credit_tickets"("p_org_id" "uuid", "p_quantity" integer, "p_price_cents" integer, "p_stripe_session_id" "text", "p_stripe_event_id" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."credit_tickets"("p_org_id" "uuid", "p_quantity" integer, "p_price_cents" integer, "p_stripe_session_id" "text", "p_stripe_event_id" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."enroll_participant"("p_token" "text", "p_category_id" "uuid", "p_first_name" "text", "p_last_name" "text", "p_birthdate" "date", "p_dni" "text", "p_country" "text", "p_email" "text", "p_phone" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."enroll_participant"("p_token" "text", "p_category_id" "uuid", "p_first_name" "text", "p_last_name" "text", "p_birthdate" "date", "p_dni" "text", "p_country" "text", "p_email" "text", "p_phone" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."enroll_participant"("p_token" "text", "p_category_id" "uuid", "p_first_name" "text", "p_last_name" "text", "p_birthdate" "date", "p_dni" "text", "p_country" "text", "p_email" "text", "p_phone" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."enroll_participant_paid"("p_user_id" "uuid", "p_token" "text", "p_category_id" "uuid", "p_first_name" "text", "p_last_name" "text", "p_birthdate" "date", "p_dni" "text", "p_country" "text", "p_email" "text", "p_phone" "text", "p_session_id" "text", "p_payment_intent" "text", "p_amount_cents" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."enroll_participant_paid"("p_user_id" "uuid", "p_token" "text", "p_category_id" "uuid", "p_first_name" "text", "p_last_name" "text", "p_birthdate" "date", "p_dni" "text", "p_country" "text", "p_email" "text", "p_phone" "text", "p_session_id" "text", "p_payment_intent" "text", "p_amount_cents" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."form_schema_core_fields_ok"("p_schema_json" "jsonb") TO "anon";
GRANT ALL ON FUNCTION "public"."form_schema_core_fields_ok"("p_schema_json" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."form_schema_core_fields_ok"("p_schema_json" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_categories_for_token"("p_token" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_categories_for_token"("p_token" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_contest_by_token"("p_token" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_contest_by_token"("p_token" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_contest_members_with_avatar"("p_contest_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_contest_members_with_avatar"("p_contest_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_inscription_form_schema"("p_contest_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_inscription_form_schema"("p_contest_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_judge_pool"("p_org_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_judge_pool"("p_org_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_plan_bundles"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_plan_bundles"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_plan_bundles"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_public_categories_by_slug"("p_slug" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_public_categories_by_slug"("p_slug" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_public_contest_by_slug"("p_slug" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_public_contest_by_slug"("p_slug" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."grant_signup_bonus"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."grant_signup_bonus"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."handle_new_user"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_updated_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."invitation_default_expiry"() TO "anon";
GRANT ALL ON FUNCTION "public"."invitation_default_expiry"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."invitation_default_expiry"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."invoke_inscription_upload_purge"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."invoke_inscription_upload_purge"() TO "service_role";



GRANT ALL ON FUNCTION "public"."is_contest_member"("c_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."is_contest_member"("c_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_contest_member"("c_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."is_contest_organizer"("c_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."is_contest_organizer"("c_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_contest_organizer"("c_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."link_contest_member_user_id"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."link_contest_member_user_id"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."mark_inscription_uploads_for_purge"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."mark_inscription_uploads_for_purge"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."notify_contest_started"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."notify_contest_started"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."notify_judge_assigned"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."notify_judge_assigned"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."notify_judge_pool_invited"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."notify_judge_pool_invited"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."notify_org_participant_added"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."notify_org_participant_added"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."notify_org_participant_removed"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."notify_org_participant_removed"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."notify_participant_added"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."notify_participant_added"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."notify_qualified"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."notify_qualified"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."notify_ranking_published"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."notify_ranking_published"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."notify_schedule_assigned"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."notify_schedule_assigned"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."rate_limit_hit"("p_key" "text", "p_window_ms" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."rate_limit_hit"("p_key" "text", "p_window_ms" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."refund_ticket"("p_org_id" "uuid", "p_participant_id" "uuid", "p_contest_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."refund_ticket"("p_org_id" "uuid", "p_participant_id" "uuid", "p_contest_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."rotate_contest_member_invitation"("p_member_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."rotate_contest_member_invitation"("p_member_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."rotate_judge_pool_invitation"("p_invitation_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."rotate_judge_pool_invitation"("p_invitation_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."set_judge_invitation_token"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_judge_invitation_token"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."set_judge_pool_invitation_expiry"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_judge_pool_invitation_expiry"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."set_round_draw"("p_round_id" "uuid", "p_rows" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_round_draw"("p_round_id" "uuid", "p_rows" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."set_round_repertoire"("p_rp_id" "uuid", "p_items" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_round_repertoire"("p_rp_id" "uuid", "p_items" "jsonb") TO "service_role";



GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sweep_orphan_inscription_uploads"("p_ttl_hours" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sweep_orphan_inscription_uploads"("p_ttl_hours" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."sweep_rate_limit_buckets"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sweep_rate_limit_buckets"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_inscription_form_schema_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_inscription_form_schema_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_inscription_form_schema_updated_at"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."update_judge_pool_invitation_responded_at"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."update_judge_pool_invitation_responded_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."validate_form_response"("p_schema_json" "jsonb", "p_responses_json" "jsonb") TO "anon";
GRANT ALL ON FUNCTION "public"."validate_form_response"("p_schema_json" "jsonb", "p_responses_json" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."validate_form_response"("p_schema_json" "jsonb", "p_responses_json" "jsonb") TO "service_role";



GRANT ALL ON FUNCTION "public"."works_same_org_as_composer"() TO "anon";
GRANT ALL ON FUNCTION "public"."works_same_org_as_composer"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."works_same_org_as_composer"() TO "service_role";



GRANT ALL ON TABLE "public"."billing_transactions" TO "anon";
GRANT ALL ON TABLE "public"."billing_transactions" TO "authenticated";
GRANT ALL ON TABLE "public"."billing_transactions" TO "service_role";



GRANT ALL ON TABLE "public"."categories" TO "anon";
GRANT ALL ON TABLE "public"."categories" TO "authenticated";
GRANT ALL ON TABLE "public"."categories" TO "service_role";



GRANT ALL ON TABLE "public"."composers" TO "authenticated";
GRANT ALL ON TABLE "public"."composers" TO "service_role";



GRANT ALL ON TABLE "public"."contest_members" TO "anon";
GRANT ALL ON TABLE "public"."contest_members" TO "authenticated";
GRANT ALL ON TABLE "public"."contest_members" TO "service_role";



GRANT ALL ON TABLE "public"."contests" TO "anon";
GRANT ALL ON TABLE "public"."contests" TO "authenticated";
GRANT ALL ON TABLE "public"."contests" TO "service_role";



GRANT ALL ON TABLE "public"."email_logs" TO "anon";
GRANT ALL ON TABLE "public"."email_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."email_logs" TO "service_role";



GRANT ALL ON TABLE "public"."inscription_form_schemas" TO "anon";
GRANT ALL ON TABLE "public"."inscription_form_schemas" TO "authenticated";
GRANT ALL ON TABLE "public"."inscription_form_schemas" TO "service_role";



GRANT ALL ON TABLE "public"."inscription_uploads" TO "anon";
GRANT ALL ON TABLE "public"."inscription_uploads" TO "authenticated";
GRANT ALL ON TABLE "public"."inscription_uploads" TO "service_role";



GRANT ALL ON TABLE "public"."judge_pool" TO "anon";
GRANT ALL ON TABLE "public"."judge_pool" TO "authenticated";
GRANT ALL ON TABLE "public"."judge_pool" TO "service_role";



GRANT ALL ON TABLE "public"."judge_pool_invitations" TO "anon";
GRANT ALL ON TABLE "public"."judge_pool_invitations" TO "authenticated";
GRANT ALL ON TABLE "public"."judge_pool_invitations" TO "service_role";



GRANT ALL ON TABLE "public"."judge_pool_members" TO "anon";
GRANT ALL ON TABLE "public"."judge_pool_members" TO "authenticated";
GRANT ALL ON TABLE "public"."judge_pool_members" TO "service_role";



GRANT ALL ON TABLE "public"."judges" TO "anon";
GRANT ALL ON TABLE "public"."judges" TO "authenticated";
GRANT ALL ON TABLE "public"."judges" TO "service_role";



GRANT ALL ON TABLE "public"."maintenance_runs" TO "service_role";



GRANT ALL ON SEQUENCE "public"."maintenance_runs_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."maintenance_runs_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."maintenance_runs_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."notifications" TO "anon";
GRANT ALL ON TABLE "public"."notifications" TO "authenticated";
GRANT ALL ON TABLE "public"."notifications" TO "service_role";



GRANT ALL ON TABLE "public"."organizations" TO "anon";
GRANT ALL ON TABLE "public"."organizations" TO "authenticated";
GRANT ALL ON TABLE "public"."organizations" TO "service_role";



GRANT ALL ON TABLE "public"."participant_form_responses" TO "anon";
GRANT ALL ON TABLE "public"."participant_form_responses" TO "authenticated";
GRANT ALL ON TABLE "public"."participant_form_responses" TO "service_role";



GRANT ALL ON TABLE "public"."participants" TO "anon";
GRANT ALL ON TABLE "public"."participants" TO "authenticated";
GRANT ALL ON TABLE "public"."participants" TO "service_role";



GRANT ALL ON TABLE "public"."pending_form_responses" TO "anon";
GRANT ALL ON TABLE "public"."pending_form_responses" TO "authenticated";
GRANT ALL ON TABLE "public"."pending_form_responses" TO "service_role";



GRANT ALL ON TABLE "public"."prizes" TO "anon";
GRANT ALL ON TABLE "public"."prizes" TO "authenticated";
GRANT ALL ON TABLE "public"."prizes" TO "service_role";



GRANT ALL ON TABLE "public"."processed_stripe_events" TO "anon";
GRANT ALL ON TABLE "public"."processed_stripe_events" TO "authenticated";
GRANT ALL ON TABLE "public"."processed_stripe_events" TO "service_role";



GRANT ALL ON TABLE "public"."profiles" TO "anon";
GRANT ALL ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT ALL ON TABLE "public"."rate_limit_buckets" TO "anon";
GRANT ALL ON TABLE "public"."rate_limit_buckets" TO "authenticated";
GRANT ALL ON TABLE "public"."rate_limit_buckets" TO "service_role";



GRANT ALL ON TABLE "public"."rehearsals" TO "anon";
GRANT ALL ON TABLE "public"."rehearsals" TO "authenticated";
GRANT ALL ON TABLE "public"."rehearsals" TO "service_role";



GRANT ALL ON TABLE "public"."round_participant_works" TO "authenticated";
GRANT ALL ON TABLE "public"."round_participant_works" TO "service_role";



GRANT ALL ON TABLE "public"."round_participants" TO "anon";
GRANT ALL ON TABLE "public"."round_participants" TO "authenticated";
GRANT ALL ON TABLE "public"."round_participants" TO "service_role";



GRANT ALL ON TABLE "public"."rounds" TO "anon";
GRANT ALL ON TABLE "public"."rounds" TO "authenticated";
GRANT ALL ON TABLE "public"."rounds" TO "service_role";



GRANT ALL ON TABLE "public"."score_audit_logs" TO "anon";
GRANT ALL ON TABLE "public"."score_audit_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."score_audit_logs" TO "service_role";



GRANT ALL ON TABLE "public"."score_criteria" TO "anon";
GRANT ALL ON TABLE "public"."score_criteria" TO "authenticated";
GRANT ALL ON TABLE "public"."score_criteria" TO "service_role";



GRANT ALL ON TABLE "public"."scores" TO "anon";
GRANT ALL ON TABLE "public"."scores" TO "authenticated";
GRANT ALL ON TABLE "public"."scores" TO "service_role";



GRANT ALL ON TABLE "public"."waitlist" TO "anon";
GRANT ALL ON TABLE "public"."waitlist" TO "authenticated";
GRANT ALL ON TABLE "public"."waitlist" TO "service_role";



GRANT ALL ON TABLE "public"."works" TO "authenticated";
GRANT ALL ON TABLE "public"."works" TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";







