import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Link, useNavigate } from "@tanstack/react-router";
import { BookOpen, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Dropdown } from "./Dropdown";
import { generateStory } from "@/lib/learning.functions";
import { sendToReader } from "@/lib/handoff";
import { useSettings } from "@/lib/settings";
import { useT } from "@/lib/i18n";
import type { VocabEntry } from "@/lib/vocab";

export function StoryGenerator({ vocab }: { vocab: VocabEntry[] }) {
  const t = useT();
  const call = useServerFn(generateStory);
  const nav = useNavigate();
  const settings = useSettings();
  const [language, setLanguage] = useState<"he" | "ka" | "en">("he");
  const [level, setLevel] = useState<"A1" | "A2" | "B1" | "B2" | "C1" | "C2">("A1");
  const [selected, setSelected] = useState<string[]>([]);
  const [topic, setTopic] = useState("");
  const [story, setStory] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const words = vocab.filter((v) => v.src === language);
  const chosen = words.filter((w) => selected.includes(w.id));

  return (
    <section className="space-y-4 rounded-3xl luxury-card p-5 sm:p-6">
      <div>
        <h2 className="font-display text-2xl font-semibold">{t("AI მოთხრობა")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("აირჩიე 1–20 შენახული სიტყვა, ენა და დონე — AI შექმნის პერსონალიზებულ მოთხრობას.")}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Dropdown
          label={t("ენა")}
          value={language}
          onChange={(v) => { setLanguage(v); setSelected([]); }}
          options={[
            { value: "he", label: "עברית" },
            { value: "ka", label: "ქართული" },
            { value: "en", label: "English" },
          ]}
        />
        <Dropdown
          label={t("დონე")}
          value={level}
          onChange={setLevel}
          options={(["A1", "A2", "B1", "B2", "C1", "C2"] as const).map((value) => ({ value, label: value }))}
        />
      </div>

      <Input
        aria-label={t("მოთხრობის თემა")}
        value={topic}
        onChange={(e) => setTopic(e.target.value)}
        maxLength={200}
        placeholder={t("მოთხრობის თემა (მაგ.: ბაზარში, მოგზაურობა)")}
      />

      {words.length > 0 ? (
        <div className="flex max-h-56 flex-wrap gap-2 overflow-auto rounded-2xl border border-border/70 bg-background-alt/75 p-3">
          {words.map((w) => {
            const checked = selected.includes(w.id);
            return (
              <label
                key={w.id}
                className="flex cursor-pointer items-center gap-2 rounded-xl border border-border/70 bg-card/80 px-3 py-1.5 text-sm transition-colors hover:border-primary/50"
              >
                <Checkbox
                  checked={checked}
                  disabled={!checked && chosen.length >= 20}
                  onCheckedChange={(v) => setSelected((s) => (v ? [...s, w.id] : s.filter((id) => id !== w.id)))}
                />
                <span dir="auto" className="font-read text-base">{w.word}</span>
              </label>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t("ამ ენაზე შენახული სიტყვები ჯერ არ გაქვს.")}</p>
      )}

      {!settings.aiConsent && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border/60 bg-secondary/70 px-3 py-2 text-xs text-muted-foreground">
          <span>{t("მოთხრობის შესაქმნელად ჩართე AI დამუშავება.")}</span>
          <Link to="/settings" className="font-medium text-primary underline">{t("ჩართვა")}</Link>
        </div>
      )}

      <Button
        className="rounded-full bg-gold shadow-glow"
        disabled={busy || !chosen.length || !settings.aiConsent}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const r = await call({ data: { words: chosen.map((w) => w.word), language, level, topic } });
            if (r.error) setError(r.error);
            else setStory(r.text);
          } catch {
            setError(t("მოთხრობის შექმნა ვერ მოხერხდა."));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? <Loader2 className="animate-spin" /> : <Sparkles />}
        {t("მოთხრობის შექმნა")} · {chosen.length}/20
      </Button>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      {story && (
        <div className="space-y-4 rounded-2xl border border-primary/25 bg-background-alt/75 p-4">
          <p dir="auto" className="whitespace-pre-wrap font-read text-xl leading-loose">{story}</p>
          <Button
            className="rounded-full bg-gold"
            onClick={() => {
              sendToReader(story);
              void nav({ to: "/read" });
            }}
          >
            <BookOpen /> {t("მკითხველში გახსნა")}
          </Button>
        </div>
      )}
    </section>
  );
}
