-- Publish a complete payout snapshot atomically. A failed import leaves the old
-- rows visible and concurrent syncs for one payout serialize on its parent.
CREATE FUNCTION public.replace_stripe_payout_transactions(p_payout_id text, p_transactions jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  expected_net bigint;
  actual_net numeric;
  inserted integer;
BEGIN
  SELECT amount_cents INTO STRICT expected_net FROM public.stripe_payouts
    WHERE id = p_payout_id FOR UPDATE;
  IF jsonb_typeof(p_transactions) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Expected payout transaction array';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_transactions) AS item
      WHERE (item->>'payout_id') IS DISTINCT FROM p_payout_id) THEN
    RAISE EXCEPTION 'Mismatched payout identity';
  END IF;
  SELECT COALESCE(sum((item->>'net_cents')::bigint), 0) INTO actual_net
    FROM jsonb_array_elements(p_transactions) AS item WHERE item->>'type' <> 'payout';
  IF actual_net <> expected_net THEN
    RAISE EXCEPTION 'Incomplete payout transaction snapshot';
  END IF;

  DELETE FROM public.stripe_payout_transactions WHERE payout_id = p_payout_id;
  INSERT INTO public.stripe_payout_transactions
    SELECT * FROM jsonb_populate_recordset(NULL::public.stripe_payout_transactions, p_transactions);
  GET DIAGNOSTICS inserted = ROW_COUNT;
  RETURN inserted;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_stripe_payout_transactions(text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_stripe_payout_transactions(text, jsonb) TO service_role;
