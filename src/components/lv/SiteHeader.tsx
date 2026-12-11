import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  BookMarked,
  BookOpen,
  Brain,
  Dumbbell,
  FileCheck2,
  Gamepad2,
  GraduationCap,
  Home,
  Library,
  LogOut,
  MapPin,
  MonitorSmartphone,
  MoreHorizontal,
  ScanText,
  ScrollText,
  Settings2,
  Sparkles,
  Users,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useT } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { CourseSwitch } from "./CourseSwitch";
import { LangSwitch } from "./LangSwitch";
import { ThemeToggle } from "./ThemeToggle";

const primaryLinks = [
  { to: "/", label: "მთავარი", icon: Home },
  { to: "/read", label: "კითხვა", icon: BookOpen },
  { to: "/lesson", label: "გაკვეთილი", icon: Sparkles },
  { to: "/vocabulary", label: "ლექსიკონი", icon: Library },
  { to: "/practice", label: "პრაქტიკა", icon: Dumbbell },
  { to: "/games/wordquest", label: "WordQuest", icon: Gamepad2 },
  { to: "/intelligence", label: "ინტელექტი", icon: Brain },
  { to: "/library", label: "ბიბლიოთეკა", icon: ScrollText },
  { to: "/teacher", label: "მასწავლებელი", icon: GraduationCap },
  { to: "/family", label: "ოჯახი", icon: Users },
] as const;

const secondaryLinks = [
  { to: "/passport", label: "ენის პასპორტი", icon: FileCheck2 },
  { to: "/missions", label: "მისიები", icon: MapPin },
  { to: "/circles", label: "კლუბები", icon: BookMarked },
  { to: "/exchange", label: "გაცვლა", icon: ArrowLeftRight },
  { to: "/scan", label: "სკანირება", icon: ScanText },
  { to: "/screen", label: "ეკრანი", icon: MonitorSmartphone },
  { to: "/settings", label: "პარამეტრები", icon: Settings2 },
] as const;

const allLinks = [...primaryLinks, ...secondaryLinks];

const MOBILE_DIRECT = new Set<string>(["/lesson"]);

const MOBILE_MENU_LINKS = [
  { to: "/games/wordquest", label: "WordQuest", icon: Gamepad2 },
  { to: "/lesson", label: "გაკვეთილი", icon: Sparkles },
  { to: "/passport", label: "ენის პასპორტი", icon: FileCheck2 },
  { to: "/missions", label: "მისიები", icon: MapPin },
  { to: "/intelligence", label: "ინტელექტი", icon: Brain },
  { to: "/library", label: "ბიბლიოთეკა", icon: ScrollText },
  { to: "/scan", label: "სკანირება", icon: ScanText },
  { to: "/teacher", label: "მასწავლებელი", icon: GraduationCap },
  { to: "/family", label: "ოჯახი", icon: Users },
  { to: "/exchange", label: "გაცვლა", icon: ArrowLeftRight },
  { to: "/screen", label: "ეკრანი", icon: MonitorSmartphone },
  { to: "/settings", label: "პარამეტრები", icon: Settings2 },
] as const;

const TABLET_LINKS = new Set<string>([
  "/games/wordquest",
  "/lesson",
  "/intelligence",
  "/passport",
  "/scan",
  "/teacher",
  "/family",
  "/settings",
]);

