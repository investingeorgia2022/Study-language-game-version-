# LinguaVision — Supabase Staging Execution Checklist (`09`)

> **Target Environment:** Brand-new, empty Supabase **Staging** project (PostgreSQL 17).
> **Do NOT run against Production.** Do NOT use `02_all_migrations.sql` (not present in repository). Apply the 15 individual files in `supabase/migrations/` in exact order.

---

## Pre-Flight & Ordered Execution Checklist

### Phase 0 — Clean Staging Preflight (`01_clean_project_preflight.sql`)
- [ ] Confirm target project is an empty **Staging** Supabase PostgreSQL 17 project (not Production).
- [ ] Verify SHA-256 of `supabase/verification/01_clean_project_preflight.sql`: `2189` bytes, `bda12e0b7bb875e1ddb2331f90ff923ce11855c4749ff9115f4b290d8d9beee5`.
- [ ] Run `supabase/verification/01_clean_project_preflight.sql` (read-only).
- [ ] **Gate after Phase 0**: Confirm `server_version_num >= 170000`, schemas (`public`, `auth`, `storage`, `extensions`) exist, `supabase_realtime` publication exists, roles (`anon`, `authenticated`, `service_role`, `authenticator`) exist, and `public` schema has **0 tables**.

---

### Phase 1 — Core Schema Migrations (`0000`–`0012`)
Run each file in exact order, verifying 0 SQL errors after each:

- [ ] **0000**: `supabase/migrations/20260101000000_exchange_module.sql` (`16729` bytes, SHA-256 `279c6757c73e6f21c8c78e0e92a84dcda259746943b91db0a053b32cd86592d6`)
  - *Check*: 6 `exchange_*` tables, `exchange-audio` bucket (`public = false`), `exchange_messages` & `exchange_matches` in `supabase_realtime`, `exchange_minor_lock` trigger created.
- [ ] **0001**: `supabase/migrations/20260101000100_index_exchange_reports_match_id.sql` (`96` bytes, SHA-256 `0e3e86c4112a576ff8441e6311d7a6d8e72c29f129977c78bb6ababb354e3e04`)
- [ ] **0002**: `supabase/migrations/20260101000200_revoke_trigger_function_execute.sql` (`272` bytes, SHA-256 `024bc73f20c2ba0c3b86ebed44fd40cc1b70ed060053a8d912e777c1ad6d8df5`)
- [ ] **0003**: `supabase/migrations/20260101000300_reading_circles.sql` (`5643` bytes, SHA-256 `569b1ea89c80b621125d41537afd779c827d71a299b6456bddd7d713f21e7d08`)
  - *Check*: `extensions.pgcrypto` enabled, 3 `reading_circle*` tables created.
- [ ] **0004**: `supabase/migrations/20260101000400_apply_imported_schema.sql` (`69` bytes, SHA-256 `8f158826103800ff0949f3558e3334ae167b4b3845bb3ef54faea24128f846dc`)
- [ ] **0005**: `supabase/migrations/20260101000500_life_to_lesson.sql` (`8376` bytes, SHA-256 `2f4e0e5332b908b6bbd62e8495b99c7a7767c8da68d0fa877333f7779e6fc5c5`)
  - *Check*: 4 `life_*` tables and private `life-sources` bucket (`public = false`) created.
- [ ] **0006**: `supabase/migrations/20260101000600_personal_language_intelligence.sql` (`4488` bytes, SHA-256 `45e988314f84e7740d30beff042caa4a955562907a5d5c73ecc7d4073c2c80bd`)
- [ ] **0007**: `supabase/migrations/20260101000700_ai_tutor_memory.sql` (`5780` bytes, SHA-256 `a68f8331d9fe462e1d0a6790e7e323ae55dce28dd70add5a1e119093f1a7eef2`)
- [ ] **0008**: `supabase/migrations/20260101000800_ai_provider_settings.sql` (`2304` bytes, SHA-256 `69f3f303378884bed5e4b3a10d44e0ee444287b71e12abc3f4517f8ef5a6ad6d`)
- [ ] **0009**: `supabase/migrations/20260101000900_human_ai_learning_loop.sql` (`25123` bytes, SHA-256 `d2f1372720284a21929b13ba2f007cb08cc45b29ad24e993c87a7b11a779657d`)
  - *Check*: 6 `exchange_*` session/audit tables, audit triggers, `exchange_sessions` & `exchange_session_consents` added to `supabase_realtime`.
