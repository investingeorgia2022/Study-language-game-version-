import { useT } from "@/lib/i18n";

const HINTS = [
  { letter: "ח", ipa: "/χ/", text: "ח — ხ: ჰაერი რბილად გაატარე ყელის უკანა ნაწილში." },
  { letter: "ע", ipa: "/ʕ/", text: "ע — ტრადიციულად ყელის ბგერაა; თანამედროვე ებრაულში ხშირად უხმოა. ნუ დაამატებ გ-ს." },
  { letter: "כ", ipa: "/χ/ · /k/", text: "כ — წერტილის გარეშე ხ, წერტილით כּ — კ; ბოლოში ך იგივე ხ-ს გამოსცემს." },
  { letter: "ר", ipa: "/ʁ/", text: "ר — რბილი რ ყელის უკანა ნაწილში; ენის წვერით ნათქვამი რ-ც მისაღებია." },
];

export function PhoneticHints({ text }: { text: string }) {
  const t = useT();
  const hints = HINTS.filter((h) => text.includes(h.letter) || (h.letter === "כ" && text.includes("ך")));
  if (hints.length === 0) return null;
  return <ul className="mt-4 space-y-2 border-t border-border/60 pt-3.5 text-sm text-muted-foreground">{hints.map((h) => <li key={h.letter}><span dir="ltr" className="me-2 font-mono text-xs text-primary">{h.ipa}</span>{t(h.text)}</li>)}</ul>;
}