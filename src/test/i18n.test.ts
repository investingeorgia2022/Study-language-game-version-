import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { EN } from "../lib/i18n-en";
import { HE } from "../lib/i18n-he";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
}
const keys = new Set<string>();
for (const f of [...files("src/routes"), ...files("src/components/lv")]) {
  for (const m of readFileSync(f, "utf8").matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) keys.add(m[1]!);
}

describe("interface translations", () => {
  it("every interface string has English and Hebrew", () => {
    expect(keys.size).toBeGreaterThan(300);
    expect([...keys].filter((k) => !EN[k])).toEqual([]);
    expect([...keys].filter((k) => !HE[k])).toEqual([]);
  });
  it("keeps {placeholders} in translations", () => {
    for (const [k, v] of Object.entries(EN)) for (const p of k.match(/\{\w+\}/g) ?? []) expect(v, k).toContain(p);
    for (const [k, v] of Object.entries(HE)) for (const p of k.match(/\{\w+\}/g) ?? []) expect(v, k).toContain(p);
  });
});
