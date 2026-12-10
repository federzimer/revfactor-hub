-- Run on a local migrated test DB. Even a successful test rolls back its writes.
BEGIN;
INSERT INTO public.stripe_payouts (id, amount_cents, currency, status, arrival_date, created)
VALUES ('audit-fixture-payout', 100, 'usd', 'paid', now(), now());
DO $$
DECLARE
  valid jsonb := jsonb_build_object('id','audit-fixture-old','payout_id','audit-fixture-payout',
    'amount_cents',100,'fee_cents',0,'net_cents',100,'currency','usd','type','charge',
    'created',now(),'synced_at',now());
  replacement jsonb := valid || '{"id":"audit-fixture-new","amount_cents":50,"net_cents":50}'::jsonb;
BEGIN
  PERFORM public.replace_stripe_payout_transactions('audit-fixture-payout', jsonb_build_array(valid));
  BEGIN
    -- Deliberately violate the primary key after the delete. Rollback must retain the prior snapshot.
    PERFORM public.replace_stripe_payout_transactions('audit-fixture-payout', jsonb_build_array(replacement, replacement));
    RAISE EXCEPTION 'Expected conflicting transaction ids to fail';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  IF NOT EXISTS (SELECT 1 FROM public.stripe_payout_transactions WHERE id = 'audit-fixture-old') THEN
    RAISE EXCEPTION 'Previous snapshot was lost';
  END IF;
  PERFORM public.replace_stripe_payout_transactions('audit-fixture-payout',
    jsonb_build_array(replacement, replacement || '{"id":"audit-fixture-new-2"}'::jsonb));
  IF (SELECT count(*) FROM public.stripe_payout_transactions WHERE payout_id = 'audit-fixture-payout') <> 2
    OR EXISTS (SELECT 1 FROM public.stripe_payout_transactions WHERE id = 'audit-fixture-old') THEN
    RAISE EXCEPTION 'Successful replacement did not publish exactly the new snapshot';
  END IF;
END;
$$;
ROLLBACK;
