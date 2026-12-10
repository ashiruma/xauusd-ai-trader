-- ==============================================================================
-- GUARDED OPERATOR TEMPLATE: Promote ONE explicit owner account to admin
-- Do NOT grant admin privileges broadly across existing user accounts.
-- Replace '<REPLACE_WITH_OWNER_EMAIL>' before executing manually in SQL Editor.
-- ==============================================================================

do $$
declare
  target_email constant text := '<REPLACE_WITH_OWNER_EMAIL>';
begin
  if target_email = '<REPLACE_WITH_OWNER_EMAIL>' or length(trim(target_email)) = 0 then
    raise exception 'Refusing to run template: set target_email to a single verified owner email.';
  end if;

  update public.profiles
  set is_admin = true,
      status = 'approved'
  where lower(email) = lower(trim(target_email));

  if not found then
    raise exception 'No profile matched email %', target_email;
  end if;
end $$;
