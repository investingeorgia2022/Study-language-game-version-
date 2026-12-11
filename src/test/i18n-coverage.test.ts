import { describe, expect, it } from "vitest";
import { EN } from "@/lib/i18n-en";
import { HE } from "@/lib/i18n-he";
import { ACTIVITY_LABEL, BADGES, GOALS } from "@/lib/progress";
import { MISSIONS } from "@/lib/missions";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

function interfaceKeys(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return interfaceKeys(path);
    if (!/\.tsx?$/.test(entry.name)) return [];
    const source = readFileSync(path, "utf8");
    return [...source.matchAll(/\bt\(\s*"([^"\n]+)"/g)].flatMap((match) => match[1] && /[\u10a0-\u10ff]/.test(match[1]) ? [match[1]] : []);
  });
}

const texts = [
  ...GOALS.map((g) => g.label),
  ...BADGES.flatMap((b) => [b.label, b.hint]),
  ...Object.values(ACTIVITY_LABEL),
  ...MISSIONS.flatMap((m) => [m.title, m.text]),
  ...interfaceKeys("src/routes"),
  ...interfaceKeys("src/components/lv"),
].filter((k) => /[\u10a0-\u10ff]/.test(k));

describe.each([["en", EN], ["he", HE]] as const)("%s dictionary", (_n, dict) => {
  it("has no code fragments as keys", () => {
    expect(Object.keys(dict).filter((k) => k.includes("\n"))).toEqual([]);
  });
  it("translates goals, badges, activities and missions", () => {
    expect(texts.filter((k) => !(k in dict))).toEqual([]);
    expect(texts.filter((k) => !dict[k]?.trim() || /[\u10a0-\u10ff]/.test(dict[k] ?? ""))).toEqual([]);
  });
});
