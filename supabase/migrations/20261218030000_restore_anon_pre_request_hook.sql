-- PostgREST runs public.landshop_assert_account_access() before EVERY request (pgrst.db_pre_request),
-- including anonymous website reads. 20261217120000 revoked anon EXECUTE on it, so every anonymous
-- REST call failed with 42501 (website editor changes, media archive, team, public forms).
-- The hook returns nothing and only refuses suspended or archived signed-in accounts.
-- Applied live 18 Dec 2026.
grant execute on function public.landshop_assert_account_access() to anon;
