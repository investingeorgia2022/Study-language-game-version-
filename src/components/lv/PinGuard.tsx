import { useT } from "@/lib/i18n";
// Parent PIN check before sensitive changes. With no PIN set, changes go straight through.
import { useState, type ReactNode } from "react";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { parentVerified, verifyParentPin } from "@/lib/profiles";

/** `guard(action)` runs the action now, or after the parent PIN is entered. Render `dialog` once in the page. */
export function usePinGuard(): { guard: (action: () => void) => void; dialog: ReactNode } {
  const t = useT();
  const [pending, setPending] = useState<(() => void) | null>(null);
  const [pin, setPin] = useState("");
  const [wrong, setWrong] = useState(false);
  const close = () => { setPending(null); setPin(""); setWrong(false); };
  const guard = (action: () => void) => { if (parentVerified()) action(); else setPending(() => action); };
  const submit = () => {
    if (!verifyParentPin(pin)) { setWrong(true); return; }
    const action = pending;
    close();
    action?.();
  };
  const dialog = (
    <Dialog open={pending !== null} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="max-w-sm rounded-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-xl"><Lock className="h-5 w-5 text-primary" /> {t("მშობლის PIN")}</DialogTitle>
          <DialogDescription>{t("ამ ცვლილებას მშობლის დადასტურება სჭირდება.")}</DialogDescription>
        </DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <Input autoFocus type="password" inputMode="numeric" autoComplete="off" maxLength={6} aria-label={t("მშობლის PIN")} aria-invalid={wrong} value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, "")); setWrong(false); }} className="text-center text-2xl tracking-[0.5em]" />
          {wrong && <p role="alert" className="text-sm text-destructive">{t("არასწორი PIN")}</p>}
          <Button type="submit" className="w-full rounded-full bg-gold" disabled={pin.length < 4}>{t("დადასტურება")}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
  return { guard, dialog };
}
