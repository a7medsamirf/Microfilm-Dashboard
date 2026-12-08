"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Loader2, LogIn, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePrefs } from "@/components/prefs";
import { extraFor } from "@/components/vidiq/dashboard-extras-texts";

export type StudioState = "loading" | "ready" | "signin" | "setup" | "error";

/** One shape for every studio panel: mock, ready, or a clear reason it cannot be. */
export function useStudioJson<T>(path: string, days: number) {
  const [data, setData] = useState<T | null>(null);
  const [state, setState] = useState<StudioState>("loading");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setState("loading");
    setError("");
    try {
      const res = await fetch(`${path}?days=${days}`, { cache: "no-store" });
      if (res.status === 401) {
        setState("signin");
        return;
      }
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        data?: T;
        error?: string;
        detail?: string;
      };
      if (res.status === 400 && body.error === "setup") {
        setState("setup");
        return;
      }
      if (!res.ok || !body.ok || !body.data) throw new Error(body.detail || body.error || `HTTP ${res.status}`);
      setData(body.data);
      setState("ready");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setState("error");
    }
  }, [path, days]);

  useEffect(() => {
    void load();
  }, [load]);

  return { data, state, error, reload: load };
}

export function PanelNotice({
  state,
  errorText,
  onRetry,
}: {
  state: StudioState;
  errorText: string;
  onRetry: () => void;
}) {
  const { lang } = usePrefs();
  const x = extraFor(lang);

  if (state === "loading") {
    return (
      <div className="text-muted-foreground flex items-center gap-2 px-1 py-6 text-xs">
        <Loader2 className="size-4 animate-spin" />
        {x.loading}
      </div>
    );
  }
  if (state === "signin") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-xs">
        <span className="font-semibold">{x.signinNote}</span>
        <a href="/api/google/login">
          <Button size="sm">
            <LogIn className="size-3.5" />
            {x.signinBtn}
          </Button>
        </a>
      </div>
    );
  }
  if (state === "setup") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-xs">
        <span className="font-semibold">{x.setupNote}</span>
        <a href="/settings">
          <Button size="sm" variant="outline">
            {x.setupBtn}
          </Button>
        </a>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
      <span className="inline-flex items-start gap-2">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
        {errorText}
      </span>
      <Button size="sm" variant="outline" onClick={onRetry}>
        <RefreshCw className="size-3.5" />
        {x.retry}
      </Button>
    </div>
  );
}