- [ ] **0010**: `supabase/migrations/20260101001000_real_world_missions.sql` (`6680` bytes, SHA-256 `a1e0254df33910823471554624bce4793bf8962bd12f171b9656b3eea33d5f29`)
- [ ] **0011**: `supabase/migrations/20260101001100_harden_mission_rewards.sql` (`11938` bytes, SHA-256 `9944487a51a516a15680c85b4d3be2c68615e18ec9ac25e66b5526b9632f8664`)
- [ ] **0012**: `supabase/migrations/20260101001200_verified_language_passport.sql` (`15578` bytes, SHA-256 `d94391034e391c17c3c0b3dde66249553db204103d6af50b7bf04cbf61bdf84c`)

- [ ] **Gate after Phase 1**: Run `02_post_migration_verify.sql` (`5128` bytes, SHA-256 `7be6f27711924f2f3482489cfbac77364a2b0cfa257ec5a1f65a040dab73d293`). Expect 34 base tables present (`user_preferences` and `learning_courses` expected `false` until `0013` runs), 0 `PUBLIC`/`anon` privileges, 2 private buckets, 4 realtime tables.

---

### Phase 2 — Multi-Course Foundation (`0013`)
- [ ] **0013**: `supabase/migrations/20260101001300_multi_course_foundation.sql` (`7865` bytes, SHA-256 `32876465fae3bc3533f40b2130542f5210f69dfe1fdc7f79784d20137ee988c3`)
- [ ] **Gate after Phase 2**: Re-run `supabase/verification/02_post_migration_verify.sql` (`5128` bytes, SHA-256 `7be6f27711924f2f3482489cfbac77364a2b0cfa257ec5a1f65a040dab73d293`). Confirm **all 36 tables** now report `table_exists = true` and `rls_enabled = true`, with 0 `PUBLIC`/`anon` table privileges.

---

### Phase 3 — Security Hardening (`0014`)
- [ ] **0014**: `supabase/migrations/20260101001400_security_hardening.sql` (`16191` bytes, SHA-256 `9af848a6dd650cf76c4a723b3d51936fc0831f4163fb2e1a71753436ff1bf681`)
- [ ] **Gate after Phase 3 (Final Read-Only Verification)**:
  - [ ] Run `supabase/verification/02_post_migration_verify.sql` (`5128` bytes, SHA-256 `7be6f27711924f2f3482489cfbac77364a2b0cfa257ec5a1f65a040dab73d293`) — confirm all 36 tables, RLS, 0 `PUBLIC`/`anon` grants, private buckets, 4 realtime tables.
  - [ ] Run `supabase/verification/03_supplemental_security_verify.sql` (`19167` bytes, SHA-256 `b566aff10cf26abb36b65bce7ca4f74e590a9162d4889e0989ef2fa653179e9b`):
    - Section 1: All 36 tables have `is_missing_or_unprotected = false`.
    - Section 2: 0 policies with `needs_review = true`.
    - Section 3: 0 rows returned (no `PUBLIC` or `anon` table/column privileges).
    - Section 5: `exchange_profiles` has 12 mutable columns (no `id`, `user_id`, `is_minor`, `created_at`); `exchange_matches` has 2 (`status`, `session_started_at`); `reading_circle_members` has 2 (`name`, `progress`); `passport_share_links` has 3 (`label`, `expires_at`, `revoked_at`).
    - Section 6: All 23 public functions have `function_exists = true`, `has_safe_search_path = true`, `public_exec_direct_acl = false`, `anon_exec = false`.
    - Section 7: 2 private buckets (`is_missing_or_public = false`) and all 6 `storage.objects` policies present.
    - Section 8: All 4 realtime tables have `is_missing_or_unsafe = false`.
    - Section 9: All 3 key constraints and all 12 triggers exist.
    - Section 10: `public.exchange_minor_lock()` returns `all_checks_passed = true` (`no_forced_minor_revert = true`, `has_valid_fail_closed_logic = true`, `has_valid_trigger_binding = true`, `has_safe_function_grants = true`, `has_safe_column_privileges = true`).

---

### Phase 4 — Live Behavioral Security Tests on Staging (Required Before Next Stage)
- [ ] `anon` blocked on all tables, functions, and buckets.
- [ ] `authenticated` blocked on `is_minor` `UPDATE` (`false -> true` and `true -> false`) directly and via `SECURITY DEFINER`, blocked on `DELETE` of `exchange_profiles`, and constrained on `exchange-audio` & `life-sources` Storage.
- [ ] `service_role` verified for `is_minor` `false -> true` **and** `true -> false`, and fail-closed verified for malformed/conflicting/spoofed JWT claims.
- [ ] Document initial `exchange_profiles` `INSERT` `is_minor` server-side hardening plan before any Production rollout.
