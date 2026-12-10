-- Only for an empty disposable test database.
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE FUNCTION public.has_permission(resource text, action text) RETURNS boolean LANGUAGE sql STABLE
  AS $$ SELECT resource = current_setting('fixture.allowed_resource', true) AND action = 'view' $$;
CREATE TABLE public.client_credentials(id uuid PRIMARY KEY, name text, password text, notes text);
CREATE TABLE public.team_credentials(LIKE public.client_credentials INCLUDING ALL);
INSERT INTO public.client_credentials VALUES ('00000000-0000-4000-8000-000000000001','fixture','prior value','prior notes');
