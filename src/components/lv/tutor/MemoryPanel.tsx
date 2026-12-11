// Transparent, user-controlled Learning Memory panel for the AI Tutor.
// Clearly separates Profile & Settings from Learning Memory & Inferred Observations,
// and supports inspect, add, edit, pause/resume (global + per item), and delete.
import { useState } from "react";
import {
  Brain,
  Check,
  Clock,
  Edit3,
  PauseCircle,
  PlayCircle,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useT } from "@/lib/i18n";
import { GOAL_LABEL_KEY, SELF_LEVEL_LABEL_KEY, type ProfileIntelligencePrefs } from "@/lib/intelligence";
import type { Lang } from "@/lib/text";
import {
  CORRECTION_PREF_LABEL,
  MEMORY_CATEGORY_LABEL,
  MEMORY_ORIGIN_LABEL,
  type CefrLevel,
  type TutorMemoryCategory,
  type TutorMemoryItem,
  type TutorPreferences,
} from "@/lib/tutor";
import { cn } from "@/lib/utils";

const CATEGORIES: TutorMemoryCategory[] = [
  "goal",
  "topic",
  "vocab_pattern",
  "grammar_pattern",
  "session_note",
];

type MemoryPanelProps = {
  targetLang: Lang;
  level: CefrLevel;
  prefs: TutorPreferences;
  intelPrefs: ProfileIntelligencePrefs;
  memories: TutorMemoryItem[];
  onToggleGlobalPause: (paused: boolean) => void;
  onAddMemory: (input: { category: TutorMemoryCategory; content: string; reason: string }) => void;
  onUpdateMemory: (
    id: string,
    patch: Partial<Pick<TutorMemoryItem, "content" | "reason" | "category" | "paused">>,
  ) => void;
  onDeleteMemory: (id: string) => void;
  onClearAllMemories: () => void;
};

const LANG_LABEL: Record<Lang, string> = {
  he: "עברית",
  en: "English",
  ka: "ქართული",
};

