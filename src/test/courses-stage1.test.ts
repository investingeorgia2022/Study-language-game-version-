import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  addCourse,
  getActiveCourse,
  getCourses,
  getPreferences,
  inspectLegacyLocalEvidence,
  migrateLegacyCoursesIfNeeded,
  removeCourse,
  resetCoursesMemoryForTests,
  setActiveCourse,
  setCourseExplanationLang,
  setDefaultExplanationLang,
  syncInterfaceLangPreference,
  togglePauseCourse,
} from "@/lib/courses";
import { getProgress } from "@/lib/progress";
import { getSettings, setSettings } from "@/lib/settings";
import { getVocab } from "@/lib/vocab";

beforeEach(() => {
  localStorage.clear();
  resetCoursesMemoryForTests();
  setSettings({ target: "ka", aiConsent: true, historyConsent: false });
});

describe("Stage 1 Multi-Course Store, Migration & Independence", () => {
  it("never infers a learning course solely from settings.target", () => {
    setSettings({ target: "en" });
    const report = inspectLegacyLocalEvidence();
    expect(report.detectedCourses).toEqual([]);
    expect(report.ambiguousDataDetected).toBe(false);

    const res = migrateLegacyCoursesIfNeeded();
    expect(res.migratedCount).toBe(0);
    expect(getCourses()).toEqual([]);
    expect(getActiveCourse()).toBeNull();
  });

  it("flags ambiguous generic progress without language evidence and does not auto-assign a course", () => {
    localStorage.setItem(
      "lv.progress",
      JSON.stringify({
        parent: {
          xp: 120,
          days: { "2026-12-01": { xp: 120, acts: { quiz: 4, read: 2 } } },
          badges: ["first"],
        },
      }),
    );

    const res = migrateLegacyCoursesIfNeeded();
    expect(res.migratedCount).toBe(0);
    expect(res.ambiguousDataDetected).toBe(true);
    expect(getCourses()).toEqual([]);
    expect(getPreferences().ambiguousDataDetected).toBe(true);
    // Existing XP & progress remain completely intact
    expect(getProgress("parent").xp).toBe(120);
  });

  it("detects real multi-language evidence from vocab, events, and Hebrew roots without overwriting data, and stays idempotent", () => {
    const vocabSnapshot = [
      {
        id: "he>ka|שלום",
        word: "שלום",
        meaning: "სალამი",
        src: "he",
        target: "ka",
        source: "dictionary",
        status: "learning",
        profileId: "parent",
        ef: 2.5,
        interval: 1,
        reps: 1,
        due: 1000,
        created: 1000,
      },
      {
        id: "en>ka|hello",
        word: "hello",
        meaning: "გამარჯობა",
        src: "en",
        target: "ka",
        source: "dictionary",
        status: "new",
        profileId: "parent",
        ef: 2.5,
        interval: 0,
        reps: 0,
        due: 2000,
        created: 2000,
      },
    ];
    localStorage.setItem("lv.vocab", JSON.stringify(vocabSnapshot));
    localStorage.setItem(
      "lv.progress",
      JSON.stringify({
        parent: {
          xp: 350,
          roots: ["שלם"],
          days: { "2026-12-01": { xp: 350, acts: { roots: 2, quiz: 5 } } },
          badges: ["first"],
        },
      }),
    );

    const firstRun = migrateLegacyCoursesIfNeeded();
    expect(firstRun.migratedCount).toBe(2);
    expect(firstRun.ambiguousDataDetected).toBe(false);

    const coursesAfterFirst = getCourses("parent");
    expect(coursesAfterFirst).toHaveLength(2);
    expect(coursesAfterFirst.map((c) => c.learningLang).sort()).toEqual(["en", "he"]);
    // Existing Georgian -> Hebrew experience stays prioritized as active course when tied
    expect(getActiveCourse("parent")?.learningLang).toBe("he");
    expect(getActiveCourse("parent")?.explanationLang).toBe("ka");

    // Re-running migration (normal and forced) is strictly idempotent: zero duplicates
    const secondRun = migrateLegacyCoursesIfNeeded();
    const forcedRun = migrateLegacyCoursesIfNeeded({ force: true });
    expect(secondRun.migratedCount).toBe(0);
    expect(forcedRun.migratedCount).toBe(0);
    expect(getCourses("parent")).toHaveLength(2);

    // Original vocabulary and progress in localStorage are untouched
    expect(JSON.parse(localStorage.getItem("lv.vocab") ?? "[]")).toHaveLength(2);
    expect(JSON.parse(localStorage.getItem("lv.progress") ?? "{}").parent.xp).toBe(350);
  });

  it("supports adding multiple courses, switching, pausing, and deleting without affecting other courses or vocab/progress", () => {
    localStorage.setItem(
      "lv.vocab",
      JSON.stringify([
        {
          id: "he>ka|ספר",
          word: "ספר",
          meaning: "წიგნი",
          src: "he",
          target: "ka",
          source: "dictionary",
          status: "new",
          profileId: "parent",
          ef: 2.5,
          interval: 0,
          reps: 0,
          due: 1000,
          created: 1000,
        },
      ]),
    );

    const heCourse = addCourse({ profileId: "parent", learningLang: "he", explanationLang: "ka" }).course;
    const enCourse = addCourse({ profileId: "parent", learningLang: "en", explanationLang: "ka" }).course;
    const kaCourse = addCourse({ profileId: "parent", learningLang: "ka", explanationLang: "en" }).course;

    expect(getCourses("parent")).toHaveLength(3);
    expect(getActiveCourse("parent")?.id).toBe(kaCourse.id);

    setActiveCourse(heCourse.id);
    expect(getActiveCourse("parent")?.id).toBe(heCourse.id);

    // Pausing active course switches active pointer to another active course without deleting data
    const paused = togglePauseCourse(heCourse.id);
    expect(paused?.status).toBe("paused");
    expect(getCourses("parent")).toHaveLength(3);
    expect(getActiveCourse("parent")?.id).not.toBe(heCourse.id);

    // Deleting one course never removes other courses or saved vocabulary
    expect(removeCourse(enCourse.id)).toBe(true);
    expect(getCourses("parent").map((c) => c.id).sort()).toEqual([heCourse.id, kaCourse.id].sort());
    expect(JSON.parse(localStorage.getItem("lv.vocab") ?? "[]")).toHaveLength(1);
  });

  it("keeps interface language, explanation language, and active learning course completely independent", () => {
    const heCourse = addCourse({ profileId: "parent", learningLang: "he", explanationLang: "ka" }).course;
    const enCourse = addCourse({ profileId: "parent", learningLang: "en", explanationLang: "ka" }).course;

    // 1. Changing interface language only changes interfaceLang
    syncInterfaceLangPreference("en");
    expect(getPreferences().interfaceLang).toBe("en");
    expect(getPreferences().defaultExplanationLang).toBe("ka");
    expect(getActiveCourse("parent")?.id).toBe(enCourse.id);

    // 2. Changing explanation language only changes explanation language
    setDefaultExplanationLang("he");
    expect(getPreferences().defaultExplanationLang).toBe("he");
    expect(getSettings().target).toBe("he");
    expect(getPreferences().interfaceLang).toBe("en");
    expect(getActiveCourse("parent")?.id).toBe(enCourse.id);

    // 3. Switching active course does not overwrite interfaceLang or defaultExplanationLang
    setActiveCourse(heCourse.id);
    expect(getActiveCourse("parent")?.id).toBe(heCourse.id);
    expect(getPreferences().interfaceLang).toBe("en");
    expect(getPreferences().defaultExplanationLang).toBe("he");

    // 4. Changing course-specific explanation language leaves interfaceLang untouched
    setCourseExplanationLang(heCourse.id, "en");
    expect(getActiveCourse("parent")?.explanationLang).toBe("en");
    expect(getPreferences().interfaceLang).toBe("en");
  });

  it("enforces strict RLS, idempotent ON CONFLICT backfill, and safe evidence-only queries in SQL migration 0013", () => {
    const sql = readFileSync(
      resolve(process.cwd(), "supabase/migrations/20260101001300_multi_course_foundation.sql"),
      "utf8",
    );

    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.user_preferences");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.learning_courses");
    expect(sql).toContain("REVOKE ALL ON public.user_preferences FROM PUBLIC, anon");
    expect(sql).toContain("REVOKE ALL ON public.learning_courses FROM PUBLIC, anon");
    expect(sql).toContain("ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("ALTER TABLE public.learning_courses ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("owner_id = (SELECT auth.uid())");
    expect(sql).toContain("UNIQUE (owner_id, profile_id, learning_lang)");
    expect(sql).toContain("ON CONFLICT (owner_id, profile_id, learning_lang) DO NOTHING");
    expect(sql).toContain("ON CONFLICT (owner_id) DO NOTHING");
    expect(sql).toContain("FROM public.learning_events");
    expect(sql).toContain("FROM public.life_sources");
    expect(sql).not.toMatch(/\bDROP\s+TABLE\b/i);
    expect(sql).not.toMatch(/\bTRUNCATE\b/i);
  });
});
