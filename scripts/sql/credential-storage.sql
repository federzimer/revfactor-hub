-- All values and identities in this test are synthetic. The bootstrap seeds a pre-migration record.
BEGIN;
DO $$ BEGIN
  IF (SELECT password IS NOT NULL OR notes IS NOT NULL OR NOT has_password OR NOT has_notes
      FROM public.client_credentials WHERE id='00000000-0000-4000-8000-000000000001') THEN
    RAISE EXCEPTION 'Historical value or notes were not migrated';
  END IF;
  IF has_function_privilege('anon','public.reveal_credential_field(text,uuid,text)','EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous reveal grant';
  END IF;
END $$;
INSERT INTO team_credentials(id,name,password,notes) VALUES ('00000000-0000-4000-8000-000000000002','team','new value','new notes');
UPDATE team_credentials SET name='updated', notes='replacement' WHERE id='00000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000010',true);
SELECT set_config('fixture.allowed_resource','team_credentials',true);
DO $$ BEGIN
  IF public.reveal_credential_field('team','00000000-0000-4000-8000-000000000002','password') IS DISTINCT FROM 'new value'
     OR public.reveal_credential_field('team','00000000-0000-4000-8000-000000000002','notes') IS DISTINCT FROM 'replacement' THEN
    RAISE EXCEPTION 'Update corrupted a protected field';
  END IF;
  BEGIN
    PERFORM public.reveal_credential_field('client','00000000-0000-4000-8000-000000000001','password');
    RAISE EXCEPTION 'Access to another resource was allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('fixture.allowed_resource','clients',true);
DO $$ BEGIN
  IF public.reveal_credential_field('client','00000000-0000-4000-8000-000000000001','password') IS DISTINCT FROM 'prior value'
     OR public.reveal_credential_field('client','00000000-0000-4000-8000-000000000001','notes') IS DISTINCT FROM 'prior notes' THEN
    RAISE EXCEPTION 'Migrated field cannot be recovered';
  END IF;
END $$;
RESET ROLE;
UPDATE team_credentials SET password=NULL WHERE id='00000000-0000-4000-8000-000000000002';
DO $$ BEGIN
  IF (SELECT has_password OR NOT has_notes FROM team_credentials WHERE id='00000000-0000-4000-8000-000000000002') THEN
    RAISE EXCEPTION 'Clearing a field changed another';
  END IF;
  IF (SELECT count(*) FROM public.credential_reveal_events WHERE actor_id='00000000-0000-4000-8000-000000000010') <> 4 THEN
    RAISE EXCEPTION 'Successful reveals must be audited';
  END IF;
END $$;
ROLLBACK;
