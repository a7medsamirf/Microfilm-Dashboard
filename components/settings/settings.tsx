"use client";

import { useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  BarChart3,
  Check,
  Copy,
  Database,
  ExternalLink,
  Eye,
  FileText,
  KeyRound,
  LogIn,
  LogOut,
  Play,
  Plug,
  RefreshCw,
  ShieldCheck,
  Video,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { usePrefs } from "@/components/prefs";
import { Plus, Tv } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SettingsState } from "@/lib/settings";
import { PagesSection } from "@/components/settings/pages-section";
import { settingsTexts } from "@/components/settings/texts";
import { fmtNumber } from "@/lib/format";

type Tone = "ok" | "missing" | "partial" | "mock" | "idle";

const TONE_VARIANT: Record<Tone, "success" | "danger" | "warning" | "secondary"> = {
  ok: "success",
  missing: "danger",
  partial: "warning",
  mock: "warning",
  idle: "secondary",
};

function ToneBadge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <Badge variant={TONE_VARIANT[tone]}>{children}</Badge>;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-border/60 py-2 text-xs first:border-t-0">
      <span className="text-muted-foreground font-semibold">{label}</span>
      <span className="min-w-0 text-end font-semibold">{children}</span>
    </div>
  );
}

function Mono({ children }: { children: React.ReactNode }) {
  return (
    <span dir="ltr" className="break-all font-mono text-[11px]">
      {children}
    </span>
  );
}

function CopyButton({ text, label, doneLabel }: { text: string; label: string; doneLabel: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          window.setTimeout(() => setDone(false), 1600);
        } catch {
          setDone(false);
        }
      }}
    >
      {done ? <Check /> : <Copy />}
      {done ? doneLabel : label}
    </Button>
  );
}

interface TestResult {
  ok: boolean;
  code: string;
  status?: number;
  detail?: string;
  channel?: { title: string; subscribers: number | null };
}

function fill(s: string, vars: Record<string, string | number>) {
  let out = s;
  for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
  return out;
}

function TestBox({
  result,
  busy,
  onTest,
  labels,
}: {
  result?: TestResult;
  busy: boolean;
  onTest: () => void;
  labels: { test: string; testing: string; notTested: string; codes: Record<string, string>; channelResolved: string; reportingJobs: string };
}) {
  const isCount = !!result?.detail && /^\d+$/.test(result.detail);
  return (
    <div className="space-y-1">
      <Button size="sm" variant="outline" onClick={onTest} disabled={busy}>
        {busy ? <RefreshCw className="animate-spin" /> : <Play />}
        {busy ? labels.testing : labels.test}
      </Button>
      {result ? (
        <p className={cn("text-[11px] font-semibold", result.ok ? "text-success" : "text-danger")}>
          {labels.codes[result.code] ?? result.code}
          {result.channel
            ? ` · ${fill(labels.channelResolved, { t: result.channel.title, n: result.channel.subscribers ?? "—" })}`
            : null}
          {result.ok && isCount ? ` · ${fill(labels.reportingJobs, { n: result.detail as string })}` : null}
        </p>
      ) : (
        <p className="text-muted-foreground text-[11px]">{labels.notTested}</p>
      )}
      {result?.detail && !isCount ? (
        <p dir="ltr" className="text-muted-foreground line-clamp-2 font-mono text-[10px]">
          {(result.detail || "").slice(0, 180)}
        </p>
      ) : null}
    </div>
  );
}

function IntegrationCard({
  icon: Icon,
  title,
  body,
  tone,
  toneLabel,
  children,
}: {
  icon: typeof KeyRound;
  title: string;
  body: string;
  tone: Tone;
  toneLabel: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent className="space-y-2 p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="bg-brand/10 text-brand grid size-9 shrink-0 place-items-center rounded-xl">
              <Icon className="size-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold">{title}</h2>
              <p className="text-muted-foreground text-[11px] leading-relaxed">{body}</p>
            </div>
          </div>
          <ToneBadge tone={tone}>{toneLabel}</ToneBadge>
        </div>
        <div>{children}</div>
      </CardContent>
    </Card>
  );
}

