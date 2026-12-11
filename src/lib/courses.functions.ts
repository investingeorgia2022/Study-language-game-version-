// Authenticated server functions for Stage 1 multi-course & user preferences persistence.
// Ownership-enforced via owner_id = auth.uid() and RLS.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { CourseLang, CourseStatus, UserCourse, UserPreferences } from "./courses";

const langSchema = z.enum(["ka", "en", "he"]);
const statusSchema = z.enum(["active", "paused"]);
const originSchema = z.enum(["user_created", "migrated_verified"]);

function toCourse(row: {
  id: string;
  profile_id: string;
  learning_lang: string;
  explanation_lang: string;
  status: string;
  origin: string;
  created_at: string;
  updated_at: string;
}): UserCourse {
  return {
    id: row.id,
    profileId: row.profile_id,
    learningLang: row.learning_lang as CourseLang,
    explanationLang: row.explanation_lang as CourseLang,
    status: row.status as CourseStatus,
    origin: (row.origin === "migrated_verified" ? "migrated_verified" : "user_created"),
    createdAt: Date.parse(row.created_at) || Date.now(),
    updatedAt: Date.parse(row.updated_at) || Date.now(),
  };
}

export const loadCloudCourseState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [prefsRes, coursesRes] = await Promise.all([
      context.supabase
        .from("user_preferences")
        .select("*")
        .eq("owner_id", context.userId)
        .maybeSingle(),
      context.supabase
        .from("learning_courses")
        .select("*")
        .eq("owner_id", context.userId)
        .order("updated_at", { ascending: false }),
    ]);

    if (prefsRes.error || coursesRes.error) {
      throw new Error("კურსების და პარამეტრების ჩატვირთვა ვერ მოხერხდა.");
    }

    const courses = (coursesRes.data ?? []).map(toCourse);
    const preferences: Partial<UserPreferences> | null = prefsRes.data
      ? {
          interfaceLang: prefsRes.data.interface_lang as UserPreferences["interfaceLang"],
          defaultExplanationLang: prefsRes.data.default_explanation_lang as CourseLang,
          activeCourseId: prefsRes.data.active_course_id,
          onboardingCompleted: prefsRes.data.onboarding_completed,
          migrationVersion: prefsRes.data.migration_version,
        }
      : null;

    return { courses, preferences };
  });

export const saveCloudPreferences = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        interfaceLang: langSchema.optional(),
        defaultExplanationLang: langSchema.optional(),
        activeCourseId: z.string().uuid().nullable().optional(),
        onboardingCompleted: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const existing = await context.supabase
      .from("user_preferences")
      .select("*")
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (existing.error) throw new Error("პარამეტრების შენახვა ვერ მოხერხდა.");

    const nowIso = new Date().toISOString();
    const res = await context.supabase.from("user_preferences").upsert(
      {
        owner_id: context.userId,
        interface_lang: data.interfaceLang ?? existing.data?.interface_lang ?? "ka",
        default_explanation_lang:
          data.defaultExplanationLang ?? existing.data?.default_explanation_lang ?? "ka",
        active_course_id:
          data.activeCourseId !== undefined
            ? data.activeCourseId
            : (existing.data?.active_course_id ?? null),
        onboarding_completed:
          data.onboardingCompleted ?? existing.data?.onboarding_completed ?? false,
        updated_at: nowIso,
      },
      { onConflict: "owner_id" },
    );
    if (res.error) throw new Error("პარამეტრების შენახვა ვერ მოხერხდა.");
    return { ok: true };
  });

export const upsertCloudCourse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid().optional(),
        profileId: z.string().trim().min(1).max(64).default("parent"),
        learningLang: langSchema,
        explanationLang: langSchema,
        status: statusSchema.default("active"),
        origin: originSchema.default("user_created"),
      })
      .refine((v) => v.learningLang !== v.explanationLang, {
        message: "Learning and explanation languages must differ",
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const nowIso = new Date().toISOString();
    const res = await context.supabase
      .from("learning_courses")
      .upsert(
        {
          ...(data.id ? { id: data.id } : {}),
          owner_id: context.userId,
          profile_id: data.profileId,
          learning_lang: data.learningLang,
          explanation_lang: data.explanationLang,
          status: data.status,
          origin: data.origin,
          updated_at: nowIso,
        },
        { onConflict: "owner_id,profile_id,learning_lang" },
      )
      .select("*")
      .single();

    if (res.error || !res.data) {
      throw new Error("კურსის შენახვა ვერ მოხერხდა.");
    }
    return { course: toCourse(res.data) };
  });

export const deleteCloudCourse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ courseId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const res = await context.supabase
      .from("learning_courses")
      .delete()
      .eq("owner_id", context.userId)
      .eq("id", data.courseId);
    if (res.error) throw new Error("კურსის წაშლა ვერ მოხერხდა.");
    return { ok: true };
  });

export const syncMigratedCoursesToCloud = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        courses: z
          .array(
            z
              .object({
                id: z.string().uuid(),
                profileId: z.string().trim().min(1).max(64),
                learningLang: langSchema,
                explanationLang: langSchema,
                status: statusSchema,
                origin: originSchema,
              })
              .refine((v) => v.learningLang !== v.explanationLang),
          )
          .max(20),
        interfaceLang: langSchema,
        defaultExplanationLang: langSchema,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    // Idempotent insert: never overwrites existing cloud courses or preferences
    if (data.courses.length > 0) {
      const rows = data.courses.map((c) => ({
        id: c.id,
        owner_id: context.userId,
        profile_id: c.profileId,
        learning_lang: c.learningLang,
        explanation_lang: c.explanationLang,
        status: c.status,
        origin: c.origin,
      }));
      const cRes = await context.supabase
        .from("learning_courses")
        .upsert(rows, { onConflict: "owner_id,profile_id,learning_lang", ignoreDuplicates: true });
      if (cRes.error) throw new Error("კურსების სინქრონიზაცია ვერ მოხერხდა.");
    }

    const pRes = await context.supabase.from("user_preferences").upsert(
      {
        owner_id: context.userId,
        interface_lang: data.interfaceLang,
        default_explanation_lang: data.defaultExplanationLang,
        onboarding_completed: data.courses.length > 0,
      },
      { onConflict: "owner_id", ignoreDuplicates: true },
    );
    if (pRes.error) throw new Error("პარამეტრების სინქრონიზაცია ვერ მოხერხდა.");
    return { ok: true };
  });
