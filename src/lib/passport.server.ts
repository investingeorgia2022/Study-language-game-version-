// Server-side security primitives for Verified Language Passport sharing:
// high-entropy token generation, SHA-256 token hashing, scrypt passcode hashing,
// sliding-window rate limiting, audit logging, and public share resolution.
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { Json } from "@/integrations/supabase/types";
import {
  enforcePassportShareScope,
  sanitizeShareScope,
  type PassportShareScope,
  type SharedPassportSnapshot,
} from "./passport";

export type ShareAccessOutcome =
  | "granted"
  | "denied_passcode"
  | "expired"
  | "revoked"
  | "rate_limited";

export type StoredShareLinkRow = {
  id: string;
  owner_id: string;
  profile_id: string;
  token_hash: string;
  token_prefix: string;
  label: string;
  scope: PassportShareScope;
  passcode_hash: string | null;
  snapshot_payload: SharedPassportSnapshot;
  expires_at: string;
  revoked_at: string | null;
  last_accessed_at: string | null;
  access_count: number;
  created_at: string;
};

export type PublicPassportShareResult =
  | {
      ok: true;
      shareId: string;
      label: string;
      expiresAt: string;
      createdAt: string;
      scope: PassportShareScope;
      snapshot: SharedPassportSnapshot;
    }
  | {
      ok: false;
      error:
        | "invalid_request"
        | "not_found"
        | "expired"
        | "revoked"
        | "passcode_required"
        | "invalid_passcode"
        | "rate_limited"
        | "service_unavailable";
    };

export interface PassportShareStoreAdapter {
  findByTokenHash(tokenHash: string): Promise<StoredShareLinkRow | null>;
  recordAccess(params: {
    shareLinkId: string;
    ownerId: string;
    outcome: ShareAccessOutcome;
    viewerHint: string;
    incrementCount: boolean;
    nowIso: string;
  }): Promise<void>;
}

let storeOverrideForTests: PassportShareStoreAdapter | null = null;

export function setPassportShareStoreOverrideForTests(
  adapter: PassportShareStoreAdapter | null,
) {
  storeOverrideForTests = adapter;
}

export function generateShareToken(): { token: string; tokenHash: string; tokenPrefix: string } {
  const raw = randomBytes(24).toString("base64url");
  const token = `lvp_${raw}`;
  return {
    token,
    tokenHash: hashShareToken(token),
    tokenPrefix: token.slice(0, 12),
  };
}

export function hashShareToken(token: string): string {
  return createHash("sha256").update(token.trim()).digest("hex");
}