export function SiteHeader() {
  const t = useT();
  const navigate = useNavigate();
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const requestLogout = () => {
    setLogoutConfirmOpen(true);
  };

  const handleConfirmLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const { error } = await supabase.auth.signOut();

      if (error) {
        console.error("Logout error:", error.message);
        return;
      }

      setLogoutConfirmOpen(false);
      await navigate({ to: "/auth" });
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <>
      {/* Desktop sidebar navigation */}
      <aside
        aria-label={t("მთავარი ნავიგაცია")}
        className="fixed inset-y-0 start-0 z-40 hidden w-60 flex-col border-e border-border bg-sidebar/95 backdrop-blur-xl lg:flex print:hidden"
      >
        <div className="flex h-16 items-center gap-3 border-b border-border px-5">
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-gold font-display text-base font-extrabold text-primary-foreground shadow-glow">
              {t("ლ")}
            </span>
            <span className="truncate font-display text-lg font-semibold tracking-tight text-foreground">
              LinguaVision
            </span>
          </Link>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          <div className="space-y-1">
            {primaryLinks.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                activeOptions={{ exact: to === "/" }}
                className="group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:bg-secondary/70 hover:text-foreground data-[status=active]:bg-secondary data-[status=active]:text-foreground data-[status=active]:shadow-[inset_0_0_0_1px_var(--border)]"
              >
                <Icon className="h-4 w-4 shrink-0 text-subtle transition-colors group-hover:text-foreground group-data-[status=active]:text-primary" />
                <span className="truncate">{t(label)}</span>
              </Link>
            ))}
          </div>

          <div className="border-t border-border pt-4 space-y-1">
            {secondaryLinks.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                activeOptions={{ exact: false }}
                className="group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:bg-secondary/70 hover:text-foreground data-[status=active]:bg-secondary data-[status=active]:text-foreground data-[status=active]:shadow-[inset_0_0_0_1px_var(--border)]"
              >
                <Icon className="h-4 w-4 shrink-0 text-subtle transition-colors group-hover:text-foreground group-data-[status=active]:text-primary" />
                <span className="truncate">{t(label)}</span>
              </Link>
            ))}
          </div>
        </nav>

        <div className="flex items-center justify-between gap-1.5 border-t border-border px-3 py-3">
          <button
            type="button"
            onClick={requestLogout}
            className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-muted-foreground hover:bg-secondary hover:text-destructive"
          >
            <LogOut className="h-4 w-4" />
            <span>{t("გასვლა")}</span>
          </button>

          <CourseSwitch />
          <div className="flex items-center gap-1">
            <LangSwitch />
            <ThemeToggle />
          </div>
        </div>
      </aside>

      {/* Mobile & Tablet header */}
      <header className="fixed inset-x-0 top-0 z-40 transform-gpu border-b border-border bg-sidebar/95 pt-[env(safe-area-inset-top)] backdrop-blur-xl lg:hidden print:hidden">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-1.5 px-3 pe-3.5 sm:h-12 sm:gap-3 sm:px-4">
          <Link to="/" className="flex min-h-10 min-w-0 shrink items-center gap-1.5 min-[390px]:gap-2">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-gold font-display text-base font-extrabold text-primary-foreground shadow-glow">
              {t("ლ")}
            </span>
            <span className="truncate font-display text-[14px] font-semibold tracking-tight min-[390px]:text-[15px] sm:text-lg">
              LinguaVision
            </span>
          </Link>

          <nav className="flex shrink-0 items-center gap-0.5 min-[390px]:gap-1">
            {allLinks.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                aria-label={t(label)}
                activeOptions={{ exact: to === "/" }}
                title={t(label)}
                className={`${
                  MOBILE_DIRECT.has(to)
                    ? "hidden min-[400px]:grid"
                    : TABLET_LINKS.has(to)
                      ? "hidden sm:grid"
                      : "hidden md:grid"
                } h-9 w-9 place-items-center rounded-xl text-sm text-muted-foreground transition-colors hover:bg-secondary/70 hover:text-foreground data-[status=active]:bg-secondary data-[status=active]:text-primary sm:h-9 sm:w-9`}
              >
                <Icon className="h-4 w-4 shrink-0" />
              </Link>
            ))}

            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={t("მთავარი ნავიგაცია")}
                className="grid h-10 w-9 shrink-0 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-secondary/70 hover:text-foreground data-[state=open]:bg-secondary data-[state=open]:text-foreground sm:hidden"
              >
                <MoreHorizontal className="h-4 w-4" />
              </DropdownMenuTrigger>

              <DropdownMenuContent
                align="end"
                className="min-w-48 rounded-2xl glass p-1.5"
              >
                {MOBILE_MENU_LINKS.map(({ to, label, icon: Icon }) => (
                  <DropdownMenuItem
                    key={to}
                    asChild
                    className="cursor-pointer rounded-xl px-3 py-2.5"
                  >
                    <Link to={to} className="flex items-center gap-3 text-sm font-medium">
                      <Icon className="h-4 w-4 shrink-0 text-primary" />
                      <span>{t(label)}</span>
                    </Link>
                  </DropdownMenuItem>
                ))}

                <DropdownMenuItem
                  onSelect={requestLogout}
                  className="cursor-pointer rounded-xl px-3 py-2.5 text-destructive"
                >
                  <LogOut className="h-4 w-4 shrink-0" />
                  <span>{t("გასვლა")}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <CourseSwitch compact />
            <LangSwitch />
            <ThemeToggle />

            <button
              type="button"
              onClick={requestLogout}
              aria-label={t("გასვლა")}
              title={t("გასვლა")}
              className="ms-0.5 me-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border/60 bg-secondary/50 text-muted-foreground transition-colors hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive active:scale-95 sm:h-9 sm:w-9"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </nav>
        </div>
      </header>

      <AlertDialog open={logoutConfirmOpen} onOpenChange={setLogoutConfirmOpen}>
        <AlertDialogContent className="max-w-sm rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("აპლიკაციიდან გასვლა?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("ნამდვილად გსურთ აპლიკაციიდან გასვლა?")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl" disabled={signingOut}>
              {t("გაუქმება")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={signingOut}
              onClick={(ev) => {
                ev.preventDefault();
                void handleConfirmLogout();
              }}
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {signingOut ? t("გასვლა...") : t("გასვლა")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
