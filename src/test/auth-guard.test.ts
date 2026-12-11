import { describe, expect, it } from "vitest";
import { inspectBrowserSupabaseKey, safePath } from "@/lib/auth";
import {
  createMockSupabaseClient,
  isSecretSupabaseKey,
  validateSupabaseClientConfig,
} from "@/integrations/supabase/client";

function makeUnsignedJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" }),
  ).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.signature`;
}

describe("Browser Supabase key safeguard and auth redirect path validation", () => {
  it("flags sb_secret_ keys and service_role JWTs as invalid for browser use without returning key material", () => {
    const secretRes = inspectBrowserSupabaseKey("sb_secret_example_not_real");
    expect(secretRes).toEqual({ valid: false, kind: "sb_secret" });

    const serviceJwtRes = inspectBrowserSupabaseKey(
      makeUnsignedJwt({ role: "service_role", iss: "supabase" }),
    );
    expect(serviceJwtRes).toEqual({ valid: false, kind: "service_role" });

    const adminJwtRes = inspectBrowserSupabaseKey(
      makeUnsignedJwt({ role: "supabase_admin", iss: "supabase" }),
    );
    expect(adminJwtRes).toEqual({ valid: false, kind: "service_role" });
  });

  it("allows sb_publishable_ keys, anon JWTs, and unconfigured environments", () => {
    expect(inspectBrowserSupabaseKey("sb_publishable_example_public")).toEqual({
      valid: true,
      kind: "publishable",
    });

    expect(
      inspectBrowserSupabaseKey(
        makeUnsignedJwt({ role: "anon", iss: "supabase" }),
      ),
    ).toEqual({ valid: true, kind: "anon" });

    expect(inspectBrowserSupabaseKey("")).toEqual({
      valid: true,
      kind: "unconfigured",
    });
    expect(inspectBrowserSupabaseKey(undefined)).toEqual({
      valid: true,
      kind: "unconfigured",
    });
  });

  it("prevents /auth redirect loops and unsafe external paths in safePath", () => {
    expect(safePath("/exchange")).toBe("/exchange");
    expect(safePath("/lesson?id=1")).toBe("/lesson?id=1");
    expect(safePath("/auth")).toBe("/exchange");
    expect(safePath("/auth?code=123")).toBe("/exchange");
    expect(safePath("/auth/callback")).toBe("/exchange");
    expect(safePath("//evil.example")).toBe("/exchange");
    expect(safePath("https://evil.example")).toBe("/exchange");
  });
});

describe("Supabase client mock completeness and production validation", () => {
  it("implements all required auth methods on createMockSupabaseClient and fails signInWithOAuth cleanly", async () => {
    const client = createMockSupabaseClient();

    expect(typeof client.auth.signInWithOAuth).toBe("function");
    expect(typeof client.auth.signInWithPassword).toBe("function");
    expect(typeof client.auth.signUp).toBe("function");
    expect(typeof client.auth.resetPasswordForEmail).toBe("function");
    expect(typeof client.auth.updateUser).toBe("function");
    expect(typeof client.auth.setSession).toBe("function");
    expect(typeof client.auth.getUser).toBe("function");
    expect(typeof client.auth.getSession).toBe("function");
    expect(typeof client.auth.onAuthStateChange).toBe("function");
    expect(typeof client.auth.signOut).toBe("function");

    const oauthRes = await client.auth.signInWithOAuth({ provider: "google" });
    expect(oauthRes.data.url).toBeNull();
    expect(oauthRes.error).not.toBeNull();
    expect(oauthRes.error?.message).toContain("Supabase is not configured");

    const pwdRes = await client.auth.signInWithPassword({
      email: "user@example.com",
      password: "password123",
    });
    expect(pwdRes.data.session).toBeNull();
    expect(pwdRes.error).not.toBeNull();

    const signOutRes = await client.auth.signOut();
    expect(signOutRes.error).toBeNull();
  });

  it("throws a safe configuration error in production instead of falling back to mock", () => {
    expect(() =>
      validateSupabaseClientConfig({
        supabaseUrl: undefined,
        supabaseKey: undefined,
        isProduction: true,
        isBrowser: true,
      }),
    ).toThrow(/VITE_SUPABASE_URL.*VITE_SUPABASE_PUBLISHABLE_KEY/);

    expect(
      validateSupabaseClientConfig({
        supabaseUrl: undefined,
        supabaseKey: undefined,
        isProduction: false,
        isBrowser: true,
      }),
    ).toBe("mock");
  });

  it("rejects sb_secret_ and service_role keys in browser configuration", () => {
    expect(isSecretSupabaseKey("sb_secret_example_key")).toBe(true);
    expect(
      isSecretSupabaseKey(makeUnsignedJwt({ role: "service_role" })),
    ).toBe(true);
    expect(isSecretSupabaseKey("sb_publishable_example_key")).toBe(false);

    expect(() =>
      validateSupabaseClientConfig({
        supabaseUrl: "https://example.supabase.co",
        supabaseKey: "sb_secret_example_key",
        isProduction: true,
        isBrowser: true,
      }),
    ).toThrow(/forbidden in browser code/);

    expect(
      validateSupabaseClientConfig({
        supabaseUrl: "https://example.supabase.co",
        supabaseKey: "sb_publishable_example_key",
        isProduction: true,
        isBrowser: true,
      }),
    ).toBe("configured");
  });
});
