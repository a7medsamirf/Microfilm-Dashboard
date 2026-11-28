import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function SectionHeading({
  id,
  icon: Icon,
  title,
  subtitle,
  action,
}: {
  id?: string;
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div id={id} className="flex scroll-mt-28 items-end justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <span className="bg-brand/10 text-brand grid size-9 shrink-0 place-items-center rounded-xl">
          <Icon className="size-4" />
        </span>
        <div>
          <h2 className="text-base font-extrabold leading-tight sm:text-lg">{title}</h2>
          {subtitle ? <p className="text-muted-foreground text-[11px] sm:text-xs">{subtitle}</p> : null}
        </div>
      </div>
      {action}
    </div>
  );
}
