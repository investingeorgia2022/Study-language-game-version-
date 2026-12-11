// Shared presentation component for Verified Language Passport.
// Used identically for Owner Portfolio View, Exact Recipient Preview, and Public Shared Portfolio.
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  Award,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  FileText,
  Filter,
  Flag,
  HelpCircle,
  Info,
  MessageSquareQuote,
  Scale,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Dropdown } from "@/components/lv/Dropdown";
import { Button } from "@/components/ui/button";
import { BAND_LABEL_KEY, CONFIDENCE_LABEL_KEY, SELF_LEVEL_LABEL_KEY, SKILL_LABEL_KEY, SKILL_SHORT_KEY, type ConfidenceLevel, type SkillBand, type SkillDimension } from "@/lib/intelligence";
import { useT, useUiLang, type T } from "@/lib/i18n";
import {
  ASSISTANCE_LABEL_KEY,
  CATEGORY_LABEL_KEY,
  CLAIM_ORIGIN_LABEL_KEY,
  type AssistanceLevel,
  type LanguageCapabilitySection,
  type PassportAppealRecord,
  type PassportEvidenceCategory,
  type PassportEvidenceItem,
  type SharedPassportSnapshot,
} from "@/lib/passport";
import type { Lang } from "@/lib/text";
import { cn } from "@/lib/utils";

const TARGET_LANG_NAMES: Record<Lang, string> = {
  he: "עברית (ებრაული)",
  en: "English (ინგლისური)",
  ka: "ქართული",
};

