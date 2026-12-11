import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Ban, BookOpen, Copy, Loader2, Plus, RefreshCw, RotateCcw, Trash2, UserMinus, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/lib/auth";
import { translate, useT } from "@/lib/i18n";
import { sendToReader } from "@/lib/handoff";
import { buildRouteSeoHead } from "@/lib/seo";
import {
  addCircleNote,
  circleDetails,
  createCircle,
  deleteCircle,
  deleteCircleNote,
  getCircleInvite,
  joinCircle,
  listCircles,
  removeCircleMember,
  revokeCircleInvite,
  rotateCircleInvite,
} from "@/lib/circles.functions";

export const Route = createFileRoute("/circles")({
  head: ({ match }) =>
    buildRouteSeoHead({
      title: translate(match.context.uiLang, "სამკითხველო კლუბები — LinguaVision"),
      description:
        "Read together, share notes, and compare reading progress in private LinguaVision reading circles.",
      path: "/circles",
      siteOrigin: match.context.siteOrigin,
    }),
  component: Circles,
});

function Circles() {
  const t = useT();
  const { user, ready } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const list = useServerFn(listCircles);
  const create = useServerFn(createCircle);
  const join = useServerFn(joinCircle);
  const details = useServerFn(circleDetails);
  const inviteQueryFn = useServerFn(getCircleInvite);
  const rotateInvite = useServerFn(rotateCircleInvite);
  const revokeInvite = useServerFn(revokeCircleInvite);
  const kickMember = useServerFn(removeCircleMember);
  const note = useServerFn(addCircleNote);
  const remove = useServerFn(deleteCircle);
  const removeNote = useServerFn(deleteCircleNote);

  const [id, setId] = useState("");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [body, setBody] = useState("");
  const [quote, setQuote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const circles = useQuery({ queryKey: ["circles", user?.id], queryFn: () => list(), enabled: !!user });
  const selected = circles.data?.find((c) => c.id === id);
  const isOwner = Boolean(user && selected && selected.owner_id === user.id);

  const info = useQuery({
    queryKey: ["circle", id, user?.id],
    queryFn: () => details({ data: { id } }),
    enabled: !!user && !!selected,
  });

  const ownerInvite = useQuery({
    queryKey: ["circle-invite", id, user?.id],
    queryFn: () => inviteQueryFn({ data: { id } }),
    enabled: !!user && isOwner,
  });

  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["circles"] }),
      qc.invalidateQueries({ queryKey: ["circle"] }),
      qc.invalidateQueries({ queryKey: ["circle-invite"] }),
    ]);
  };

  const action = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("შენახვა ვერ მოხერხდა"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="font-display text-3xl font-bold">{t("სამკითხველო კლუბები")}</h1>
      {!ready ? (
        <Loader2 className="mt-6 animate-spin" />
      ) : !user ? (
        <Button className="mt-6 rounded-full" asChild>
          <Link to="/auth">{t("შესვლა")}</Link>
        </Button>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap gap-2">
            {circles.data?.map((c) => (
              <Button
                key={c.id}
                variant={id === c.id ? "default" : "outline"}
                className="h-auto max-w-full whitespace-normal rounded-full"
                onClick={() => setId(c.id)}
              >
                <Users /> {c.title}
              </Button>
            ))}
            <Button size="icon" variant="ghost" aria-label={t("განახლება")} onClick={() => void refresh()}>
              <RefreshCw />
            </Button>
          </div>
          {(circles.isError || info.isError) && (
            <p role="alert" className="mt-3 text-destructive">
              {t("კლუბის ჩატვირთვა ვერ მოხერხდა")}
            </p>
          )}
          {selected ? (
            <section className="mt-8 space-y-5 rounded-3xl luxury-card p-6">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="min-w-0 flex-1 break-words font-display text-2xl">{selected.title}</h2>
                <Button
                  className="rounded-full bg-gold text-primary-foreground shadow-glow"
                  onClick={() => {
                    sendToReader(selected.text);
                    sessionStorage.setItem("lv.reading-circle", JSON.stringify({ id: selected.id, text: selected.text }));
                    void nav({ to: "/read" });
                  }}
                >
                  <BookOpen /> {t("კითხვა")}
                </Button>
                {isOwner && (
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={t("კლუბის წაშლა")}
                    disabled={busy}
                    onClick={() => {
                      if (confirm(t("წაიშალოს კლუბი და ყველა ჩანიშვნა?"))) {
                        void action(async () => {
                          await remove({ data: { id } });
                          setId("");
                        });
                      }
                    }}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>

              {isOwner && ownerInvite.data && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-background-alt/70 p-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-muted-foreground">{t("მოწვევის კოდი (მხოლოდ მფლობელისთვის)")}</p>
                    {ownerInvite.data.invite_revoked_at ? (
                      <p className="mt-0.5 text-xs font-medium text-destructive">{t("მოწვევა გაუქმებულია — განაახლე ახალი კოდისთვის")}</p>
                    ) : (
                      <p className="mt-0.5 break-all font-mono text-xs text-foreground">{ownerInvite.data.invite_code}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!ownerInvite.data.invite_revoked_at && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="rounded-full"
                        onClick={() =>
                          void navigator.clipboard
                            .writeText(ownerInvite.data.invite_code)
                            .then(() => toast.success(t("დაკოპირებულია")))
                            .catch(() => setError(t("კოპირება ვერ მოხერხდა")))
                        }
                      >
                        <Copy className="h-3.5 w-3.5" /> {t("მოწვევის კოპირება")}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-full"
                      disabled={busy}
                      onClick={() => void action(() => rotateInvite({ data: { id } }))}
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> {t("კოდის განახლება")}
                    </Button>
                    {!ownerInvite.data.invite_revoked_at && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="rounded-full text-destructive"
                        disabled={busy}
                        onClick={() => void action(() => revokeInvite({ data: { id } }))}
                      >
                        <Ban className="h-3.5 w-3.5" /> {t("გაუქმება")}
                      </Button>
                    )}
                  </div>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                {info.data?.members.map((m) => (
                  <div key={m.user_id} className="space-y-2 rounded-2xl border border-border/60 bg-background-alt/50 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium">{m.name}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs tabular-nums text-muted-foreground">{m.progress}%</span>
                        {isOwner && m.user_id !== selected.owner_id && (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-destructive"
                            aria-label={t("წევრის წაშლა")}
                            disabled={busy}
                            onClick={() => void action(() => kickMember({ data: { id, memberUserId: m.user_id } }))}
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                    <Progress value={m.progress} />
                  </div>
                ))}
              </div>

              <details>
                <summary className="cursor-pointer font-medium text-primary">{t("საერთო ტექსტი")}</summary>
                <p dir="auto" className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap font-read text-xl">
                  {selected.text}
                </p>
              </details>

              <form
                className="space-y-3 border-t border-border pt-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  void action(async () => {
                    await note({ data: { id, body, quote } });
                    setBody("");
                    setQuote("");
                  });
                }}
              >
                <h3 className="font-display text-xl">{t("გაზიარებული ჩანიშვნები")}</h3>
                <Input aria-label={t("ციტატა")} placeholder={t("ციტატა")} value={quote} maxLength={1000} onChange={(e) => setQuote(e.target.value)} />
                <Textarea aria-label={t("ჩანიშვნა")} placeholder={t("ჩანიშვნა")} value={body} maxLength={4000} onChange={(e) => setBody(e.target.value)} required />
                <Button className="rounded-full" disabled={busy || !body.trim()}>
                  <Plus /> {t("ჩანიშვნის დამატება")}
                </Button>
              </form>

              {info.data?.notes.map((n) => (
                <article key={n.id} className="border-b border-border pb-4 last:border-b-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm text-muted-foreground">
                      {info.data.members.find((m) => m.user_id === n.user_id)?.name ?? t("წევრი")}
                    </p>
                    {(n.user_id === user.id || isOwner) && (
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={t("ჩანიშვნის წაშლა")}
                        disabled={busy}
                        onClick={() => void action(() => removeNote({ data: { id: n.id } }))}
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </div>
                  {n.quote && (
                    <blockquote dir="auto" className="my-2 border-s-2 border-primary ps-3 text-muted-foreground">
                      {n.quote}
                    </blockquote>
                  )}
                  <p dir="auto" className="whitespace-pre-wrap break-words">
                    {n.body}
                  </p>
                </article>
              ))}
            </section>
          ) : (
            <p className="mt-4 text-muted-foreground">{t("აირჩიე კლუბი ან შექმენი ახალი.")}</p>
          )}

          <div className="mt-10 grid gap-8 border-t border-border pt-6 md:grid-cols-2">
            <form
              className="space-y-3 rounded-3xl luxury-card p-6"
              onSubmit={(e) => {
                e.preventDefault();
                void action(async () => {
                  const cid = await create({ data: { title, text, name } });
                  setId(cid);
                  setTitle("");
                  setText("");
                });
              }}
            >
              <h2 className="font-display text-xl">{t("ახალი კლუბი")}</h2>
              <Input aria-label={t("შენი სახელი")} placeholder={t("შენი სახელი")} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} required />
              <Input aria-label={t("კლუბის სახელი")} placeholder={t("კლუბის სახელი")} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} required />
              <Textarea aria-label={t("კლუბის ტექსტი")} placeholder={t("საერთო ტექსტი")} value={text} maxLength={100000} onChange={(e) => setText(e.target.value)} required />
              <Button className="rounded-full" disabled={busy}>
                <Plus /> {t("კლუბის შექმნა")}
              </Button>
            </form>
            <form
              className="space-y-3 rounded-3xl luxury-card p-6"
              onSubmit={(e) => {
                e.preventDefault();
                void action(async () => setId(await join({ data: { code, name } })));
              }}
            >
              <h2 className="font-display text-xl">{t("კლუბში გაწევრიანება")}</h2>
              <Input aria-label={t("წევრის სახელი")} placeholder={t("შენი სახელი")} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} required />
              <Input aria-label={t("მოწვევის კოდი")} placeholder={t("მოწვევის კოდი")} value={code} onChange={(e) => setCode(e.target.value)} required />
              <Button className="rounded-full" disabled={busy}>
                <Users /> {t("გაწევრიანება")}
              </Button>
            </form>
          </div>
          {busy && <Loader2 className="mt-4 animate-spin" />}
          {error && (
            <p role="alert" className="mt-4 text-destructive">
              {error}
            </p>
          )}
        </>
      )}
    </main>
  );
}
