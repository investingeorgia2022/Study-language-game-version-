import { Link } from "@tanstack/react-router";
import { useT } from "@/lib/i18n";
import { BookMarked, BookOpen, Dumbbell, Home, Library } from "lucide-react";

const items = [
  { to: "/", label: "მთავარი", icon: Home },
  { to: "/read", label: "კითხვა", icon: BookOpen },
  { to: "/practice", label: "პრაქტიკა", icon: Dumbbell },
  { to: "/vocabulary", label: "ლექსიკონი", icon: Library },
  { to: "/circles", label: "კლუბები", icon: BookMarked },
] as const;

/** Mobile bottom navigation; hidden from md up, where the header/sidebar shows all links. */
export function BottomNav() {
  const t = useT();
  return (
    <nav
      aria-label={t("მთავარი ნავიგაცია")}
      className="fixed inset-x-0 bottom-0 z-40 transform-gpu px-2.5 pb-[max(0.7rem,env(safe-area-inset-bottom))] md:hidden print:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 gap-0.5 rounded-2xl border border-border bg-sidebar/95 p-1 shadow-[0_14px_34px_-8px_rgb(0_0_0/0.75)] backdrop-blur-xl">
        {items.map(({ to, label, icon: Icon }) => (
          <li key={to} className="min-w-0">
            <Link
              to={to}
              activeOptions={{ exact: to === "/" }}
              className="group flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-subtle transition-colors duration-150 hover:text-foreground data-[status=active]:text-primary"
            >
              <span className="grid h-7 w-10 place-items-center rounded-xl transition-all duration-150 group-data-[status=active]:bg-gold group-data-[status=active]:text-primary-foreground group-data-[status=active]:shadow-glow">
                <Icon className="h-[17px] w-[17px]" />
              </span>
              <span className="max-w-full truncate px-0.5 text-[10px] font-medium leading-tight">
                {t(label)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
