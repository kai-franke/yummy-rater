-- Isolated pilot only. Never apply to the existing Web app database.
-- No contact data, images, migration or client network transport in this slice.
BEGIN;
CREATE SCHEMA yummy_sync;
REVOKE ALL ON SCHEMA yummy_sync FROM PUBLIC, anon, authenticated;

CREATE TABLE yummy_sync.account (
  owner uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  provider text NOT NULL,
  provider_id text NOT NULL,
  UNIQUE (provider, provider_id),
  revision bigint NOT NULL DEFAULT 0 CHECK (revision >= 0)
);
CREATE TABLE yummy_sync.entry (
  owner uuid NOT NULL REFERENCES yummy_sync.account(owner) ON DELETE CASCADE,
  id uuid NOT NULL,
  version bigint NOT NULL CHECK (version > 0),
  payload jsonb, -- NULL is a tombstone; keep the ID/version, not the deleted content.
  gtin text,
  PRIMARY KEY (owner, id),
  CHECK (payload IS NOT NULL OR gtin IS NULL)
);
CREATE UNIQUE INDEX own_active_gtin ON yummy_sync.entry (owner, gtin)
  WHERE payload IS NOT NULL AND gtin IS NOT NULL;
CREATE TABLE yummy_sync.receipt (
  owner uuid NOT NULL REFERENCES yummy_sync.account(owner) ON DELETE CASCADE,
  id uuid NOT NULL,
  fingerprint bytea NOT NULL,
  status text NOT NULL CHECK (status IN ('applied', 'conflict', 'rejected')),
  PRIMARY KEY (owner, id)
);
ALTER TABLE yummy_sync.account ENABLE ROW LEVEL SECURITY;
ALTER TABLE yummy_sync.entry ENABLE ROW LEVEL SECURITY;
ALTER TABLE yummy_sync.receipt ENABLE ROW LEVEL SECURITY;
-- No policies granting direct access. The only public interface is the RPC below.
REVOKE ALL ON ALL TABLES IN SCHEMA yummy_sync FROM PUBLIC, anon, authenticated;

CREATE FUNCTION yummy_sync.normalized_gtin(code text) RETURNS text
LANGUAGE plpgsql IMMUTABLE STRICT SET search_path = '' AS $$
DECLARE digits text := regexp_replace(code, '[ -]', '', 'g');
DECLARE total integer := 0;
DECLARE n integer := length(digits);
BEGIN
  IF n NOT IN (8, 12, 13, 14) OR digits !~ '^[0-9]+$' OR digits ~ '^0+$' THEN
    RETURN NULL;
  END IF;
  FOR i IN 1..n LOOP
    total := total + substr(digits, i, 1)::integer * CASE WHEN (n-i) % 2 = 1 THEN 3 ELSE 1 END;
  END LOOP;
  IF total % 10 <> 0 THEN RETURN NULL; END IF;
  RETURN lpad(digits, 14, '0');
END;
$$;

