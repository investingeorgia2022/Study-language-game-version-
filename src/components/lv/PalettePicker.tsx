// Colour palette choice for Settings. Reads the palette only after mount (it lives on <html>), so the server render stays neutral.
import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { useT } from "@/lib/i18n";
import { applyPalette, currentPalette, type Palette } from "@/lib/theme";
import { cn } from "@/lib/utils";

const OPTIONS: { id: Palette; label: string; swatch: string[] }[] = [
  { id: "slate", label: "გრაფიტი და ოქრო", swatch: ["#101115", "#E8C783", "#1B1C22"] },
  { id: "ocean", label: "ღრმა ოკეანე", swatch: ["#13233a", "#6fb3dc", "#e6eef5"] },
  { id: "emerald", label: "ზურმუხტი", swatch: ["#13261f", "#5fc39a", "#e5f1ec"] },
  { id: "mono", label: "მონოქრომი", swatch: ["#1f1f1f", "#e8e8e8", "#8a8a8a"] },
  { id: "original", label: "ორიგინალი (ფერადი)", swatch: ["#1b1838", "#f0c050", "#b57edc"] },
];

export function PalettePicker() {
  const t = useT();
  const [active, setActive] = useState<Palette | null>(null);
  useEffect(() => { setActive(currentPalette()); }, []);
  return (
    <div role="radiogroup" aria-label={t("ფერები")} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {OPTIONS.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={active === o.id}
          onClick={() => { applyPalette(o.id); setActive(o.id); }}
          className={cn("press relative flex flex-col gap-3 rounded-2xl border p-4 text-left transition-colors", active === o.id ? "border-primary bg-primary/10" : "bg-card/50 hover:bg-secondary")}>
          <span className="flex">{o.swatch.map((c) => <span key={c} className="-mr-2 h-7 w-7 rounded-full border-2 border-background" style={{ background: c }} />)}</span>
          <span className="text-sm font-medium">{t(o.label)}</span>
          {active === o.id && <Check className="absolute right-3 top-3 h-4 w-4 text-primary" />}
        </button>
      ))}
    </div>
  );
}