export function Settings({
  state,
  envList,
  hiddenPages = [],
}: {
  state: SettingsState;
  envList: string;
  /** Pages switched off in the side menu, from the `pages` cookie. */
  hiddenPages?: string[];
}) {
  const { lang, t } = usePrefs();
  const x = settingsTexts[lang];
  const [busy, setBusy] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, TestResult>>({});

  async function runTest(target: "youtube" | "analytics" | "reporting" | "reach") {
    setBusy(target);
    try {
      const res = await fetch("/api/settings/test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ target }),
      });
      const json = (await res.json()) as TestResult;
      setResults((r) => ({ ...r, [target]: json }));
    } catch {
      setResults((r) => ({ ...r, [target]: { ok: false, code: "network" } }));
    } finally {
      setBusy(null);
    }
  }

  async function removeAccount(email: string) {
    setBusy(`rm:${email}`);
    try {
      const res = await fetch("/api/channel/remove", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (res.ok) {
        window.location.reload();
        return;
      }
    } finally {
      setBusy(null);
    }
  }

  const ytTone: Tone = state.mock ? "mock" : state.youtube.keyPresent ? "ok" : "missing";
  const googleTone: Tone = !state.google.ready ? "missing" : state.google.sessionEmail ? "ok" : "partial";
  const testLabels = {
    test: x.test,
    testing: x.testing,
    notTested: x.notTested,
    codes: x.testCodes,
    channelResolved: x.channelResolved,
    reportingJobs: x.reportingJobs,
  };
  const toneFor = (key: string): { tone: Tone; label: string } => {
    const r = results[key];
    if (!r) return { tone: "idle", label: x.notTested };
    return { tone: r.ok ? "ok" : "missing", label: r.ok ? x.ok : x.missing };
  };
  const analytics = toneFor("analytics");
  const reporting = toneFor("reporting");
  const reach = toneFor("reach");

  const checks = [
    !state.google.clientIdPresent || !state.google.clientSecretPresent ? x.checkClient : null,
    !state.google.ownerPresent ? x.checkOwner : null,
    x.checkRedirect,
    !state.youtube.keyPresent ? x.checkYoutubeKey : null,
    !state.youtube.channelId && !state.youtube.channelHandle ? x.checkChannel : null,
    !state.google.sessionEmail ? x.checkSignIn : null,
  ].filter(Boolean) as string[];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold sm:text-2xl">{x.title}</h1>
          <p className="text-muted-foreground text-xs sm:text-sm">{x.subtitle}</p>
        </div>
        <a href="/settings">
          <Button size="sm" variant="outline">
            <RefreshCw /> {x.refresh}
          </Button>
        </a>
      </div>

      <PagesSection hidden={hiddenPages} />

      <Card className="border-brand/30 bg-brand/5">
        <CardContent className="space-y-3 p-5">
          <h2 className="flex items-center gap-2 text-sm font-extrabold">
            <ShieldCheck className="text-brand size-4" /> {x.noteTitle}
          </h2>
          <p className="text-muted-foreground text-xs leading-relaxed">{x.noteBody}</p>
          <div className="rounded-xl border border-border/70 bg-card/70 p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold">{x.envListTitle}</span>
              <CopyButton text={envList} label={x.copyEnv} doneLabel={x.copied} />
            </div>
            <pre dir="ltr" className="text-muted-foreground overflow-x-auto font-mono text-[11px] leading-relaxed">
              {envList}
            </pre>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-2 p-5">
          <h2 className="flex items-center gap-2 text-sm font-extrabold">
            <Database className="text-brand size-4" /> {x.cacheTitle}
          </h2>
          <p className="text-muted-foreground text-xs leading-relaxed">{x.cacheBody}</p>
          <div>
            <Row label={x.cacheStore}>
              <ToneBadge tone={state.cache.kv ? "ok" : "partial"}>
                {state.cache.kv ? `${x.cacheStoreOn} · ${state.cache.provider ?? "kv"}` : x.cacheStoreOff}
              </ToneBadge>
            </Row>
            <Row label={x.cacheTtl}>{x.cacheHours(state.cache.ttlHours)}</Row>
            <Row label={x.cacheLimit}>{fmtNumber(state.cache.dailyLimit, lang)}</Row>
          </div>
          <p className="text-muted-foreground text-[11px]">{x.cacheHint}</p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-2 p-5">
          <h2 className="flex items-center gap-2 text-sm font-extrabold">
            <AlertTriangle className="text-warning size-4" /> {x.checkTitle}
          </h2>
          {checks.length ? (
            <ol className="space-y-1.5 text-xs leading-relaxed">
              {checks.map((c, i) => (
                <li key={i} className="flex gap-2">
                  <span className="bg-warning/15 text-warning grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold">
                    {i + 1}
                  </span>
                  <span>{c}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-success flex items-center gap-2 text-xs font-semibold">
              <BadgeCheck className="size-4" /> {x.checkAllDone}
            </p>
          )}
          <div className="space-y-1 border-t border-border/60 pt-2">
            <p className="text-muted-foreground text-[11px] font-semibold">{x.redirectTitle}</p>
            <div className="flex flex-wrap items-center gap-2">
              <code dir="ltr" className="bg-muted rounded-lg px-2 py-1 font-mono text-[11px] break-all">
                {state.google.callbackUrl || "—"}
              </code>
              <CopyButton text={state.google.callbackUrl} label={x.copy} doneLabel={x.copied} />
            </div>
            <p className="text-muted-foreground text-[11px]">{x.redirectHint}</p>
            <p className="text-muted-foreground text-[11px]">
              {state.google.redirectUriFromEnv ? x.redirectFromEnv : x.redirectAuto}
            </p>
          </div>
        </CardContent>
      </Card>

      <IntegrationCard
        icon={Video}
        title={x.ytTitle}
        body={x.ytBody}
        tone={ytTone}
        toneLabel={state.mock ? x.mock : state.youtube.keyPresent ? x.ok : x.missing}
      >
        <div>
          <Row label={x.ytKey}>
            {state.youtube.keyPresent ? <ToneBadge tone="ok">{x.present}</ToneBadge> : <ToneBadge tone="missing">{x.absent}</ToneBadge>}
          </Row>
          <Row label={x.ytChannel}>
            {state.youtube.channelId || state.youtube.channelHandle ? (
              <span className="flex flex-wrap items-center justify-end gap-1.5">
                {state.youtube.channelTitle ? (
                  <span className="text-xs font-bold">{state.youtube.channelTitle}</span>
                ) : null}
                <Mono>{state.youtube.channelHandle || state.youtube.channelId}</Mono>
                {state.youtube.channelSource ? (
                  <ToneBadge tone={state.youtube.channelSource === "env-id" ? "partial" : "ok"}>
                    {state.youtube.channelSource === "env-id"
                      ? x.ytChannelEnv
                      : state.youtube.channelSource === "cache"
                        ? x.ytChannelCached
                        : x.ytChannelAuto}
                  </ToneBadge>
                ) : null}
              </span>
            ) : (
              <span className="text-muted-foreground font-normal">{x.ytChannelNone}</span>
            )}
          </Row>
          <Row label={x.ytCompetitors}>{state.youtube.competitorCount}</Row>
          {state.youtube.mock ? <p className="text-warning pt-1 text-[11px] font-semibold">{x.ytMockOn}</p> : null}
          <div className="pt-2">
            <TestBox
              result={results.youtube}
              busy={busy === "youtube"}
              onTest={() => runTest("youtube")}
              labels={testLabels}
            />
          </div>
        </div>
      </IntegrationCard>

      <Card id="accounts" className="scroll-mt-24">
        <CardContent className="space-y-2 p-5">
          <h2 className="flex items-center gap-2 text-sm font-extrabold">
            <Tv className="text-brand size-4" /> {t("chan.accounts")}
          </h2>
          <p className="text-muted-foreground text-xs leading-relaxed">{t("chan.accountsHint")}</p>
          {state.accounts.list.length ? (
            <div className="space-y-2">
              {state.accounts.list.map((account) => (
                <div key={account.email} className="rounded-xl border border-border/70 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold" dir="ltr">
                      {account.email}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => removeAccount(account.email)}
                      disabled={busy === `rm:${account.email}`}
                    >
                      {t("chan.remove")}
                    </Button>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {account.channels.length ? (
                      account.channels.map((channel) => (
                        <span
                          key={channel.id}
                          className={cn(
                            "rounded-lg px-2 py-1 text-[11px] font-semibold",
                            channel.id === state.accounts.activeChannelId
                              ? "bg-brand/12 text-brand"
                              : "bg-muted text-muted-foreground",
                          )}
                        >
                          {channel.title || channel.id}
                          {channel.id === state.accounts.activeChannelId ? ` · ${t("chan.activeBadge")}` : ""}
                        </span>
                      ))
                    ) : (
                      <span className="text-muted-foreground text-[11px]">{x.ytChannelNone}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground text-xs">{t("chan.empty")}</p>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <a href="/api/google/login">
              <Button size="sm" variant="outline">
                <Plus /> {t("chan.add")}
              </Button>
            </a>
            <span className="text-muted-foreground text-[11px]">
              {state.accounts.list.length} / {state.accounts.max}
            </span>
          </div>
        </CardContent>
      </Card>

      <IntegrationCard
        icon={KeyRound}
        title={x.googTitle}
        body={x.googBody}
        tone={googleTone}
        toneLabel={!state.google.ready ? x.missing : state.google.sessionEmail ? x.ok : x.partial}
      >
        <div>
          <Row label={x.clientId}>
            {state.google.clientIdPresent ? (
              <Mono>{state.google.clientIdHint}</Mono>
            ) : (
              <ToneBadge tone="missing">{x.absent}</ToneBadge>
            )}
          </Row>
          <Row label={x.clientSecret}>
            {state.google.clientSecretPresent ? <ToneBadge tone="ok">{x.present}</ToneBadge> : <ToneBadge tone="missing">{x.absent}</ToneBadge>}
          </Row>
          <Row label={x.ownerEmail}>
            {state.google.ownersMasked.length ? (
              <Mono>{state.google.ownersMasked.join(" , ")}</Mono>
            ) : (
              <ToneBadge tone="missing">{x.absent}</ToneBadge>
            )}
          </Row>

          <Row label={x.signedIn}>
            {state.google.sessionEmail ? <Mono>{state.google.sessionEmail}</Mono> : <span className="text-muted-foreground font-normal">{x.notSignedIn}</span>}
          </Row>
          {state.google.sessionEmail && !state.google.hasRefreshToken ? (
            <p className="text-warning pt-1 text-[11px] font-semibold">{x.noRefresh}</p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2 pt-3">
            <a href="/api/google/login">
              <Button size="sm">
                <LogIn /> {x.signIn}
              </Button>
            </a>
            {state.google.sessionEmail ? (
              <form action="/api/google/logout" method="post">
                <Button size="sm" variant="outline" type="submit">
                  <LogOut /> {x.signOut}
                </Button>
              </form>
            ) : null}
            <a href="/api/google/debug" target="_blank" rel="noreferrer">
              <Button size="sm" variant="ghost">
                <ExternalLink /> /api/google/debug
              </Button>
            </a>
          </div>
          <p className="text-muted-foreground pt-2 text-[11px] leading-relaxed">{x.signInHint}</p>
        </div>
      </IntegrationCard>

      <IntegrationCard icon={BarChart3} title={x.analyticsTitle} body={x.analyticsBody} tone={analytics.tone} toneLabel={analytics.label}>
        <TestBox
          result={results.analytics}
          busy={busy === "analytics"}
          onTest={() => runTest("analytics")}
          labels={testLabels}
        />
      </IntegrationCard>

      <IntegrationCard icon={FileText} title={x.reportingTitle} body={x.reportingBody} tone={reporting.tone} toneLabel={reporting.label}>
        <TestBox
          result={results.reporting}
          busy={busy === "reporting"}
          onTest={() => runTest("reporting")}
          labels={testLabels}
        />
      </IntegrationCard>

      <IntegrationCard icon={Eye} title={x.reachTitle} body={x.reachBody} tone={reach.tone} toneLabel={reach.label}>
        <TestBox result={results.reach} busy={busy === "reach"} onTest={() => runTest("reach")} labels={testLabels} />
      </IntegrationCard>

      <p className="text-muted-foreground flex items-center gap-1.5 text-[11px]">
        <Plug className="size-3.5" /> {x.footer}
      </p>
    </div>
  );
}