CREATE FUNCTION yummy_sync.valid_field(key text, value jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
BEGIN
  IF key IN ('code','name','brand','description','note') THEN
    IF jsonb_typeof(value) IS DISTINCT FROM 'string' THEN RETURN false; END IF;
    IF key = 'code' THEN
      RETURN length(value #>> '{}') <= 32 AND
        ((value #>> '{}') = '' OR yummy_sync.normalized_gtin(value #>> '{}') IS NOT NULL);
    END IF;
    RETURN length(value #>> '{}') <= CASE WHEN key IN ('name','brand') THEN 500 ELSE 10000 END;
  ELSIF key = 'again' THEN
    RETURN value IN ('null'::jsonb, '"yes"'::jsonb, '"maybe"'::jsonb, '"no"'::jsonb);
  ELSIF key = 'opinion' THEN
    IF jsonb_typeof(value) IS DISTINCT FROM 'object' THEN RETURN false; END IF;
    IF NOT (value ?& ARRAY['rating','wish']) OR value - ARRAY['rating','wish'] <> '{}'::jsonb
      OR jsonb_typeof(value->'wish') IS DISTINCT FROM 'boolean' THEN RETURN false; END IF;
    IF value->'rating' = 'null'::jsonb THEN RETURN true; END IF;
    RETURN (value->'rating') IN ('1'::jsonb,'2'::jsonb,'3'::jsonb,'4'::jsonb,'5'::jsonb)
      AND value->'wish' = 'false'::jsonb;
  END IF;
  RETURN false;
END;
$$;

CREATE FUNCTION yummy_sync.valid_payload(data jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE field record;
DECLARE keys text[] := ARRAY['code','name','brand','description','note','again','opinion'];
BEGIN
  IF jsonb_typeof(data) IS DISTINCT FROM 'object' THEN RETURN false; END IF;
  IF NOT (data ?& keys) OR data - keys <> '{}'::jsonb THEN RETURN false; END IF;
  FOR field IN SELECT * FROM jsonb_each(data) LOOP
    IF yummy_sync.valid_field(field.key, field.value) IS DISTINCT FROM true THEN RETURN false; END IF;
  END LOOP;
  RETURN data->>'code' <> '' OR btrim(data->>'name', E' \t\r\n') <> '';
END;
$$;

-- All writes/polls of a single owner lock the same row. The view and receipts
-- then refer to one consistent revision. Other accounts cannot select its rows.
-- The caller passes no owner ID: Supabase's verified JWT determines auth.uid().
CREATE FUNCTION public.yummy_sync_own_v1(operations jsonb, known_revision bigint DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE caller uuid := auth.uid();
DECLARE rev bigint;
DECLARE identity_count bigint;
DECLARE identity_provider text;
DECLARE identity_subject text;
DECLARE bound_provider text;
DECLARE bound_subject text;
DECLARE op jsonb;
DECLARE op_id uuid;
DECLARE entry_id uuid;
DECLARE base_version bigint;
DECLARE kind text;
DECLARE fingerprint bytea;
DECLARE seen yummy_sync.receipt%ROWTYPE;
DECLARE current_entry yummy_sync.entry%ROWTYPE;
DECLARE next_payload jsonb;
DECLARE next_gtin text;
DECLARE field record;
DECLARE result text;
DECLARE receipts jsonb := '[]'::jsonb;
DECLARE view jsonb;
DECLARE uuid_pattern text := '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$';
BEGIN
  IF caller IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  -- Same restriction as the native pilot: refuse ambiguous linked identities.
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = caller AND is_anonymous = false) THEN
    RAISE EXCEPTION 'Identity not eligible for pilot' USING ERRCODE = '42501';
  END IF;
  SELECT count(*), min(provider), min(provider_id) INTO identity_count, identity_provider, identity_subject
    FROM auth.identities WHERE user_id = caller;
  IF identity_count <> 1 OR identity_provider NOT IN ('google','apple','github','email')
    OR coalesce(identity_subject,'') = '' THEN
    RAISE EXCEPTION 'Identity not eligible for pilot' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(operations) IS DISTINCT FROM 'array' OR octet_length(operations::text) > 262144 THEN
    RAISE EXCEPTION 'Invalid batch' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(operations) > 100 OR known_revision < 0 THEN
    RAISE EXCEPTION 'Invalid batch' USING ERRCODE = '22023';
  END IF;
  INSERT INTO yummy_sync.account(owner,provider,provider_id) VALUES (caller,identity_provider,identity_subject)
    ON CONFLICT DO NOTHING;
  SELECT revision,provider,provider_id INTO rev,bound_provider,bound_subject FROM yummy_sync.account
    WHERE owner = caller FOR UPDATE;
  IF NOT FOUND OR bound_provider IS DISTINCT FROM identity_provider OR bound_subject IS DISTINCT FROM identity_subject THEN
    RAISE EXCEPTION 'Identity binding changed' USING ERRCODE = '42501';
  END IF;
  -- A future cursor is invalid; never acknowledge an edit on the wrong baseline.
  IF known_revision > rev THEN RAISE EXCEPTION 'Invalid revision' USING ERRCODE = '22023'; END IF;

  FOR op IN SELECT value FROM jsonb_array_elements(operations) LOOP
    -- A malformed operation ID cannot be acknowledged safely. Roll back the batch.
    IF jsonb_typeof(op) IS DISTINCT FROM 'object' OR jsonb_typeof(op->'id') IS DISTINCT FROM 'string'
      OR coalesce(op->>'id', '') !~ uuid_pattern THEN
      RAISE EXCEPTION 'Invalid operation id' USING ERRCODE = '22023';
    END IF;
    op_id := (op->>'id')::uuid;
    fingerprint := sha256(convert_to(op::text, 'UTF8'));
    SELECT * INTO seen FROM yummy_sync.receipt WHERE owner = caller AND id = op_id;
    IF FOUND THEN
      result := CASE WHEN seen.fingerprint = fingerprint THEN seen.status ELSE 'rejected' END;
    ELSE
      result := 'rejected';
      -- Shape and version checks before casting or mutating. Disallow owner fields.
      IF jsonb_typeof(op->'entry') = 'string' AND op->>'entry' ~ uuid_pattern
        AND jsonb_typeof(op->'baseVersion') = 'number' AND op->>'baseVersion' ~ '^(0|[1-9][0-9]{0,14})$'
        AND jsonb_typeof(op->'kind') = 'string' THEN
        entry_id := (op->>'entry')::uuid;
        base_version := (op->>'baseVersion')::bigint;
        kind := op->>'kind';
        SELECT * INTO current_entry FROM yummy_sync.entry WHERE owner = caller AND id = entry_id;
        next_payload := NULL;
        IF kind = 'create' AND op - ARRAY['id','entry','kind','baseVersion','after'] = '{}'::jsonb
          AND base_version = 0 AND yummy_sync.valid_payload(op->'after') THEN
          IF current_entry.id IS NOT NULL THEN result := 'conflict';
          ELSE result := 'applied'; next_payload := op->'after'; END IF;
        ELSIF kind = 'edit' AND op - ARRAY['id','entry','kind','baseVersion','fields'] = '{}'::jsonb
          AND jsonb_typeof(op->'fields') = 'object' AND op->'fields' <> '{}'::jsonb AND base_version > 0 THEN
          IF current_entry.payload IS NULL OR base_version > current_entry.version THEN
            result := 'conflict';
          ELSE
            result := 'applied';
            next_payload := current_entry.payload;
            FOR field IN SELECT * FROM jsonb_each(op->'fields') LOOP
              IF jsonb_typeof(field.value) IS DISTINCT FROM 'object' THEN result := 'rejected'; EXIT; END IF;
              IF NOT (field.value ?& ARRAY['before','after']) OR field.value - ARRAY['before','after'] <> '{}'::jsonb
                OR yummy_sync.valid_field(field.key, field.value->'before') IS DISTINCT FROM true
                OR yummy_sync.valid_field(field.key, field.value->'after') IS DISTINCT FROM true THEN
                result := 'rejected'; EXIT;
              END IF;
              IF current_entry.payload->field.key IS DISTINCT FROM field.value->'before'
                AND current_entry.payload->field.key IS DISTINCT FROM field.value->'after' THEN
                result := 'conflict'; EXIT;
              END IF;
              next_payload := jsonb_set(next_payload, ARRAY[field.key], field.value->'after');
            END LOOP;
            IF result = 'applied' AND NOT yummy_sync.valid_payload(next_payload) THEN result := 'rejected'; END IF;
          END IF;
        ELSIF kind = 'delete' AND op - ARRAY['id','entry','kind','baseVersion'] = '{}'::jsonb AND base_version > 0 THEN
          IF current_entry.payload IS NULL OR base_version <> current_entry.version THEN result := 'conflict';
          ELSE result := 'applied'; END IF;
        END IF;
        IF result = 'applied' AND current_entry.payload IS DISTINCT FROM next_payload THEN
          next_gtin := yummy_sync.normalized_gtin(next_payload->>'code');
          IF next_gtin IS NOT NULL AND EXISTS (SELECT 1 FROM yummy_sync.entry
            WHERE owner = caller AND id <> entry_id AND payload IS NOT NULL AND gtin = next_gtin) THEN
            result := 'conflict';
          ELSE
            INSERT INTO yummy_sync.entry(owner,id,version,payload,gtin)
              VALUES (caller,entry_id,coalesce(current_entry.version,0)+1,next_payload,next_gtin)
              ON CONFLICT (owner,id) DO UPDATE SET version=excluded.version,payload=excluded.payload,gtin=excluded.gtin;
            rev := rev + 1;
          END IF;
        END IF;
      END IF;
      INSERT INTO yummy_sync.receipt(owner,id,fingerprint,status) VALUES (caller,op_id,fingerprint,result);
    END IF;
    receipts := receipts || jsonb_build_array(jsonb_build_object('id',op_id,'status',result));
  END LOOP;
  UPDATE yummy_sync.account SET revision=rev WHERE owner=caller;
  IF known_revision = rev THEN
    view := jsonb_build_object('kind','unchanged');
  ELSE
    SELECT jsonb_build_object('kind','full','entries',coalesce(jsonb_agg(
      jsonb_build_object('id',id,'version',version,'payload',payload) ORDER BY id
    ),'[]'::jsonb)) INTO view FROM yummy_sync.entry WHERE owner=caller AND payload IS NOT NULL;
  END IF;
  RETURN jsonb_build_object('account',caller,'revision',rev,'receipts',receipts,'view',view);
END;
$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA yummy_sync FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.yummy_sync_own_v1(jsonb,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.yummy_sync_own_v1(jsonb,bigint) TO authenticated;
COMMIT;
