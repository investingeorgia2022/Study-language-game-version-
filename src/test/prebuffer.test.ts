import { describe, expect, it } from "vitest";
import { getResult, whenReady } from "@/lib/translation-service";

describe("prebuffer", () => {
  it("resolves immediately when words are in the built-in dictionary or AI is off", async () => {
    await whenReady([{ text: "zzqx", src: "en" }], () => "ka", "", false, 50);
    expect(getResult("zzqx", "en", "ka")?.status).toBe("unavailable");
  });
});
