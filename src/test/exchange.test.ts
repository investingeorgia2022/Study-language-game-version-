import { describe, expect, it } from "vitest";
import { activeLang, MESSAGES_POLL_MS, mirrored, reconnectDelay, sessionPhase, SESSION_MS, wordDiff } from "@/lib/exchange";
import { applyXp } from "@/lib/progress";

describe("exchange session", () => {
  const start = new Date("2026-01-01T10:00:00Z").getTime();
  it("first 10 minutes are the first language, next 10 the second", () => {
    expect(sessionPhase(new Date(start).toISOString(), start + 9 * 60_000).half).toBe(0);
    expect(sessionPhase(new Date(start).toISOString(), start + 11 * 60_000).half).toBe(1);
    expect(activeLang(1, "ka", "en")).toBe("en");
  });
  it("ends after 20 minutes", () => {
    expect(SESSION_MS).toBe(20 * 60_000);
    expect(sessionPhase(new Date(start).toISOString(), start + 20 * 60_000).state).toBe("done");
  });
  it("matches only mirrored languages", () => {
    expect(mirrored({ native_language: "ka", target_language: "en" }, { native_language: "en", target_language: "ka" })).toBe(true);
    expect(mirrored({ native_language: "ka", target_language: "en" }, { native_language: "he", target_language: "ka" })).toBe(false);
  });
  it("a finished session gives 30 XP and a correction 5 XP", () => {
    const s = applyXp({ xp: 0, days: {}, badges: [] }, "exchange", 30).next;
    expect(s.xp).toBe(30);
    expect(applyXp(s, "correct", 5).next.xp).toBe(35);
  });
});

describe("correction diff", () => {
  it("marks removed and added words", () => {
    const d = wordDiff("I goed home", "I went home");
    expect(d.filter((p) => p.kind === "del").map((p) => p.text.trim())).toEqual(["goed"]);
    expect(d.filter((p) => p.kind === "add").map((p) => p.text.trim())).toEqual(["went"]);
  });
});

describe("chat sync", () => {
  it("an open chat re-reads messages every 2.5–3 seconds", () => {
    expect(MESSAGES_POLL_MS).toBeGreaterThanOrEqual(2500);
    expect(MESSAGES_POLL_MS).toBeLessThanOrEqual(3000);
  });
  it("reconnects after 1s, then doubles, never waiting more than 30s", () => {
    expect([0, 1, 2, 3].map(reconnectDelay)).toEqual([1000, 2000, 4000, 8000]);
    expect(reconnectDelay(20)).toBe(30_000);
  });
});
