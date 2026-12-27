-- Simulate an older Global / other portfolio row with a non-USD reporting default.
-- The following migration must normalize this business default to USD without touching transaction records.
UPDATE businessos.businesses
SET currency='EUR'
WHERE slug='bennie-studio' AND market_code='GLOBAL';

DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM businessos.businesses WHERE slug='bennie-studio' AND market_code='GLOBAL' AND currency='EUR') THEN
  RAISE EXCEPTION 'Global-market fallback fixture could not be prepared';
 END IF;
END
$$;