function formatExpiry(ts: number): string {
  try {
    return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

export function MemoryPanel({
  targetLang,
  level,
  prefs,
  intelPrefs,
  memories,
  onToggleGlobalPause,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
  onClearAllMemories,
}: MemoryPanelProps) {
  const t = useT();
  const [adding, setAdding] = useState(false);
  const [newCategory, setNewCategory] = useState<TutorMemoryCategory>("goal");
  const [newContent, setNewContent] = useState("");
  const [newReason, setNewReason] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCategory, setEditCategory] = useState<TutorMemoryCategory>("goal");
  const [editContent, setEditContent] = useState("");
  const [editReason, setEditReason] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  const langMemories = memories.filter((m) => m.targetLang === targetLang);
  const otherLangCount = memories.length - langMemories.length;

  const submitNew = () => {
    const clean = newContent.trim();
    if (!clean) return;
    onAddMemory({
      category: newCategory,
      content: clean,
      reason: newReason.trim() || t("დამატებულია მოსწავლის მიერ"),
    });
    setNewContent("");
    setNewReason("");
    setAdding(false);
  };

  const beginEdit = (m: TutorMemoryItem) => {
    setEditingId(m.id);
    setEditCategory(m.category);
    setEditContent(m.content);
    setEditReason(m.reason);
  };

  const saveEdit = (id: string) => {
    const clean = editContent.trim();
    if (!clean) return;
    onUpdateMemory(id, {
      category: editCategory,
      content: clean,
      reason: editReason.trim() || t("განახლებულია მოსწავლის მიერ"),
    });
    setEditingId(null);
  };

  return (
    <aside
      aria-label={t("სასწავლო მეხსიერება")}
      className="space-y-4 rounded-3xl luxury-card p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-foreground">
            <Brain className="h-4.5 w-4.5 text-primary" />
            <span>{t("სასწავლო მეხსიერება")}</span>
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {t("მხოლოდ ის სასწავლო ფაქტები, რაც მასწავლებელს ეხმარება. შეგიძლია დააპაუზო, შეცვალო ან წაშალო ნებისმიერ დროს.")}
          </p>
        </div>
      </div>

      {/* Global pause control */}
      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border/70 bg-background-alt/70 px-3.5 py-2.5">
        <span className="min-w-0">
          <span className="block text-xs font-semibold text-foreground">
            {prefs.memoryPaused ? t("მეხსიერება დაპაუზებულია") : t("მეხსიერება აქტიურია")}
          </span>
          <span className="block text-[11px] text-muted-foreground">
            {prefs.memoryPaused
              ? t("დაპაუზებული მეხსიერება AI-ს არ ეგზავნება.")
              : t("მხოლოდ აქტიური სასწავლო ჩანაწერები გამოიყენება.")}
          </span>
        </span>
        <Switch
          aria-label={t("მეხსიერების გამოყენება")}
          checked={!prefs.memoryPaused}
          onCheckedChange={(active) => onToggleGlobalPause(!active)}
        />
      </label>

      {/* Section 1: Explicit Profile & Settings (clearly separate from inferred observations) */}
      <section className="rounded-2xl border border-border/60 bg-card/60 p-3">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5 text-primary" />
          <span>{t("პროფილი და პარამეტრები")}</span>
        </h3>
        <dl className="mt-2 space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted-foreground">{t("სასწავლო ენა")}</dt>
            <dd className="font-medium text-foreground">{LANG_LABEL[targetLang]}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted-foreground">{t("არჩეული დონე")}</dt>
            <dd className="font-medium text-foreground">{level}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted-foreground">{t("თვითშეფასება")}</dt>
            <dd className="font-medium text-foreground">
              {t(SELF_LEVEL_LABEL_KEY[intelPrefs.selfReportedLevel])}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted-foreground">{t("მიზანი")}</dt>
            <dd className="font-medium text-foreground">
              {t(GOAL_LABEL_KEY[intelPrefs.learningGoal])}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted-foreground">{t("შესწორების სტილი")}</dt>
            <dd className="font-medium text-foreground">
              {t(CORRECTION_PREF_LABEL[prefs.correctionPref])}
            </dd>
          </div>
        </dl>
      </section>

      {/* Section 2: Learning Memory & Observations */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("შენახული ჩანაწერები")} ({langMemories.length})
          </h3>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 rounded-full px-2.5 text-xs"
            onClick={() => setAdding((v) => !v)}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t("დამატება")}</span>
          </Button>
        </div>

        {adding && (
          <div className="space-y-2 rounded-2xl border border-primary/30 bg-primary/5 p-3">
            <div className="flex flex-wrap gap-1">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewCategory(c)}
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors",
                    newCategory === c
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border/70 bg-background text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t(MEMORY_CATEGORY_LABEL[c])}
                </button>
              ))}
            </div>
            <Input
              dir="auto"
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder={t("რა დაიმახსოვროს მასწავლებელმა? (მაგ: ვვარჯიშობ კაფეს დიალოგებს)")}
              className="h-8 text-xs"
            />
            <Input
              dir="auto"
              value={newReason}
              onChange={(e) => setNewReason(e.target.value)}
              placeholder={t("რატომ არის მნიშვნელოვანი? (არასავალდებულო)")}
              className="h-8 text-xs"
            />
            <div className="flex justify-end gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setAdding(false)}
              >
                {t("გაუქმება")}
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-7 rounded-full bg-gold px-3 text-xs"
                disabled={!newContent.trim()}
                onClick={submitNew}
              >
                {t("შენახვა")}
              </Button>
            </div>
          </div>
        )}

        {langMemories.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border/70 p-3 text-xs leading-relaxed text-muted-foreground">
            {t("ამ ენისთვის ჯერ არაფერია დამახსოვრებული. სესიის ბოლოს შეგიძლია აირჩიო სასარგებლო დაკვირვებები ან თავად დაამატო მიზანი.")}
          </p>
        ) : (
          <ul className="space-y-2">
            {langMemories.map((m) => (
              <li
                key={m.id}
                data-testid={`memory-item-${m.id}`}
                className={cn(
                  "rounded-2xl border p-3 text-xs transition-opacity",
                  m.paused
                    ? "border-border/50 bg-muted/30 opacity-70"
                    : "border-border/70 bg-background-alt/70",
                )}
              >
                {editingId === m.id ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-1">
                      {CATEGORIES.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setEditCategory(c)}
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors",
                            editCategory === c
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border/70 bg-background text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {t(MEMORY_CATEGORY_LABEL[c])}
                        </button>
                      ))}
                    </div>
                    <Input
                      dir="auto"
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      aria-label={t("მეხსიერების ტექსტი")}
                      className="h-8 text-xs"
                    />
                    <Input
                      dir="auto"
                      value={editReason}
                      onChange={(e) => setEditReason(e.target.value)}
                      aria-label={t("მიზეზი")}
                      className="h-8 text-xs"
                    />
                    <div className="flex justify-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        aria-label={t("გაუქმება")}
                        onClick={() => setEditingId(null)}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        className="h-7 w-7 bg-gold"
                        aria-label={t("შენახვა")}
                        onClick={() => saveEdit(m.id)}
                      >
                        <Check className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="rounded-md border border-primary/25 bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                          {t(MEMORY_CATEGORY_LABEL[m.category])}
                        </span>
                        <span className="rounded-md border border-border/60 bg-card px-1.5 py-0.5 text-[10px] text-muted-foreground">
                          {t(MEMORY_ORIGIN_LABEL[m.origin])}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          aria-label={m.paused ? t("გაგრძელება") : t("დაპაუზება")}
                          title={m.paused ? t("გაგრძელება") : t("დაპაუზება")}
                          onClick={() => onUpdateMemory(m.id, { paused: !m.paused })}
                          className="rounded-md p-1 text-muted-foreground transition-colors hover:text-primary"
                        >
                          {m.paused ? (
                            <PlayCircle className="h-3.5 w-3.5" />
                          ) : (
                            <PauseCircle className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          aria-label={t("რედაქტირება")}
                          title={t("რედაქტირება")}
                          onClick={() => beginEdit(m)}
                          className="rounded-md p-1 text-muted-foreground transition-colors hover:text-primary"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={t("წაშლა")}
                          title={t("წაშლა")}
                          onClick={() => onDeleteMemory(m.id)}
                          className="rounded-md p-1 text-muted-foreground transition-colors hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p dir="auto" className="mt-1.5 font-medium leading-snug text-foreground">
                      {m.content}
                    </p>
                    <p dir="auto" className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                      <span className="font-medium">{t("რატომ")}:</span> {m.reason}
                    </p>
                    {m.expiresAt !== null && (
                      <p className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        <span>
                          {t("ავტო-ვადა")}: {formatExpiry(m.expiresAt)}
                        </span>
                      </p>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
        )}

        {otherLangCount > 0 && (
          <p className="text-[11px] text-muted-foreground">
            {t("სხვა ენების ჩანაწერები")}: {otherLangCount}
          </p>
        )}

        {memories.length > 0 && (
          <div className="pt-1">
            {confirmClear ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs">
                <span className="text-destructive">{t("წაიშალოს ყველა მეხსიერება?")}</span>
                <div className="flex gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-xs"
                    onClick={() => setConfirmClear(false)}
                  >
                    {t("არა")}
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    className="h-6 px-2 text-xs"
                    onClick={() => {
                      setConfirmClear(false);
                      onClearAllMemories();
                    }}
                  >
                    {t("დიახ, წაშალე")}
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 w-full justify-center text-xs text-muted-foreground hover:text-destructive"
                onClick={() => setConfirmClear(true)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{t("მეხსიერების გასუფთავება")}</span>
              </Button>
            )}
          </div>
        )}
      </section>
    </aside>
  );
}
