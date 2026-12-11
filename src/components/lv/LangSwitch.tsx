import { Check, Globe } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { UI_LANGS, useT, useUiLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Interface language menu in the header: Georgian, English, Hebrew. */
export function LangSwitch() {
  const { lang, setLang } = useUiLang();
  const t = useT();
  const current = UI_LANGS.find((l) => l.id === lang) ?? UI_LANGS[0]!;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={t("ინტერფეისის ენა")} title={t("ინტერფეისის ენა")} className="press flex h-10 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground data-[state=open]:bg-secondary data-[state=open]:text-foreground sm:h-8">
        <Globe className="h-4 w-4" />
        <span data-testid="lang-current">{current.short}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44 rounded-2xl glass p-1.5">
        {UI_LANGS.map((l) => (
          <DropdownMenuItem key={l.id} onSelect={() => setLang(l.id)} className={cn("flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5", l.id === lang && "bg-secondary")}>
            <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold", l.id === lang ? "bg-gold text-primary-foreground shadow-glow" : "bg-secondary text-muted-foreground")}>{l.short}</span>
            <span className="min-w-0 flex-1 truncate font-medium" lang={l.id}>{l.name}</span>
            {l.id === lang && <Check className="h-4 w-4 shrink-0 text-verified" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
