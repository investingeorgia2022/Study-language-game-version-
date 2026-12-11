# Final Security Review Report — `exchange_minor_lock()` Hardening (0014)

> **Scope & Status Note:** The prior `08_final_security_review_report.md` artifact was not present in the imported repository snapshot. This report documents the finalized `public.exchange_minor_lock()` implementation in `0014`, the updated read-only logic checks in `03_supplemental_security_verify.sql`, static preservation checks, and exact file checksums/sizes. **No SQL was executed and no connection to Supabase was made; live database verification remains pending.**

---

## 1. Change Summary (`public.exchange_minor_lock()`)

Updated `public.exchange_minor_lock()` in `supabase/migrations/20260101001400_security_hardening.sql`:

1. **Removed Forced Revert (`IF OLD.is_minor AND NOT NEW.is_minor THEN NEW.is_minor := true; END IF;`)**:
   - The forced `true -> false` override has been completely removed.
   - `service_role`, `postgres`, and `supabase_admin` can now update `is_minor` in **both directions** (`false -> true` and `true -> false`) whenever the role and JWT claim checks pass.
2. **Explicit Privileged Role Allowlist**:
   - Only `current_user IN ('service_role', 'postgres', 'supabase_admin')` may proceed to JWT claim validation.
   - `authenticated`, `anon`, and any other unallowlisted database role fail closed immediately with `RAISE EXCEPTION 'is_minor_immutable'` in both directions.
3. **Fail-Closed JWT Claim Parsing & Conflict Checks**:
   - Reads both `current_setting('request.jwt.claims', true)` and `current_setting('request.jwt.claim.role', true)` (treating `NULL` or whitespace-only strings as unset).
   - When `request.jwt.claims` is present:
     - Parses as both `json` and `jsonb` inside a `BEGIN ... EXCEPTION WHEN OTHERS` block; invalid/corrupted JSON fails closed (`is_minor_immutable`).
     - Requires `jsonb_typeof(v_claims) = 'object'`; non-object payloads (`null`, arrays, primitives) fail closed.
     - Counts exact `'role'` keys via `json_each(v_claims_json)`; missing (`0`) or duplicate (`> 1`) `'role'` keys fail closed.
     - Requires `jsonb_typeof(v_claims -> 'role') = 'string'` and non-empty `v_claims ->> 'role'`.
     - If `request.jwt.claim.role` is also set and differs from `v_claims ->> 'role'`, fails closed as a conflicting claim state.
   - Enforces that if any JWT role claim is active (`v_effective_role IS NOT NULL`), it must strictly equal `'service_role'`. Any `'authenticated'`, `'anon'`, whitespace-padded, or unexpected role fails closed — including when `current_user` is `'postgres'` or `'supabase_admin'` inside a `SECURITY DEFINER` call.

---

## 2. Four-Case Logic Verification (Static Trace)

| Case | Outcome | Execution Path |
| --- | --- | --- |
| `service_role` (`false -> true`) | **Allowed (`NEW.is_minor = true`)** | `NEW.is_minor IS NOT DISTINCT FROM OLD.is_minor` is false → `current_user` is `'service_role'` (allowlisted) → JWT claims are absent or unambiguously `'service_role'` → `RETURN NEW;` |
| `service_role` (`true -> false`) | **Allowed (`NEW.is_minor = false`)** | `NEW.is_minor IS NOT DISTINCT FROM OLD.is_minor` is false → `current_user` is `'service_role'` (allowlisted) → JWT claims are absent or unambiguously `'service_role'` → no forced revert → `RETURN NEW;` |
| `authenticated` (both `false -> true` & `true -> false`) | **Blocked (`is_minor_immutable`)** | Direct: `current_user = 'authenticated'` fails allowlist check. Via `SECURITY DEFINER`: active JWT role `'authenticated' <> 'service_role'` fails closed. Column `UPDATE` grant on `exchange_profiles` also excludes `is_minor`. |
| `anon` (both `false -> true` & `true -> false`) | **Blocked (`is_minor_immutable`)** | Direct: `current_user = 'anon'` fails allowlist check. Via `SECURITY DEFINER`: active JWT role `'anon' <> 'service_role'` fails closed. `PUBLIC`/`anon` also lack table/column `UPDATE` privileges. |

*(Same bidirectional allowance applies to `postgres` and `supabase_admin` when JWT claims are absent or unambiguously `'service_role'`; any invalid JSON, malformed payload, missing/duplicate `role`, or conflicting JWT claims fail closed with `is_minor_immutable`.)*

---

## 3. Static Preservation Checks (Trigger, OID, Grants, `search_path`)

- **Trigger**: `CREATE TRIGGER exchange_minor_lock BEFORE UPDATE ON public.exchange_profiles FOR EACH ROW EXECUTE FUNCTION public.exchange_minor_lock();` (in `20260101000000_exchange_module.sql`) is untouched and remains bound.
- **Function OID**: `CREATE OR REPLACE FUNCTION public.exchange_minor_lock() RETURNS trigger` preserves the existing `pg_proc.oid` and `pg_trigger.tgfoid` binding.
- **Grants**: `REVOKE EXECUTE ON FUNCTION public.exchange_minor_lock() FROM PUBLIC, anon, authenticated;` is preserved immediately after the function definition.
- **`search_path`**: `LANGUAGE plpgsql SET search_path = public, pg_temp` is preserved unchanged.
- **Untouched Scope**: Migrations `0000`–`0013` and `src/**` were not modified.

---

## 4. Verification Script Update (`03_supplemental_security_verify.sql`)

Updated read-only Section **10** in `supabase/verification/03_supplemental_security_verify.sql` to verify logic rather than raw substring presence:
- Strips SQL comments (`--` and `/* ... */`) and normalizes whitespace in `pg_proc.prosrc` (`norm_src`).
- Verifies `no_forced_minor_revert`: confirms zero assignments to `NEW.is_minor` and absence of `OLD.is_minor AND NOT NEW.is_minor`.
- Verifies `has_valid_fail_closed_logic`: validates the exact control-flow statements and execution order (`IS NOT DISTINCT FROM` early exit → `current_user NOT IN ('service_role', 'postgres', 'supabase_admin')` → `EXCEPTION WHEN OTHERS` JSON parse → object/key-count/string/empty checks → `request.jwt.claim.role` conflict check → `v_effective_role <> 'service_role'` gate → final `RETURN NEW; END`).
- Verifies `has_valid_trigger_binding`: checks `t.tgfoid = p.oid`, `t.tgenabled = 'O'`, and `pg_trigger.tgtype` bitmask (`FOR EACH ROW`, `BEFORE`, `UPDATE`).
- Verifies `has_safe_function_grants` and `has_safe_column_privileges` (`anon` and `authenticated` cannot `UPDATE` `exchange_profiles.is_minor`; `service_role` can).

---

## 5. Artifact Checksums (SHA-256) & Exact Byte Sizes

| File | Exact Size (bytes) | SHA-256 |
| --- | ---: | --- |
| `supabase/migrations/20260101001400_security_hardening.sql` | `16191` | `9af848a6dd650cf76c4a723b3d51936fc0831f4163fb2e1a71753436ff1bf681` |
| `supabase/verification/03_supplemental_security_verify.sql` | `19167` | `b566aff10cf26abb36b65bce7ca4f74e590a9162d4889e0989ef2fa653179e9b` |
