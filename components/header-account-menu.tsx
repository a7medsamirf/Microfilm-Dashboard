"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, Languages, Moon, RefreshCw, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePrefs } from "@/components/prefs";
import type { HeaderAccount } from "@/lib/header-account";

const PANEL_ID = "header-account-menu";

const ROW =
  "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-start text-sm font-semibold transition-colors outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60";

/**
 * The channel's own YouTube picture, with the same first-letter fallback the video cards
 * use, so a blocked image or a channel we never read still shows something.
 */
function Avatar({ account, className }: { account: HeaderAccount; className?: string }) {
  const { t } = usePrefs();
  const [failed, setFailed] = useState(false);
  const title = (account.channel?.title ?? "").trim();
  const src = (account.channel?.thumbnail ?? "").trim();
  const letter = (title || t("app.channel")).trim().charAt(0) || "؟";
  return (
    <span
      className={cn(
        "bg-muted text-muted-foreground grid size-full shrink-0 place-items-center overflow-hidden rounded-full text-[11px] font-extrabold",
        className,
      )}
    >
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={title} onError={() => setFailed(true)} className="size-full object-cover" />
      ) : (
        letter
      )}
    </span>
  );
}

/**
 * The account menu at the inline end of the header.
 *
 * It carries the theme and language controls (the header no longer shows its own
 * buttons for them) plus the things that belong to the account: the channel list,
 * settings, and signing in or out of Google.
 */
export function HeaderAccountMenu({ account }: { account: HeaderAccount }) {
  const { t, dark, toggleLang, toggleTheme } = usePrefs();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const switchChannel = useCallback(
    async (channelId: string) => {
      if (busy) return;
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
      } catch {
        /* the row stays as it was, and the next tap retries */
      } finally {
        setBusy(null);
      }
    },
    [busy, router],
  );

  const channel = account.channel;
  const name = channel
    ? channel.title.trim() || (channel.handle ?? "").trim() || t("acct.channelLabel")
    : t("app.channel");
  // The channel, not an address: its handle, or its id when the handle was never read.
  const sub = channel ? (channel.handle ?? "").trim() || channel.id : t("acct.noChannel");
  const multi = account.channels.length > 1;

  return (
    <div ref={box} className="relative">
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={PANEL_ID}
        aria-label={t("acct.open")}
        title={name}
        className={cn(
          "text-muted-foreground grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-muted text-[11px] font-extrabold ring-1 ring-border outline-none transition hover:ring-brand/60 focus-visible:ring-2 focus-visible:ring-ring/60",
          open && "ring-2 ring-brand/70",
        )}
      >
        <Avatar account={account} />
      </button>

      {open ? (
        <div
          id={PANEL_ID}
          aria-label={t("acct.menu")}
          className="bg-card absolute end-0 top-full z-50 mt-2 w-[min(18rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-border shadow-2xl"
        >
          <div className="max-h-[min(70vh,32rem)] overflow-y-auto">
            <div className="flex items-center gap-3 px-4 py-3.5">
              <Avatar account={account} className="size-11 text-sm" />
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold">{name}</p>
                <p dir="ltr" className="text-muted-foreground truncate text-[11px] font-semibold">
                  {sub}
                </p>
              </div>
            </div>

            <div className="border-t border-border/70 p-1.5">
              {multi ? (
                <>
                  <p className="text-muted-foreground px-2 pt-1 pb-1 text-[10px] font-bold">{t("acct.channels")}</p>
                  {account.channels.map((row) => {
                    const active = row.id === channel?.id;
                    return (
                      <button
                        key={row.id}
                        type="button"
                        disabled={active || busy !== null}
                        onClick={() => switchChannel(row.id)}
                        className={cn(ROW, active ? "bg-brand/10 text-brand" : "disabled:opacity-60")}
                      >
                        <span className="min-w-0 flex-1 truncate">{row.title || row.id}</span>
                        {active ? (
                          <Check className="size-3.5 shrink-0" />
                        ) : busy === row.id ? (
                          <RefreshCw className="size-3.5 shrink-0 animate-spin" />
                        ) : null}
                      </button>
                    );
                  })}
                </>
              ) : null}
              <Link href="/settings" onClick={() => setOpen(false)} className={ROW}>
                {t("acct.settings")}
              </Link>
            </div>

            <div className="border-t border-border/70 p-1.5">
              <button
                type="button"
                onClick={toggleTheme}
                className={ROW}
                aria-label={t(dark ? "header.theme.toLight" : "header.theme.toDark")}
              >
                <span className="min-w-0 flex-1 truncate">{t("acct.mode")}</span>
                <span className="bg-muted text-muted-foreground flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold">
                  {dark ? <Moon className="size-3" /> : <Sun className="size-3" />}
                  {t(dark ? "acct.mode.dark" : "acct.mode.light")}
                </span>
              </button>
              <button type="button" onClick={toggleLang} className={ROW}>
                <span className="min-w-0 flex-1 truncate">{t("acct.language")}</span>
                <span className="bg-muted text-muted-foreground flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold">
                  <Languages className="size-3" />
                  {t("acct.langNow")}
                </span>
              </button>
            </div>

            <div className="border-t border-border/70 p-1.5">
              {account.signedIn ? (
                <form action="/api/google/logout" method="post">
                  <button type="submit" className={cn(ROW, "text-danger hover:bg-danger/10")}>
                    {t("acct.signOut")}
                  </button>
                </form>
              ) : (
                <a href="/api/google/login" className={ROW}>
                  {t("acct.signIn")}
                </a>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
