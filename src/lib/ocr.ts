// OCR confidence helpers (client-safe). The score is the AI's own estimate, 0–100.
export type Level = "high" | "medium" | "low";
const LEGACY: Record<string, number> = { high: 90, medium: 70, low: 40 };

/** Turn whatever the model returned ("high", 0.82, "87%", 87) into a 0–100 score. */
export function toScore(v: unknown): number {
  if (typeof v === "string") {
    const known = LEGACY[v.trim().toLowerCase()];
    if (known !== undefined) return known;
    v = Number.parseFloat(v);
  }
  if (typeof v !== "number" || !Number.isFinite(v)) return 50;
  const pct = v > 0 && v <= 1 ? v * 100 : v;
  return Math.max(0, Math.min(100, Math.round(pct)));
}
export function levelOf(score: number): Level {
  return score >= 85 ? "high" : score >= 60 ? "medium" : "low";
}
