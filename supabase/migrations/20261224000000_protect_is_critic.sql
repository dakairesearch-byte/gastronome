-- Approved 2026-12-27 (Q-012 in QUESTIONS.md). Not yet applied: the owner runs it.
--
-- profiles.is_critic lets an account add restaurants (policy "Critics can
-- create restaurants"), but any signed-in user can set it on their own
-- profile, when creating it or later: the row policies only check whose row
-- it is, not which columns change.
--
-- API callers run as anon or authenticated. For them this keeps is_critic at
-- its current value, or false on a new profile, and leaves every other column
-- editable. The dashboard and the service role can still grant it.
CREATE OR REPLACE FUNCTION public.protect_is_critic()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER -- current_user must be the caller, not the function owner
SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    NEW.is_critic := CASE WHEN TG_OP = 'UPDATE' THEN OLD.is_critic ELSE false END;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_is_critic ON public.profiles;
CREATE TRIGGER protect_is_critic
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_is_critic();

-- An old sign-up bug made every account a critic (all 6 on 2026-12-24).
UPDATE public.profiles SET is_critic = false WHERE is_critic;
