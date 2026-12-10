BEGIN;

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE SCHEMA IF NOT EXISTS vault;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS supabase_vault WITH SCHEMA vault;

-- The master key stays in Vault. Ordinary table writes can still supply
-- "password"; the BEFORE trigger encrypts it before a tuple is stored.
DO $$
BEGIN
  IF EXISTS (
    SELECT FROM (VALUES ('anon'), ('authenticated')) AS client(role_name)
    WHERE has_table_privilege(role_name, 'vault.decrypted_secrets', 'SELECT')
       OR (has_schema_privilege(role_name, 'vault', 'USAGE') AND (
         has_table_privilege(role_name, 'vault.secrets', 'INSERT,UPDATE,DELETE,TRUNCATE')
         OR EXISTS (
           SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
           WHERE n.nspname = 'vault' AND p.prosecdef
             AND p.proname IN ('create_secret', 'update_secret', 'delete_secret')
             AND has_function_privilege(role_name, p.oid, 'EXECUTE')
         )
       ))
  ) THEN
    RAISE EXCEPTION 'Restrict ordinary role access to Vault keys before enabling credential encryption';
  END IF;
  IF NOT EXISTS (SELECT FROM vault.decrypted_secrets WHERE name = 'hub_credential_passwords_v1') THEN
    PERFORM vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'),
      'hub_credential_passwords_v1', 'Encryption key for team and client login passwords');
  END IF;
END $$;

ALTER TABLE public.client_credentials ADD COLUMN encrypted_password bytea,
  ADD COLUMN has_password boolean GENERATED ALWAYS AS (encrypted_password IS NOT NULL) STORED,
  ADD COLUMN encrypted_notes bytea,
  ADD COLUMN has_notes boolean GENERATED ALWAYS AS (encrypted_notes IS NOT NULL) STORED;
ALTER TABLE public.team_credentials ADD COLUMN encrypted_password bytea,
  ADD COLUMN has_password boolean GENERATED ALWAYS AS (encrypted_password IS NOT NULL) STORED,
  ADD COLUMN encrypted_notes bytea,
  ADD COLUMN has_notes boolean GENERATED ALWAYS AS (encrypted_notes IS NOT NULL) STORED;

CREATE FUNCTION public.seal_credential_value(raw text) RETURNS bytea
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE encryption_key text;
BEGIN
  IF nullif(raw, '') IS NULL THEN RETURN NULL; END IF;
  SELECT decrypted_secret INTO STRICT encryption_key FROM vault.decrypted_secrets
    WHERE name = 'hub_credential_passwords_v1';
  RETURN extensions.pgp_sym_encrypt(raw, encryption_key, 'cipher-algo=aes256');
END $$;
REVOKE ALL ON FUNCTION public.seal_credential_value(text) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.encrypt_credential_field() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_ARGV[0] = 'password' THEN
    IF (TG_OP = 'INSERT' AND NEW.encrypted_password IS NOT NULL) OR
       (TG_OP = 'UPDATE' AND NEW.encrypted_password IS DISTINCT FROM OLD.encrypted_password) THEN
      RAISE EXCEPTION 'Write the password field' USING ERRCODE='22023';
    END IF;
    NEW.encrypted_password := public.seal_credential_value(NEW.password);
    NEW.password := NULL;
  ELSE
    IF (TG_OP = 'INSERT' AND NEW.encrypted_notes IS NOT NULL) OR
       (TG_OP = 'UPDATE' AND NEW.encrypted_notes IS DISTINCT FROM OLD.encrypted_notes) THEN
      RAISE EXCEPTION 'Write the notes field' USING ERRCODE='22023';
    END IF;
    NEW.encrypted_notes := public.seal_credential_value(NEW.notes);
    NEW.notes := NULL;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.encrypt_credential_field() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER encrypt_client_password BEFORE INSERT OR UPDATE OF password, encrypted_password
  ON public.client_credentials FOR EACH ROW EXECUTE FUNCTION public.encrypt_credential_field('password');
CREATE TRIGGER encrypt_client_notes BEFORE INSERT OR UPDATE OF notes, encrypted_notes
  ON public.client_credentials FOR EACH ROW EXECUTE FUNCTION public.encrypt_credential_field('notes');
CREATE TRIGGER encrypt_team_password BEFORE INSERT OR UPDATE OF password, encrypted_password
  ON public.team_credentials FOR EACH ROW EXECUTE FUNCTION public.encrypt_credential_field('password');
CREATE TRIGGER encrypt_team_notes BEFORE INSERT OR UPDATE OF notes, encrypted_notes
  ON public.team_credentials FOR EACH ROW EXECUTE FUNCTION public.encrypt_credential_field('notes');

UPDATE public.client_credentials SET password = password, notes = notes WHERE password IS NOT NULL OR notes IS NOT NULL;
UPDATE public.team_credentials SET password = password, notes = notes WHERE password IS NOT NULL OR notes IS NOT NULL;
ALTER TABLE public.client_credentials ADD CHECK (password IS NULL AND notes IS NULL);
ALTER TABLE public.team_credentials ADD CHECK (password IS NULL AND notes IS NULL);

CREATE TABLE public.credential_reveal_events (
  credential_kind text NOT NULL,
  credential_id uuid NOT NULL,
  field_name text NOT NULL,
  actor_id uuid NOT NULL,
  revealed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.credential_reveal_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.credential_reveal_events FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.reveal_credential_field(p_kind text, p_id uuid, p_field text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  encrypted bytea;
  encryption_key text;
  actor uuid := auth.uid();
BEGIN
  IF p_field IS NULL OR p_field NOT IN ('notes', 'password') THEN RAISE invalid_parameter_value; END IF;
  IF actor IS NULL THEN RAISE insufficient_privilege; END IF;
  IF p_kind = 'team' AND public.has_permission('team_credentials', 'view') THEN
    SELECT CASE p_field WHEN 'notes' THEN encrypted_notes ELSE encrypted_password END INTO encrypted FROM public.team_credentials WHERE id = p_id;
  ELSIF p_kind = 'client' AND public.has_permission('clients', 'view') THEN
    SELECT CASE p_field WHEN 'notes' THEN encrypted_notes ELSE encrypted_password END INTO encrypted FROM public.client_credentials WHERE id = p_id;
  ELSE
    RAISE insufficient_privilege;
  END IF;
  IF encrypted IS NULL THEN RETURN NULL; END IF;
  SELECT decrypted_secret INTO STRICT encryption_key FROM vault.decrypted_secrets
    WHERE name = 'hub_credential_passwords_v1';
  INSERT INTO public.credential_reveal_events(credential_kind, credential_id, field_name, actor_id)
    VALUES (p_kind, p_id, p_field, actor);
  RETURN extensions.pgp_sym_decrypt(encrypted, encryption_key);
END $$;
REVOKE ALL ON FUNCTION public.reveal_credential_field(text, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reveal_credential_field(text, uuid, text) TO authenticated;
COMMIT;
