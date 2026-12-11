// Localization and domain display helpers for Real-World Language Missions.
import { BookOpen, Briefcase, Compass, MessagesSquare, ShoppingBag } from "lucide-react";
import type { LocalizedText, MissionDomain, MissionUiLang } from "@/lib/missions";

export function lt(text: LocalizedText | undefined, uiLang: string): string {
  if (!text) return "";
  const key = (uiLang === "en" || uiLang === "he" ? uiLang : "ka") as MissionUiLang;
  return text[key] ?? text.en;
}

export const DOMAIN_ICONS: Record<MissionDomain, typeof ShoppingBag> = {
  daily_life: ShoppingBag,
  travel: Compass,
  work: Briefcase,
  study: BookOpen,
  social: MessagesSquare,
};

export const TARGET_LANG_NAME = {
  he: "עברית",
  en: "English",
  ka: "ქართული",
} as const;