export function hashPasscode(passcode: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(passcode.normalize("NFKC"), salt, 32).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPasscode(passcode: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex || expectedHex.length !== 64) return false;
  try {
    const actual = scryptSync(passcode.normalize("NFKC"), salt, 32);
    const expected = Buffer.from(expectedHex, "hex");
    if (actual.length !== expected.length) return false;
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function buildViewerHint(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const ua = request.headers.get("user-agent")?.trim() ?? "";
  const ipHash = fwd
    ? createHash("sha256").update(fwd).digest("hex").slice(0, 10)
    : "direct";
  const uaShort = ua.replace(/[^\w\s./()-]/g, "").slice(0, 64) || "unknown";
  return `${ipHash}:${uaShort}`.slice(0, 120);
}

// ---- Rate limiter ----
// Distributed Redis (REST pipeline) is required for multi-instance / production deployments.
// In-memory rateStore is permitted ONLY when Redis is intentionally unconfigured AND the host is
// explicitly marked single-instance (PASSPORT_RATE_LIMIT_MODE=single_instance) or local dev/test.
// Configured Redis failures (network errors, timeouts, non-2xx responses, malformed payloads) ALWAYS
// fail closed with `service_unavailable` and NEVER fall back silently to process-local memory.
const SHARE_LIMIT_PER_MIN = 25;
const SHARE_TOKEN_GLOBAL_LIMIT_PER_MIN = 45;
const SHARE_TOKEN_FAIL_LIMIT_PER_MIN = 10;
const REDIS_TIMEOUT_MS = 2500;
const rateStore = new Map<string, number[]>();

export type RateLimiterMode =
  | "redis"
  | "single_instance_memory"
  | "misconfigured"
  | "unconfigured";

export type RateLimitDecision =
  | { allowed: true; mode: "redis" | "single_instance_memory" }
  | { allowed: false; reason: "rate_limited" | "service_unavailable" };

export function clearPassportRateLimitsForTests() {
  rateStore.clear();
}

export function resolveRateLimiterMode(): RateLimiterMode {
  const redisUrl = process.env["RATE_LIMIT_REDIS_URL"]?.trim().replace(/\/+$/, "") ?? "";
  const redisToken = process.env["RATE_LIMIT_REDIS_TOKEN"]?.trim() ?? "";

  if ((redisUrl && !redisToken) || (!redisUrl && redisToken)) {
    return "misconfigured";
  }

  if (redisUrl && redisToken) {
    if (!/^https?:\/\/[^/\s]+/i.test(redisUrl)) {
      return "misconfigured";
    }
    return "redis";
  }

  const explicitMode = process.env["PASSPORT_RATE_LIMIT_MODE"]?.trim().toLowerCase() ?? "";
  if (explicitMode) {
    if (explicitMode === "single_instance") return "single_instance_memory";
    return "unconfigured";
  }

  if (process.env["NODE_ENV"] === "production") {
    return "unconfigured";
  }

  if (
    process.env["VITEST"] ||
    process.env["NODE_ENV"] === "test" ||
    process.env["NODE_ENV"] === "development"
  ) {
    return "single_instance_memory";
  }

  return "unconfigured";
}

export function checkShareAccessRateLimit(
  bucketKey: string,
  now = Date.now(),
  limit = SHARE_LIMIT_PER_MIN,
): boolean {
  const cutoff = now - 60_000;
  const hits = (rateStore.get(bucketKey) ?? []).filter((t) => t > cutoff);
  if (hits.length >= limit) {
    rateStore.set(bucketKey, hits);
    return false;
  }
  hits.push(now);
  if (rateStore.size > 4000) {
    const first = rateStore.keys().next().value;
    if (first) rateStore.delete(first);
  }
  rateStore.set(bucketKey, hits);
  return true;
}

function isBucketOverLimitLocal(bucketKey: string, now: number, limit: number): boolean {
  const cutoff = now - 60_000;
  const hits = (rateStore.get(bucketKey) ?? []).filter((t) => t > cutoff);
  if (hits.length !== (rateStore.get(bucketKey)?.length ?? 0)) {
    rateStore.set(bucketKey, hits);
  }
  return hits.length >= limit;
}

type RedisPipelineItem = { result?: unknown; error?: unknown };

async function executeRedisPipeline(
  commands: Array<Array<string | number>>,
): Promise<RedisPipelineItem[] | null> {
  const redisUrl = process.env["RATE_LIMIT_REDIS_URL"]?.trim().replace(/\/+$/, "") ?? "";
  const redisToken = process.env["RATE_LIMIT_REDIS_TOKEN"]?.trim() ?? "";
  if (!redisUrl || !redisToken) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REDIS_TIMEOUT_MS);

  try {
    const res = await fetch(`${redisUrl}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${redisToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(commands),
      signal: controller.signal,
    });
    if (!res.ok) {
      // Never log Redis URL, auth credentials, or share tokens.
      console.warn("Passport share rate limiter rejected request");
      return null;
    }
    const parsed: unknown = await res.json();
    if (!Array.isArray(parsed) || parsed.length !== commands.length) {
      console.warn("Passport share rate limiter returned unexpected payload shape");
      return null;
    }
    for (const item of parsed) {
      if (typeof item !== "object" || item === null) {
        console.warn("Passport share rate limiter returned invalid entry");
        return null;
      }
      if ("error" in item && (item as RedisPipelineItem).error != null) {
        console.warn("Passport share rate limiter reported command error");
        return null;
      }
    }
    return parsed as RedisPipelineItem[];
  } catch {
    console.warn("Passport share rate limiter unavailable");
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function parseRedisInteger(value: unknown, allowNull: boolean): number | null {
  if (value === null && allowNull) return 0;
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value >= 0 ? value : null;
  }
  if (typeof value === "string" && /^\d+$/.test(value)) {
    const n = Number(value);
    return Number.isSafeInteger(n) && n >= 0 ? n : null;
  }
  return null;
}

export async function consumeShareRateLimit(
  bucketKey: string,
  now = Date.now(),
  limit = SHARE_LIMIT_PER_MIN,
): Promise<RateLimitDecision> {
  const mode = resolveRateLimiterMode();
  if (mode === "misconfigured" || mode === "unconfigured") {
    return { allowed: false, reason: "service_unavailable" };
  }

  if (mode === "single_instance_memory") {
    return checkShareAccessRateLimit(bucketKey, now, limit)
      ? { allowed: true, mode }
      : { allowed: false, reason: "rate_limited" };
  }

  const minuteSlot = Math.floor(now / 60_000);
  const key = `lv:pshare:${bucketKey}:${minuteSlot}`;
  const results = await executeRedisPipeline([
    ["INCR", key],
    ["EXPIRE", key, 120],
  ]);
  if (!results) {
    return { allowed: false, reason: "service_unavailable" };
  }
  const count = parseRedisInteger(results[0]?.result, false);
  const expireOk = parseRedisInteger(results[1]?.result, false);
  if (count === null || count < 1 || expireOk === null) {
    console.warn("Passport share rate limiter returned malformed counter");
    return { allowed: false, reason: "service_unavailable" };
  }
  if (count > limit) {
    return { allowed: false, reason: "rate_limited" };
  }
  return { allowed: true, mode: "redis" };
}

async function isBucketOverLimit(
  bucketKey: string,
  now: number,
  limit: number,
): Promise<{ ok: true; limited: boolean } | { ok: false; reason: "service_unavailable" }> {
  const mode = resolveRateLimiterMode();
  if (mode === "misconfigured" || mode === "unconfigured") {
    return { ok: false, reason: "service_unavailable" };
  }
  if (mode === "single_instance_memory") {
    return { ok: true, limited: isBucketOverLimitLocal(bucketKey, now, limit) };
  }
  const minuteSlot = Math.floor(now / 60_000);
  const key = `lv:pshare:${bucketKey}:${minuteSlot}`;
  const results = await executeRedisPipeline([["GET", key]]);
  if (!results) {
    return { ok: false, reason: "service_unavailable" };
  }
  const count = parseRedisInteger(results[0]?.result ?? null, true);
  if (count === null) {
    console.warn("Passport share rate limiter returned malformed failure count");
    return { ok: false, reason: "service_unavailable" };
  }
  return { ok: true, limited: count >= limit };
}

// Backwards-compatible boolean helper; fails closed (false) on any Redis outage or limit exceeded.
export async function checkShareAccessRateLimitAsync(
  bucketKey: string,
  now = Date.now(),
  limit = SHARE_LIMIT_PER_MIN,
): Promise<boolean> {
  const decision = await consumeShareRateLimit(bucketKey, now, limit);
  return decision.allowed;
}

export function isSupabaseAdminConfigured(): boolean {
  return Boolean(
    process.env["SUPABASE_URL"]?.trim() &&
      process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim(),
  );
}

function createSupabaseShareStore(): PassportShareStoreAdapter | null {
  if (storeOverrideForTests) return storeOverrideForTests;
  if (!isSupabaseAdminConfigured()) return null;

  return {
    async findByTokenHash(tokenHash: string): Promise<StoredShareLinkRow | null> {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data, error } = await supabaseAdmin
        .from("passport_share_links")
        .select(
          "id,owner_id,profile_id,token_hash,token_prefix,label,scope,passcode_hash,snapshot_payload,expires_at,revoked_at,last_accessed_at,access_count,created_at",
        )
        .eq("token_hash", tokenHash)
        .maybeSingle();
      if (error) {
        throw new Error("share_lookup_failed");
      }
      if (!data) return null;
      return {
        id: data.id,
        owner_id: data.owner_id,
        profile_id: data.profile_id,
        token_hash: data.token_hash,
        token_prefix: data.token_prefix,
        label: data.label,
        scope: data.scope as unknown as PassportShareScope,
        passcode_hash: data.passcode_hash,
        snapshot_payload: data.snapshot_payload as unknown as SharedPassportSnapshot,
        expires_at: data.expires_at,
        revoked_at: data.revoked_at,
        last_accessed_at: data.last_accessed_at,
        access_count: data.access_count,
        created_at: data.created_at,
      };
    },
    async recordAccess(params) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      // Single atomic SECURITY DEFINER RPC increments access_count in SQL and appends audit log.
      const { error } = await supabaseAdmin.rpc("record_passport_share_access", {
        _share_link_id: params.shareLinkId,
        _owner_id: params.ownerId,
        _outcome: params.outcome,
        _viewer_hint: params.viewerHint,
        _increment_count: params.incrementCount,
        _accessed_at: params.nowIso,
      });
      if (error) {
        throw new Error("share_access_record_failed");
      }
    },
  };
}

export async function resolvePublicPassportShare(params: {
  token: string;
  passcode?: string | undefined;
  clientKey: string;
  viewerHint: string;
  now?: number;
  store?: PassportShareStoreAdapter;
}): Promise<PublicPassportShareResult> {
  const cleanToken = params.token.trim();
  if (!/^lvp_[A-Za-z0-9_-]{20,80}$/.test(cleanToken)) {
    return { ok: false, error: "invalid_request" };
  }

  const now = params.now ?? Date.now();
  const nowIso = new Date(now).toISOString();
  const tokenHash = hashShareToken(cleanToken);

  const ipDecision = await consumeShareRateLimit(
    `${params.clientKey}:${tokenHash.slice(0, 12)}`,
    now,
    SHARE_LIMIT_PER_MIN,
  );
  if (!ipDecision.allowed) {
    return {
      ok: false,
      error: ipDecision.reason === "service_unavailable" ? "service_unavailable" : "rate_limited",
    };
  }

  // IP-independent global token bucket prevents distributed/X-Forwarded-For rotation floods
  const tokenDecision = await consumeShareRateLimit(
    `tok:${tokenHash.slice(0, 16)}`,
    now,
    SHARE_TOKEN_GLOBAL_LIMIT_PER_MIN,
  );
  if (!tokenDecision.allowed) {
    return {
      ok: false,
      error:
        tokenDecision.reason === "service_unavailable" ? "service_unavailable" : "rate_limited",
    };
  }

  const store = params.store ?? createSupabaseShareStore();
  if (!store) {
    return { ok: false, error: "service_unavailable" };
  }

  let row: StoredShareLinkRow | null;
  try {
    row = await store.findByTokenHash(tokenHash);
  } catch {
    console.warn("Passport share lookup unavailable");
    return { ok: false, error: "service_unavailable" };
  }
  if (!row) {
    return { ok: false, error: "not_found" };
  }

  try {
    if (row.revoked_at) {
      await store.recordAccess({
        shareLinkId: row.id,
        ownerId: row.owner_id,
        outcome: "revoked",
        viewerHint: params.viewerHint,
        incrementCount: false,
        nowIso,
      });
      return { ok: false, error: "revoked" };
    }

    const expMs = Date.parse(row.expires_at);
    if (!Number.isFinite(expMs) || expMs <= now) {
      await store.recordAccess({
        shareLinkId: row.id,
        ownerId: row.owner_id,
        outcome: "expired",
        viewerHint: params.viewerHint,
        incrementCount: false,
        nowIso,
      });
      return { ok: false, error: "expired" };
    }

    if (row.passcode_hash) {
      const failBucket = `fail:${tokenHash.slice(0, 16)}`;
      const failStatus = await isBucketOverLimit(failBucket, now, SHARE_TOKEN_FAIL_LIMIT_PER_MIN);
      if (!failStatus.ok) {
        return { ok: false, error: "service_unavailable" };
      }
      if (failStatus.limited) {
        await store.recordAccess({
          shareLinkId: row.id,
          ownerId: row.owner_id,
          outcome: "rate_limited",
          viewerHint: params.viewerHint,
          incrementCount: false,
          nowIso,
        });
        return { ok: false, error: "rate_limited" };
      }
      const provided = params.passcode?.trim() ?? "";
      if (!provided) {
        return { ok: false, error: "passcode_required" };
      }
      if (!verifyPasscode(provided, row.passcode_hash)) {
        const failInc = await consumeShareRateLimit(
          failBucket,
          now,
          SHARE_TOKEN_FAIL_LIMIT_PER_MIN,
        );
        if (!failInc.allowed && failInc.reason === "service_unavailable") {
          return { ok: false, error: "service_unavailable" };
        }
        await store.recordAccess({
          shareLinkId: row.id,
          ownerId: row.owner_id,
          outcome: "denied_passcode",
          viewerHint: params.viewerHint,
          incrementCount: false,
          nowIso,
        });
        return { ok: false, error: "invalid_passcode" };
      }
    }

    await store.recordAccess({
      shareLinkId: row.id,
      ownerId: row.owner_id,
      outcome: "granted",
      viewerHint: params.viewerHint,
      incrementCount: true,
      nowIso,
    });
  } catch {
    console.warn("Passport share access recording unavailable");
    return { ok: false, error: "service_unavailable" };
  }

  // Re-enforce allowlisted scope & sanitization on read; never include owner_id, profile_id, token_hash, or passcode_hash
  const cleanScope = sanitizeShareScope(row.scope);
  const safeSnapshot = enforcePassportShareScope(row.snapshot_payload, cleanScope);

  return {
    ok: true,
    shareId: row.id,
    label: row.label,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    scope: cleanScope,
    snapshot: safeSnapshot,
  };
}

export function shareRowToJsonSnapshot(snapshot: SharedPassportSnapshot): Json {
  return snapshot as unknown as Json;
}
