"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Plus, Tv } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePrefs } from "@/components/prefs";

interface Channel {
  id: string;
  title: string;
  handle?: string;
  email: string;
}
interface Payload {
  accounts: Array<{ email: string; name: string | null; brand: boolean; channels: Array<{ id: string; title: string }> }>;
  channels: Channel[];
  active: { id: string; title: string } | null;
}

/**
 * Channel switcher. The list comes from what each signed-in account could read at
 * sign-in time, so opening the menu and switching cost no YouTube quota at all.
 */
export function ChannelSwitcher({ className }: { className?: string }) {
  const { t } = usePrefs();
  const router = useRouter();
  const [data, setData] = useState<Payload | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/channels", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: Payload | null) => {
        if (alive) setData(json);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  async function pick(channelId: string) {
    setBusy(channelId);
    try {
      const res = await fetch("/api/channel", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ channelId }),
      });
      if (res.ok) {
        setOpen(false);
        router.refresh();
      }
    } finally {
      setBusy(null);
    }
  }

  // Nothing to switch between: the owner has not signed in, or only one channel exists.
  if (!data || data.channels.length === 0) return null;

  const active = data.active ?? data.channels[0];
  const single = data.channels.length === 1;

  return (
    <div ref={box} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={t("chan.switch")}
        aria-expanded={open}
        className="bg-muted/60 hover:bg-muted flex w-full items-center gap-2 rounded-xl px-3 py-2 text-start transition-colors"
      >
        <Tv className="text-brand size-4 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="text-muted-foreground block text-[10px] font-semibold">{t("chan.label")}</span>
          <span className="block truncate text-xs font-extrabold">{active.title || active.id}</span>
        </span>
        <ChevronDown className={cn("size-3.5 shrink-0 transition-transform", open && "rotate-180")} />
      </button>

      {open ? (
        <div className="bg-card absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-xl border border-border shadow-xl">
          <div className="max-h-72 overflow-y-auto p-1">
            {data.accounts.map((account) => (
              <div key={account.email} className="py-1">
                <p className="text-muted-foreground truncate px-2 py-1 text-[10px] font-semibold" dir="ltr">
                  {account.email}
                </p>
                {account.channels.map((channel) => {
                  const isActive = channel.id === active.id;
                  return (
                    <button
                      key={channel.id}
                      type="button"
                      disabled={busy !== null || isActive}
                      onClick={() => pick(channel.id)}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start text-xs font-semibold transition-colors",
                        isActive ? "text-brand bg-brand/10" : "hover:bg-muted",
                      )}
                    >
                      <span className="min-w-0 flex-1 truncate">{channel.title || channel.id}</span>
                      {isActive ? <Check className="size-3.5 shrink-0" /> : null}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <a
            href="/api/google/login"
            className="text-muted-foreground hover:text-foreground flex items-center gap-2 border-t border-border/70 px-3 py-2 text-[11px] font-semibold"
          >
            <Plus className="size-3.5" /> {t("chan.add")}
          </a>
          {single ? <p className="text-muted-foreground border-t border-border/70 px-3 py-2 text-[10px] leading-relaxed">{t("chan.single")}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
