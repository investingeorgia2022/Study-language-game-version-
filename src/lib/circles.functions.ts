import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const id = z.string().uuid();

export const listCircles = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const r = await context.supabase
      .from("reading_circles")
      .select("id,title,text,owner_id,created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    if (r.error) throw new Error("კლუბების ჩატვირთვა ვერ მოხერხდა");
    return r.data;
  });

export const createCircle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        title: z.string().trim().min(1).max(120),
        text: z.string().trim().min(1).max(100000),
        name: z.string().trim().min(1).max(80),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("create_reading_circle", {
      _title: data.title,
      _text: data.text,
      _display_name: data.name,
    });
    if (r.error || !r.data) throw new Error("კლუბის შექმნა ვერ მოხერხდა");
    return r.data;
  });

export const joinCircle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        code: z.string().trim().regex(/^[a-f0-9]{24,64}$/),
        name: z.string().trim().min(1).max(80),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("join_reading_circle", {
      code: data.code,
      display_name: data.name,
    });
    if (r.error) throw new Error("მოწვევის კოდი ვერ მოიძებნა ან ვადაგასულია");
    return r.data;
  });

export const circleDetails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id }).parse(d))
  .handler(async ({ data, context }) => {
    const [members, notes] = await Promise.all([
      context.supabase
        .from("reading_circle_members")
        .select("user_id,name,progress")
        .eq("circle_id", data.id)
        .order("joined_at")
        .limit(100),
      context.supabase
        .from("reading_circle_notes")
        .select("id,user_id,body,quote,created_at")
        .eq("circle_id", data.id)
        .order("created_at", { ascending: false })
        .limit(100),
    ]);
    if (members.error || notes.error) throw new Error("ჩანიშვნების ჩატვირთვა ვერ მოხერხდა");
    return { members: members.data, notes: notes.data };
  });

export const getCircleInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id }).parse(d))
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("get_reading_circle_invite", {
      _circle_id: data.id,
    });
    if (r.error || !r.data?.[0]) throw new Error("მოწვევის კოდი მიუწვდომელია");
    return r.data[0];
  });

export const rotateCircleInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        id,
        expiresAt: z.string().datetime().nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("rotate_reading_circle_invite", {
      _circle_id: data.id,
      ...(data.expiresAt !== undefined ? { _expires_at: data.expiresAt } : {}),
    });
    if (r.error || !r.data?.[0]) throw new Error("მოწვევის განახლება ვერ მოხერხდა");
    return r.data[0];
  });

export const revokeCircleInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id }).parse(d))
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("revoke_reading_circle_invite", {
      _circle_id: data.id,
    });
    if (r.error) throw new Error("მოწვევის გაუქმება ვერ მოხერხდა");
    return { ok: true };
  });

export const removeCircleMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id, memberUserId: id }).parse(d))
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("remove_reading_circle_member", {
      _circle_id: data.id,
      _member_user_id: data.memberUserId,
    });
    if (r.error) throw new Error("წევრის წაშლა ვერ მოხერხდა");
    return { ok: true };
  });

export const addCircleNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        id,
        body: z.string().trim().min(1).max(4000),
        quote: z.string().max(1000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const r = await context.supabase.from("reading_circle_notes").insert({
      circle_id: data.id,
      user_id: context.userId,
      body: data.body,
      quote: data.quote,
    });
    if (r.error) throw new Error("ჩანიშვნის შენახვა ვერ მოხერხდა");
    return { ok: true };
  });

export const saveCircleProgress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id, progress: z.number().int().min(0).max(100) }).parse(d))
  .handler(async ({ data, context }) => {
    const r = await context.supabase
      .from("reading_circle_members")
      .update({ progress: data.progress })
      .eq("circle_id", data.id)
      .eq("user_id", context.userId);
    if (r.error) throw new Error("პროგრესი ვერ შეინახა");
    return { ok: true };
  });

export const deleteCircle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id }).parse(d))
  .handler(async ({ data, context }) => {
    const r = await context.supabase
      .from("reading_circles")
      .delete()
      .eq("id", data.id)
      .eq("owner_id", context.userId);
    if (r.error) throw new Error("კლუბი ვერ წაიშალა");
    return { ok: true };
  });

export const deleteCircleNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id }).parse(d))
  .handler(async ({ data, context }) => {
    const r = await context.supabase.from("reading_circle_notes").delete().eq("id", data.id);
    if (r.error) throw new Error("ჩანიშვნა ვერ წაიშალა");
    return { ok: true };
  });
