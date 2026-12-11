// Modern dropdown used everywhere instead of the native <select> (which opens the old system dialog on Android).
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type DropdownOption<V extends string> = { value: V; label: string; icon?: ReactNode };

export function Dropdown<V extends string>({ id, value, onChange, options, label, title, className, contentClassName, icon, triggerContent }: {
  id?: string; value: V; onChange: (v: V) => void; options: DropdownOption<V>[]; label: string; title?: string; className?: string; contentClassName?: string; icon?: ReactNode; triggerContent?: ReactNode;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as V)}>
      <SelectTrigger
        id={id}
        aria-label={label}
        title={title ?? label}
        className={cn(
          "h-9 w-auto min-w-0 gap-2 rounded-full border-border/70 bg-card/70 px-3.5 text-sm shadow-xs backdrop-blur-md transition-colors hover:bg-secondary focus:ring-2 focus:ring-ring [&>span]:truncate",
          className,
        )}
      >
        {icon}
        {triggerContent ?? <SelectValue />}
      </SelectTrigger>
      <SelectContent
        className={cn(
          "max-h-72 rounded-2xl border-border/70 bg-popover/95 p-1.5 shadow-2xl backdrop-blur-xl",
          contentClassName,
        )}
      >
        {options.map((o) => (
          <SelectItem
            key={o.value}
            value={o.value}
            className="min-h-10 cursor-pointer rounded-xl py-2.5 ps-3 pe-8 text-sm transition-colors focus:bg-primary/15 focus:text-foreground"
          >
            {o.icon ? <span className="inline-flex min-w-0 items-center gap-2">{o.icon}<span className="truncate">{o.label}</span></span> : o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