function formatDate(ts: number | null, uiLang: string, t: T): string {
  if (!ts) return t("ჯერ არ შეფასებულა");
  const locale = uiLang === "he" ? "he-IL" : uiLang === "en" ? "en-US" : "ka-GE";
  try {
    return new Intl.DateTimeFormat(locale, {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(ts);
  } catch {
    return new Date(ts).toISOString().slice(0, 10);
  }
}

function bandBadgeClass(band: SkillBand): string {
  switch (band) {
    case "proficient":
      return "border-verified/40 bg-verified/15 text-verified print:border-emerald-700 print:bg-emerald-50 print:text-emerald-900";
    case "functional":
      return "border-primary/40 bg-primary/15 text-primary print:border-amber-700 print:bg-amber-50 print:text-amber-900";
    case "developing":
      return "border-amber-500/40 bg-amber-500/15 text-amber-300 print:border-amber-600 print:bg-amber-50 print:text-amber-800";
    case "foundational":
      return "border-border bg-secondary text-foreground print:border-neutral-400 print:bg-neutral-100 print:text-neutral-900";
    case "insufficient_evidence":
    default:
      return "border-border/80 bg-secondary/60 text-muted-foreground print:border-neutral-300 print:bg-neutral-50 print:text-neutral-600";
  }
}

function assistanceClass(level: AssistanceLevel): string {
  switch (level) {
    case "independent":
      return "border-verified/35 bg-verified/10 text-verified print:border-emerald-700 print:text-emerald-900";
    case "hints":
      return "border-amber-500/35 bg-amber-500/10 text-amber-300 print:border-amber-700 print:text-amber-900";
    case "ai_assisted":
      return "border-ai/35 bg-ai/10 text-ai print:border-blue-700 print:text-blue-900";
    case "peer_assisted":
      return "border-primary/35 bg-primary/10 text-primary print:border-neutral-500 print:text-neutral-900";
  }
}

function confidenceLabelClass(confidence: ConfidenceLevel): string {
  switch (confidence) {
    case "high":
      return "text-verified print:text-emerald-800";
    case "moderate":
      return "text-primary print:text-amber-900";
    case "low":
      return "text-muted-foreground print:text-neutral-700";
    case "none":
    default:
      return "text-subtle print:text-neutral-500";
  }
}

function renderSourceLink(route: string, label: string) {
  switch (route) {
    case "/vocabulary":
      return (
        <Link to="/vocabulary" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline print:hidden">
          <span>{label}</span>
          <ExternalLink className="h-3 w-3" />
        </Link>
      );
    case "/practice":
      return (
        <Link to="/practice" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline print:hidden">
          <span>{label}</span>
          <ExternalLink className="h-3 w-3" />
        </Link>
      );
    case "/read":
      return (
        <Link to="/read" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline print:hidden">
          <span>{label}</span>
          <ExternalLink className="h-3 w-3" />
        </Link>
      );
    case "/lesson":
      return (
        <Link to="/lesson" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline print:hidden">
          <span>{label}</span>
          <ExternalLink className="h-3 w-3" />
        </Link>
      );
    case "/write":
      return (
        <Link to="/write" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline print:hidden">
          <span>{label}</span>
          <ExternalLink className="h-3 w-3" />
        </Link>
      );
    case "/coach":
      return (
        <Link to="/coach" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline print:hidden">
          <span>{label}</span>
          <ExternalLink className="h-3 w-3" />
        </Link>
      );
    case "/walk":
      return (
        <Link to="/walk" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline print:hidden">
          <span>{label}</span>
          <ExternalLink className="h-3 w-3" />
        </Link>
      );
    case "/teacher":
      return (
        <Link to="/teacher" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline print:hidden">
          <span>{label}</span>
          <ExternalLink className="h-3 w-3" />
        </Link>
      );
    case "/exchange":
      return (
        <Link to="/exchange" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline print:hidden">
          <span>{label}</span>
          <ExternalLink className="h-3 w-3" />
        </Link>
      );
    case "/missions":
      return (
        <Link to="/missions" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline print:hidden">
          <span>{label}</span>
          <ExternalLink className="h-3 w-3" />
        </Link>
      );
    case "/intelligence":
      return (
        <Link to="/intelligence" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline print:hidden">
          <span>{label}</span>
          <ExternalLink className="h-3 w-3" />
        </Link>
      );
    default:
      return null;
  }
}

export function PassportPortfolioView({
  snapshot,
  isOwner = false,
  isRecipientPreview = false,
  appealsBySourceKey,
  selectedSampleIds,
  onOpenAppeal,
  onCancelAppeal,
  onToggleSample,
}: {
  snapshot: SharedPassportSnapshot;
  isOwner?: boolean;
  isRecipientPreview?: boolean;
  appealsBySourceKey?: Map<string, PassportAppealRecord>;
  selectedSampleIds?: Set<string>;
  onOpenAppeal?: (item: PassportEvidenceItem) => void;
  onCancelAppeal?: (evidenceSourceKey: string) => void;
  onToggleSample?: (sourceKey: string) => void;
}) {
  const t = useT();
  const { lang } = useUiLang();
  const [filterLang, setFilterLang] = useState<Lang | "all">("all");
  const [filterSkill, setFilterSkill] = useState<SkillDimension | "all">("all");
  const [filterCategory, setFilterCategory] = useState<PassportEvidenceCategory | "all">("all");

  const filteredTimeline = useMemo(() => {
    return snapshot.evidenceTimeline.filter((item) => {
      if (filterLang !== "all" && item.language !== filterLang) return false;
      if (filterSkill !== "all" && item.skill !== filterSkill) return false;
      if (filterCategory !== "all" && item.category !== filterCategory) return false;
      return true;
    });
  }, [snapshot.evidenceTimeline, filterLang, filterSkill, filterCategory]);

  const availableCategories = useMemo(
    () => [...new Set(snapshot.evidenceTimeline.map((i) => i.category))],
    [snapshot.evidenceTimeline],
  );

  const initials = (snapshot.learner.displayName || "L").trim().slice(0, 2).toUpperCase();

  return (
    <div
      dir={lang === "he" ? "rtl" : "ltr"}
      className="space-y-8 print:space-y-6 print:text-black"
    >
      {/* Recipient Preview or Shared Portfolio Banner */}
      {isRecipientPreview && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-primary/40 bg-primary/10 p-4 text-sm text-foreground print:hidden"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <div>
            <p className="font-semibold">{t("მიმღების ზუსტი წინასწარი ხედი")}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t("ზუსტად ამ გაფილტრულ ინფორმაციას იხილავს გაზიარებული ბმულის მიმღები — პირადი ჩატები, აუდიოჩანაწერები და დაუმტკიცებელი ნიმუშები დაფარულია.")}
            </p>
          </div>
        </div>
      )}

      {/* 1. Identity & Portfolio Type Header */}
      <section className="rounded-3xl luxury-card p-6 sm:p-8 print:rounded-xl print:border print:border-neutral-300 print:bg-white print:p-5 print:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-start gap-4">
            {snapshot.learner.avatarUrl ? (
              <img
                src={snapshot.learner.avatarUrl}
                alt={snapshot.learner.displayName || t("მოსწავლის ფოტო")}
                referrerPolicy="no-referrer"
                className="h-16 w-16 shrink-0 rounded-2xl border border-border object-cover print:border-neutral-300"
              />
            ) : (
              <div
                aria-hidden
                className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl border border-primary/30 bg-primary/10 font-display text-xl font-bold text-primary print:border-neutral-300 print:bg-neutral-100 print:text-neutral-900"
              >
                {initials}
              </div>
            )}

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-primary/35 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary print:border-neutral-400 print:bg-neutral-100 print:text-neutral-900">
                  <FileCheck2 className="h-3.5 w-3.5" />
                  <span>{t("გადამოწმებული სწავლის პორტფოლიო")}</span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg border border-border bg-secondary px-2.5 py-0.5 text-[11px] text-muted-foreground print:border-neutral-300 print:bg-white print:text-neutral-700">
                  <ShieldAlert className="h-3 w-3" />
                  <span>{t("არ არის ოფიციალური სერტიფიკატი")}</span>
                </span>
              </div>

              <h2 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl print:text-black">
                {snapshot.learner.displayName || t("LinguaVision მოსწავლე")}
              </h2>

              {snapshot.learner.headline && (
                <p dir="auto" className="text-sm text-muted-foreground print:text-neutral-700">
                  {snapshot.learner.headline}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-subtle print:text-neutral-600">
                <span>
                  {t("სამიზნე ენები:")}{" "}
                  <strong className="font-medium text-foreground print:text-black">
                    {snapshot.scope.targetLanguages.map((l) => TARGET_LANG_NAMES[l]).join(" · ")}
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>{t("ბოლო განახლება:")} {formatDate(snapshot.lastUpdatedAt, lang, t)}</span>
                </span>
                <span className="tabular-nums">
                  {t("მეთოდოლოგია:")} {snapshot.methodologyVersion}
                </span>
              </div>
            </div>
          </div>
        </div>

        {snapshot.userGoals.length > 0 && (
          <div className="mt-5 border-t border-border/70 pt-4 print:border-neutral-200">
            <p className="text-xs font-semibold uppercase tracking-wider text-subtle print:text-neutral-600">
              {t("მოსწავლის შემდეგი განვითარების მიზნები")}
            </p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {snapshot.userGoals.map((goal, idx) => (
                <li
                  key={idx}
                  dir="auto"
                  className="rounded-xl border border-border bg-secondary/60 px-3 py-1 text-xs text-foreground print:border-neutral-300 print:bg-neutral-50 print:text-black"
                >
                  {goal}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* 2. Claim Provenance Separation (App-Estimated vs Self-Reported vs Peer vs External) */}
      <section aria-label={t("მტკიცებულების წყაროების განცალკევება")} className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl luxury-surface p-4 print:border print:border-neutral-300 print:bg-white">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary print:text-neutral-800">
            <Scale className="h-4 w-4 shrink-0" />
            <span>{t(CLAIM_ORIGIN_LABEL_KEY.app_estimated)}</span>
          </div>
          <p className="mt-2 text-sm font-medium text-foreground print:text-black">
            {snapshot.languageSections.length > 0
              ? t("დაფუძნებულია {n} ჩანაწერზე", {
                  n: snapshot.languageSections.reduce((s, l) => s + l.evidenceCount, 0),
                })
              : t("შეჯამება ამ ბმულში დამალულია")}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground print:text-neutral-600">
            {t("შეფასებულია აპლიკაციაში დაკვირვებული ცდებით, დაყოვნებული გახსენებითა და სცენარებით.")}
          </p>
        </div>

        <div className="rounded-2xl luxury-surface p-4 print:border print:border-neutral-300 print:bg-white">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-foreground print:text-neutral-800">
            <UserCheck className="h-4 w-4 shrink-0 text-primary print:text-neutral-800" />
            <span>{t(CLAIM_ORIGIN_LABEL_KEY.self_reported)}</span>
          </div>
          {snapshot.selfReported ? (
            <>
              <p className="mt-2 text-sm font-medium text-foreground print:text-black">
                {t(SELF_LEVEL_LABEL_KEY[snapshot.selfReported.level])}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground print:text-neutral-600">
                {t("მოსწავლის პირადი შეფასება — არ გამოიყენება აპლიკაციის ქულის ასაწევად.")}
              </p>
            </>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground print:text-neutral-600">
              {t("თვითშეფასება ამ გაზიარებულ ხედში ჩართული არ არის.")}
            </p>
          )}
        </div>

        <div className="rounded-2xl luxury-surface p-4 print:border print:border-neutral-300 print:bg-white">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-subtle print:text-neutral-800">
            <Award className="h-4 w-4 shrink-0" />
            <span>{t(CLAIM_ORIGIN_LABEL_KEY.externally_verified)}</span>
          </div>
          <p className="mt-2 text-sm font-medium text-foreground print:text-black">
            {snapshot.externallyVerified.length > 0
              ? `${snapshot.externallyVerified.length}`
              : t("გარე სერტიფიკატები არ არის")}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground print:text-neutral-600">
            {t("აკრედიტებული გამოცდები ან გარე ორგანიზაციის დამოწმება ამ პასპორტში დამატებული არ არის.")}
          </p>
        </div>
      </section>

      {/* 3. Per-Language Capability Summaries */}
      {snapshot.scope.includeSummary && snapshot.languageSections.length > 0 && (
        <section aria-label={t("ენების მიხედვით შესაძლებლობების შეჯამება")} className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h3 className="font-display text-xl font-semibold tracking-tight sm:text-2xl print:text-black">
                {t("ენების მიხედვით შესაძლებლობების შეჯამება")}
              </h3>
              <p className="mt-1 text-xs text-muted-foreground print:text-neutral-600">
                {t("მხოლოდ სულ მცირე 3 შეფასებული ცდის მქონე უნარი იღებს დონის შეფასებას; წინააღმდეგ შემთხვევაში ნაჩვენებია „მტკიცებულება არასაკმარისია“.")}
              </p>
            </div>
          </div>

          {snapshot.languageSections.map((sec) => (
            <LanguageCapabilityCard key={sec.language} section={sec} uiLang={lang} t={t} />
          ))}
        </section>
      )}

      {/* 4. Approved Work Samples (Opt-In Only) */}
      {snapshot.scope.includeSamples && snapshot.selectedSamples.length > 0 && (
        <section aria-label={t("შერჩეული ნამუშევრების ნიმუშები")} className="space-y-3">
          <h3 className="font-display text-xl font-semibold tracking-tight print:text-black">
            {t("მოსწავლის მიერ ნებადართული ნიმუშები")}
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {snapshot.selectedSamples.map((sample) => (
              <article
                key={sample.sourceKey}
                className="rounded-2xl luxury-card p-4 print:border print:border-neutral-300 print:bg-white print:shadow-none"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground print:text-neutral-600">
                  <span className="font-semibold text-primary print:text-black">
                    {t(CATEGORY_LABEL_KEY[sample.category])}
                  </span>
                  <span className="tabular-nums">{formatDate(sample.date, lang, t)}</span>
                </div>
                <p dir="auto" className="mt-1.5 text-sm font-medium text-foreground print:text-black">
                  {sample.taskContext}
                </p>
                {sample.sampleExcerpt && (
                  <blockquote
                    dir="auto"
                    className="mt-2.5 rounded-xl border border-border/70 bg-secondary/50 p-3 font-read text-sm leading-relaxed text-foreground print:border-neutral-200 print:bg-neutral-50 print:text-black"
                  >
                    {sample.sampleExcerpt}
                  </blockquote>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-subtle print:text-neutral-600">
                  <span>{t(ASSISTANCE_LABEL_KEY[sample.assistanceLevel])}</span>
                  <span>·</span>
                  <span>{t(sample.limitations)}</span>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* 5. Peer Feedback (Explicitly Separated & Non-Official) */}
      {snapshot.scope.includePeerFeedback && snapshot.peerFeedback.length > 0 && (
        <section aria-label={t("პარტნიორების უკუკავშირი")} className="space-y-3">
          <div>
            <h3 className="font-display text-xl font-semibold tracking-tight print:text-black">
              {t("ენის გაცვლის პარტნიორების უკუკავშირი")}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground print:text-neutral-600">
              {t("პარტნიორების მიერ დატოვებული არაოფიციალური შთაბეჭდილებები — არ შედის ავტომატურ შეფასებაში.")}
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {snapshot.peerFeedback.map((pf) => (
              <div
                key={pf.sourceKey}
                className="rounded-2xl luxury-surface p-4 print:border print:border-neutral-300 print:bg-white"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 font-semibold text-primary print:text-black">
                    <MessageSquareQuote className="h-3.5 w-3.5" />
                    <span>{t(CLAIM_ORIGIN_LABEL_KEY.peer_reviewed)}</span>
                  </span>
                  <span className="tabular-nums text-subtle print:text-neutral-600">
                    {formatDate(pf.date, lang, t)}
                  </span>
                </div>
                <p className="mt-2 text-sm font-medium text-foreground print:text-black">{pf.resultSummary}</p>
                {pf.sampleExcerpt && (
                  <p dir="auto" className="mt-1.5 text-xs italic text-muted-foreground print:text-neutral-700">
                    “{pf.sampleExcerpt}”
                  </p>
                )}
                <p className="mt-2 text-[11px] text-subtle print:text-neutral-600">{t(pf.limitations)}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 6. Evidence Timeline */}
      {snapshot.scope.includeTimeline && (
        <section aria-label={t("მტკიცებულებების ქრონოლოგია")} className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="font-display text-xl font-semibold tracking-tight sm:text-2xl print:text-black">
                {t("დადასტურებული მტკიცებულებების ქრონოლოგია")}
              </h3>
              <p className="mt-1 text-xs text-muted-foreground print:text-neutral-600">
                {t("თითოეული ჩანაწერი უჩვენებს დავალების კონტექსტს, მეთოდს, დახმარების დონეს, შეზღუდვებსა და რუბრიკის ვერსიას.")}
              </p>
            </div>
            {snapshot.excludedAppealsCount > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-1 text-xs text-amber-300 print:border-neutral-400 print:bg-neutral-50 print:text-neutral-800">
                <Flag className="h-3.5 w-3.5" />
                <span>
                  {t("{n} ჩანაწერი გამორიცხულია აპელაციით", { n: snapshot.excludedAppealsCount })}
                </span>
              </span>
            )}
          </div>

          {/* Interactive Filters (hidden when printing) */}
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-secondary/40 p-3 print:hidden">
            <Filter className="h-4 w-4 text-subtle" />
            <Dropdown
              id="passport-filter-lang"
              label={t("ენა")}
              value={filterLang}
              onChange={(v) => setFilterLang(v)}
              className="h-8 rounded-xl border-border bg-background px-3 text-xs text-foreground"
              options={[
                { value: "all" as const, label: t("ყველა ენა") },
                ...snapshot.scope.targetLanguages.map((l) => ({
                  value: l,
                  label: TARGET_LANG_NAMES[l],
                })),
              ]}
            />

            <Dropdown
              id="passport-filter-skill"
              label={t("უნარი")}
              value={filterSkill}
              onChange={(v) => setFilterSkill(v)}
              className="h-8 rounded-xl border-border bg-background px-3 text-xs text-foreground"
              options={[
                { value: "all" as const, label: t("ყველა უნარი") },
                ...(["vocabulary", "grammar", "reading", "listening", "writing", "speaking", "pronunciation", "pragmatic"] as SkillDimension[]).map((sk) => ({
                  value: sk,
                  label: t(SKILL_SHORT_KEY[sk]),
                })),
              ]}
            />

            <Dropdown
              id="passport-filter-cat"
              label={t("კატეგორია")}
              value={filterCategory}
              onChange={(v) => setFilterCategory(v)}
              className="h-8 rounded-xl border-border bg-background px-3 text-xs text-foreground"
              options={[
                { value: "all" as const, label: t("ყველა კატეგორია") },
                ...availableCategories.map((cat) => ({
                  value: cat,
                  label: t(CATEGORY_LABEL_KEY[cat]),
                })),
              ]}
            />

            <span className="ms-auto text-xs tabular-nums text-subtle">
              {filteredTimeline.length} {t("ჩანაწერი")}
            </span>
          </div>

          {filteredTimeline.length === 0 ? (
            <div className="rounded-2xl luxury-surface p-6 text-center text-sm text-muted-foreground print:border print:border-neutral-300 print:bg-white">
              {t("ამ ფილტრით მტკიცებულების ჩანაწერები ჯერ არ არის.")}
            </div>
          ) : (
            <ol className="space-y-3">
              {filteredTimeline.map((item) => {
                const appeal = appealsBySourceKey?.get(item.sourceKey);
                const isSelectedSample = selectedSampleIds?.has(item.sourceKey) ?? false;
                return (
                  <li
                    key={item.sourceKey}
                    className="rounded-2xl luxury-card p-4 sm:p-5 print:break-inside-avoid print:rounded-xl print:border print:border-neutral-300 print:bg-white print:shadow-none"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 font-semibold text-primary print:border-neutral-400 print:bg-neutral-100 print:text-black">
                            {t(SKILL_SHORT_KEY[item.skill])} · {item.language.toUpperCase()}
                          </span>
                          <span className="rounded-md border border-border bg-secondary px-2 py-0.5 text-foreground print:border-neutral-300 print:bg-white print:text-neutral-800">
                            {t(CATEGORY_LABEL_KEY[item.category])}
                          </span>
                          <span
                            className={cn(
                              "rounded-md border px-2 py-0.5 font-medium",
                              assistanceClass(item.assistanceLevel),
                            )}
                          >
                            {t(ASSISTANCE_LABEL_KEY[item.assistanceLevel])}
                          </span>
                          {item.completionOnly && (
                            <span className="rounded-md border border-border/80 bg-secondary/70 px-2 py-0.5 text-muted-foreground print:border-neutral-300 print:text-neutral-700">
                              {t("მხოლოდ დასრულება — ქულის გარეშე")}
                            </span>
                          )}
                          {appeal && (
                            <span className="rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-amber-300 print:border-amber-700 print:text-amber-900">
                              {t("გასაჩივრებულია")}
                            </span>
                          )}
                        </div>

                        <p dir="auto" className="font-display text-base font-semibold text-foreground print:text-black">
                          {item.taskContext}
                        </p>

                        <p className="text-xs text-muted-foreground print:text-neutral-700">
                          <span className="font-medium text-foreground print:text-black">
                            {t("შეფასების მეთოდი:")}
                          </span>{" "}
                          {t(item.assessmentMethod)}
                          {" · "}
                          <span className="font-medium text-foreground print:text-black">
                            {t("შედეგი:")}
                          </span>{" "}
                          {item.resultSummary}
                        </p>
                      </div>

                      <div className="shrink-0 text-end">
                        <p className="text-xs tabular-nums text-subtle print:text-neutral-600">
                          {formatDate(item.date, lang, t)}
                        </p>
                        <p className={cn("mt-1 text-[11px] font-medium", confidenceLabelClass(item.confidence))}>
                          {t(CONFIDENCE_LABEL_KEY[item.confidence])}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-[11px] text-subtle print:border-neutral-200 print:text-neutral-600">
                      <div className="min-w-0 space-y-0.5">
                        <p>
                          <span className="font-medium">{t("შეზღუდვები:")}</span> {t(item.limitations)}
                        </p>
                        <p className="tabular-nums">
                          {t("რუბრიკა:")} {item.rubricVersion}
                          {item.modelVersion ? ` · ${t("მოდელი:")} ${item.modelVersion}` : ""}
                          {` · ${t(CLAIM_ORIGIN_LABEL_KEY[item.claimOrigin])}`}
                        </p>
                      </div>

                      {isOwner && (
                        <div className="flex flex-wrap items-center gap-2 print:hidden">
                          {item.sourceRoute && renderSourceLink(item.sourceRoute, t("წყაროს ნახვა"))}
                          {item.sampleEligible && onToggleSample && (
                            <Button
                              size="sm"
                              variant={isSelectedSample ? "secondary" : "outline"}
                              onClick={() => onToggleSample(item.sourceKey)}
                              className="h-7 rounded-lg px-2.5 text-[11px]"
                            >
                              <FileText className="h-3 w-3" />
                              <span>
                                {isSelectedSample
                                  ? t("ნიმუშად დამატებულია")
                                  : t("ნიმუშად ჩართვა")}
                              </span>
                            </Button>
                          )}
                          {appeal && onCancelAppeal ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => onCancelAppeal(item.sourceKey)}
                              className="h-7 rounded-lg px-2.5 text-[11px] text-amber-300"
                            >
                              {t("აპელაციის გაუქმება")}
                            </Button>
                          ) : (
                            onOpenAppeal && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => onOpenAppeal(item)}
                                className="h-7 rounded-lg px-2.5 text-[11px] text-muted-foreground hover:text-foreground"
                              >
                                <Flag className="h-3 w-3" />
                                <span>{t("შედეგის გასაჩივრება")}</span>
                              </Button>
                            )
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      )}

      {/* 7. Methodology & CEFR Honesty Disclaimer */}
      <section
        aria-label={t("მეთოდოლოგია და შეფასების საზღვრები")}
        className="rounded-3xl border border-border bg-secondary/40 p-5 sm:p-6 print:break-inside-avoid print:rounded-xl print:border-neutral-300 print:bg-neutral-50"
      >
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary print:text-neutral-800" />
          <div className="space-y-2 text-xs leading-relaxed text-muted-foreground print:text-neutral-700">
            <h3 className="font-display text-sm font-semibold text-foreground print:text-black">
              {t("მეთოდოლოგია, საიმედოობა და CEFR განმარტება")}
            </h3>
            <p>
              {t("თითოეული ენობრივი უნარი ფასდება მხოლოდ მინიმუმ 3 არსებითი, ქულიანი ცდის საფუძველზე. დამოუკიდებელი მცდელობა და დაყოვნებული გახსენება მეტ წონას ატარებს, ვიდრე მინიშნებით ან AI დახმარებით შესრულებული დავალება.")}
            </p>
            <p>
              {t("გაკვეთილის ან კითხვის უბრალო დასრულება, ტრანსკრიპტზე დაფუძნებული მეტყველება აკუსტიკური ანალიზის გარეშე და პარტნიორების უკუკავშირი არ ქმნის ცოდნის ოფიციალურ მტკიცებულებას.")}
            </p>
            <p className="font-medium text-foreground print:text-black">
              {t("მნიშვნელოვანი გაფრთხილება: ეს პასპორტი არ არის ოფიციალური CEFR სერტიფიკატი ან აკრედიტებული სახელმწიფო გამოცდა; მისიებში გამოყენებული A1–B2 აღნიშვნები მხოლოდ შიდა დავალების სირთულის ნიშნულებია.")}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

function LanguageCapabilityCard({
  section,
  uiLang,
  t,
}: {
  section: LanguageCapabilitySection;
  uiLang: string;
  t: T;
}) {
  return (
    <div className="rounded-3xl luxury-card p-5 sm:p-6 print:break-inside-avoid print:rounded-xl print:border print:border-neutral-300 print:bg-white print:shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4 print:border-neutral-200">
        <div>
          <h4 className="font-display text-lg font-bold text-foreground print:text-black">
            {TARGET_LANG_NAMES[section.language]}
          </h4>
          <p className="mt-0.5 text-xs text-muted-foreground print:text-neutral-600">
            {t("{sub} შეფასებული ცდა · {total} ჩანაწერი სულ · ბოლო აქტივობა: {date}", {
              sub: section.substantiveCount,
              total: section.evidenceCount,
              date: formatDate(section.lastAssessedAt, uiLang, t),
            })}
          </p>
        </div>

        <div className="text-end">
          {section.composite.available && section.composite.band ? (
            <div className="space-y-0.5">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold",
                  bandBadgeClass(section.composite.band),
                )}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{t(BAND_LABEL_KEY[section.composite.band])}</span>
                {section.composite.score !== null && (
                  <span className="tabular-nums">· {section.composite.score}/100</span>
                )}
              </span>
              <p className="text-[11px] text-subtle print:text-neutral-600">
                {t("აპლიკაციის შეფასება")} ({section.composite.assessedSkillCount}/
                {section.composite.totalSkillCount} {t("უნარი")})
              </p>
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary/60 px-2.5 py-1 text-xs text-muted-foreground print:border-neutral-300 print:bg-neutral-50 print:text-neutral-700">
              <HelpCircle className="h-3.5 w-3.5" />
              <span>{t("საერთო შეფასებისთვის საჭიროა მინ. 2 შეფასებული უნარი")}</span>
            </span>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {section.skills.map((sk) => {
          const pct = sk.scoreEstimate ?? 0;
          return (
            <div
              key={sk.skill}
              className="flex flex-col justify-between gap-2.5 rounded-2xl border border-border/70 bg-background-alt/60 p-3.5 print:border-neutral-200 print:bg-neutral-50"
            >
              <div>
                <div className="flex items-start justify-between gap-1.5">
                  <p className="font-display text-xs font-semibold text-foreground print:text-black">
                    {t(SKILL_LABEL_KEY[sk.skill])}
                  </p>
                </div>
                <span
                  className={cn(
                    "mt-1.5 inline-flex rounded-md border px-2 py-0.5 text-[10px] font-medium",
                    bandBadgeClass(sk.band),
                  )}
                >
                  {t(BAND_LABEL_KEY[sk.band])}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="font-display text-base font-bold tabular-nums text-foreground print:text-black">
                    {sk.scoreEstimate !== null ? `${sk.scoreEstimate}/100` : "—"}
                  </span>
                  <span className={cn("text-[10px]", confidenceLabelClass(sk.confidence))}>
                    {t(CONFIDENCE_LABEL_KEY[sk.confidence])}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-secondary print:bg-neutral-200">
                  <div
                    className={cn(
                      "h-full transition-[width] duration-300",
                      sk.band === "proficient"
                        ? "bg-verified print:bg-emerald-700"
                        : sk.band === "functional"
                          ? "bg-primary print:bg-amber-700"
                          : sk.band === "developing"
                            ? "bg-amber-400 print:bg-amber-600"
                            : "bg-muted-foreground print:bg-neutral-500",
                    )}
                    style={{ width: `${sk.scoreEstimate !== null ? pct : 0}%` }}
                  />
                </div>
                <p className="text-[10px] tabular-nums text-subtle print:text-neutral-600">
                  {sk.substantiveCount} {t("შეფასებული")} · {sk.evidenceCount} {t("სულ")}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {section.nextGoals.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground print:text-neutral-700">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-primary print:text-amber-800" />
          <span className="font-medium text-foreground print:text-black">
            {t("შემდეგი გასაძლიერებელი უნარები:")}
          </span>
          {section.nextGoals.map((sk) => (
            <span
              key={sk}
              className="rounded-lg border border-border bg-secondary/50 px-2 py-0.5 text-[11px] print:border-neutral-300 print:bg-white"
            >
              {t(SKILL_SHORT_KEY[sk as SkillDimension] ?? sk)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
