"use client";

import { useCallback, useMemo, useState } from "react";
import { AlertTriangle, BarChart3, Clock, Eye, FileText, Globe2, LogIn, LogOut, ShieldCheck, Target, UserMinus, UserPlus, Users, Video } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SectionHeading } from "@/components/section-heading";
import { ProgressRing } from "@/components/progress-ring";
import { BarChart, DoughnutChart, LineChart } from "@/components/charts/chart";
import { usePrefs } from "@/components/prefs";
import { fmtCompact, fmtNumber, fmtShortDate } from "@/lib/format";
import type { StudioState, StudioData } from "@/lib/studio";
import { AGE_LABELS, studioTexts, TRAFFIC_LABELS } from "@/components/studio/texts";
import { ChannelSearchCard, ReachCard, VideoInsightPanel } from "@/components/studio/insight";

const GOAL = 4000;
const COLORS = ["#6366f1", "#8b5cf6", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#ec4899", "#94a3b8"];

function fill(s: string, vars: Record<string, string | number>) {
  let out = s;
  for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
  return out;
}

function fmtDur(sec: number) {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export interface AuthDetail {
  reason: string;
  got: string | null;
  want: string[];
  source: string | null;
  /** The channel the refused Brand Account could read, so it can be pasted in Vercel. */
  channelId?: string | null;
}

export function Studio({
  state,
  authError,
  authDetail,
  reportingFlag,
}: {
  state: StudioState;
  authError: string | null;
  authDetail?: AuthDetail | null;
  reportingFlag: string | null;
}) {
  const { lang } = usePrefs();
  const x = studioTexts[lang];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold sm:text-2xl">{x.title}</h1>
          <p className="text-muted-foreground text-xs sm:text-sm">{x.subtitle}</p>
        </div>
        {state.kind === "mock" ? <Badge variant="warning">{x.mockBadge}</Badge> : null}
        {state.kind === "ready" ? (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success">{x.liveBadge}</Badge>
            <span className="text-muted-foreground text-[11px]" dir="ltr">
              {x.signedAs} {state.email}
            </span>
            <form action="/api/google/logout" method="post">
              <Button size="sm" variant="outline" type="submit">
                <LogOut /> {x.signOut}
              </Button>
            </form>
          </div>
        ) : null}
      </div>

      {authError && x.authErr[authError] ? (
        <Card className="border-red-500/30 bg-red-500/5">
          <CardContent className="space-y-2 p-4 text-sm">
            <p className="flex gap-2">
              <AlertTriangle className="size-4 shrink-0 text-red-500" /> {x.authErr[authError]}
            </p>
            {(authError === "owner" || authError === "brand") && authDetail ? (
              <div className="space-y-1 border-t border-red-500/20 pt-2 text-xs leading-relaxed">
                {authDetail.got ? (
                  <p>
                    {x.ownerGot}{" "}
                    <span dir="ltr" className="font-mono font-semibold">
                      {authDetail.got}
                    </span>
                  </p>
                ) : (
                  <p>{x.ownerNoEmail}</p>
                )}
                {authDetail.reason === "noverified" ? <p>{x.ownerUnverified}</p> : null}
                {authDetail.channelId ? (
                  <p>
                    {x.brandChannelId}{" "}
                    <span dir="ltr" className="font-mono font-semibold">
                      {authDetail.channelId}
                    </span>
                  </p>
                ) : null}
                <p>
                  {x.ownerWant}{" "}
                  <span dir="ltr" className="font-mono font-semibold">
                    {authDetail.want.length ? authDetail.want.join(" , ") : "(none)"}
                  </span>
                </p>
                {authDetail.source ? <p className="text-muted-foreground">{fill(x.ownerSource, { s: authDetail.source })}</p> : null}
                <p className="text-muted-foreground">{x.ownerHint}</p>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {state.kind === "setup" ? <SetupCard hasClient={state.hasClient} hasOwner={state.hasOwner} /> : null}
      {state.kind === "signin" ? <SignIn /> : null}
      {state.kind === "error" ? (
        <Card className="border-red-500/30 bg-red-500/5">
          <CardContent className="space-y-3 p-5">
            <h3 className="flex items-center gap-2 text-sm font-extrabold">
              <AlertTriangle className="size-4 text-red-500" /> {x.errTitle}
            </h3>
            <p className="text-sm leading-relaxed">{x.err[state.code] ?? x.err.api}</p>
            {state.code === "forbidden" || state.code === "api" ? (
              <p className="text-muted-foreground text-xs" dir="ltr">
                {state.message}
              </p>
            ) : null}
            <div className="flex gap-2">
              <a href="/api/google/login">
                <Button size="sm">
                  <LogIn /> {x.signinBtn}
                </Button>
              </a>
              <form action="/api/google/logout" method="post">
                <Button size="sm" variant="outline" type="submit">
                  <LogOut /> {x.signOut}
                </Button>
              </form>
            </div>
          </CardContent>
        </Card>
      ) : null}
      {state.kind === "mock" || state.kind === "ready" ? <Dashboard data={state.data} reportingFlag={reportingFlag} /> : null}
    </div>
  );
}

function SetupCard({ hasClient, hasOwner }: { hasClient: boolean; hasOwner: boolean }) {
  const { lang } = usePrefs();
  const x = studioTexts[lang];
  const steps = [x.setup1, x.setup2, x.setup3, x.setup4, x.setup5];
  const missing = [!hasClient && "GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET", !hasOwner && "GOOGLE_OWNER_EMAIL"].filter(Boolean).join(", ");
  return (
    <Card className="border-brand/30 bg-brand/5">
      <CardContent className="space-y-3 p-5">
        <div className="flex items-center gap-2.5">
          <span className="bg-brand/10 text-brand grid size-9 shrink-0 place-items-center rounded-xl">
            <ShieldCheck className="size-4" />
          </span>
          <h3 className="text-sm font-extrabold sm:text-base">{x.setupTitle}</h3>
        </div>
        <p className="text-muted-foreground text-xs leading-relaxed">{x.setupBody}</p>
        <ol className="space-y-1.5 text-xs leading-relaxed">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-2">
              <span className="bg-brand/12 text-brand grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold">{i + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
        {missing ? (
          <p className="border-t border-border/60 pt-2 text-[11px] font-semibold" dir="auto">
            {fill(x.setupMissing, { m: missing })}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function SignIn() {
  const { lang } = usePrefs();
  const x = studioTexts[lang];
  return (
    <Card>
      <CardContent className="space-y-3 p-5">
        <h3 className="text-sm font-extrabold sm:text-base">{x.signinTitle}</h3>
        <p className="text-muted-foreground text-xs leading-relaxed">{x.signinBody}</p>
        <a href="/api/google/login">
          <Button>
            <LogIn /> {x.signinBtn}
          </Button>
        </a>
      </CardContent>
    </Card>
  );
}

function Kpi({ icon: Icon, label, value, sub }: { icon: typeof Eye; label: string; value: string; sub?: string }) {
  return (
    <Card>
      <CardContent className="space-y-1.5 p-4">
        <span className="bg-brand/10 text-brand grid size-8 place-items-center rounded-xl">
          <Icon className="size-4" />
        </span>
        <p className="text-muted-foreground text-[11px] font-semibold">{label}</p>
        <p className="text-xl font-extrabold tabular-nums sm:text-2xl">{value}</p>
        {sub ? <p className="text-muted-foreground text-[11px]">{sub}</p> : null}
      </CardContent>
    </Card>
  );
}

type Metric = "hours" | "views" | "subs";

function Dashboard({ data, reportingFlag }: { data: StudioData; reportingFlag: string | null }) {
  const { lang, dark } = usePrefs();
  const x = studioTexts[lang];
  const rtl = lang === "ar";
  const [period, setPeriod] = useState<28 | 365>(28);
  const [metric, setMetric] = useState<Metric>("hours");
  const tot = period === 28 ? data.totals28 : data.totals365;
  const rows = useMemo(() => (period === 28 ? data.daily.slice(-28) : data.daily), [data.daily, period]);

  const labels = useMemo(() => rows.map((r) => fmtShortDate(r.date, lang)), [rows, lang]);
  const values = useMemo(
    () => rows.map((r) => (metric === "hours" ? r.hours : metric === "views" ? r.views : r.gained - r.lost)),
    [rows, metric],
  );
  const fmtVal = useCallback((v: number) => fmtNumber(v, lang, metric === "hours" ? 1 : 0), [lang, metric]);
  const fmtTick = useCallback((v: number) => fmtCompact(v, lang), [lang]);

  const regionName = useMemo(() => {
    try {
      return new Intl.DisplayNames([lang === "ar" ? "ar" : "en"], { type: "region" });
    } catch {
      return null;
    }
  }, [lang]);

  const g = data.grant;
  const hoursForGoal = g.hoursLong ?? g.hoursAll;
  const pct = Math.min(100, (hoursForGoal / GOAL) * 100);
  const remain = Math.max(0, GOAL - hoursForGoal);
  const pace28 = data.totals28.hours - (g.split && g.hoursShorts !== null ? (data.totals28.hours / Math.max(1, data.totals365.hours)) * g.hoursShorts : 0);
  const months = pace28 > 0 ? Math.ceil(remain / pace28) : null;

  const countryMax = Math.max(1, ...data.countries.map((c) => c.views));
  const ageLabels = data.age.map((a) => AGE_LABELS[a.group] ?? a.group);
  const ageTotals = data.age.map((a) => Number((a.male + a.female + a.other).toFixed(1)));
  const gender = data.age.reduce((s, a) => ({ male: s.male + a.male, female: s.female + a.female, other: s.other + a.other }), { male: 0, female: 0, other: 0 });
  const gSum = gender.male + gender.female + gender.other || 1;

  const trafficLabels = data.traffic.map((t) => TRAFFIC_LABELS[t.type]?.[rtl ? 0 : 1] ?? t.type);
  const trafficValues = data.traffic.map((t) => t.views);
  const pctFmt = useCallback((v: number) => `${fmtNumber(v, lang, 1)}%`, [lang]);
  const viewsFmt = useCallback((v: number) => fmtNumber(v, lang), [lang]);

  const metricBtn = (m: Metric, label: string) => (
    <Button key={m} size="sm" variant={metric === m ? "default" : "outline"} onClick={() => setMetric(m)}>
      {label}
    </Button>
  );

  return (
    <div className="space-y-6">
      {data.warnings.length ? (
        <Card className="border-amber-500/30 bg-amber-500/5">
          <CardContent className="space-y-1 p-4 text-xs">
            <p className="flex items-center gap-2 font-bold">
              <AlertTriangle className="size-4 text-amber-500" /> {x.warnTitle}
            </p>
            {data.warnings.map((w) => (
              <p key={w} className="text-muted-foreground" dir="ltr">
                {w}
              </p>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {/* 4,000 hours */}
      <section className="space-y-3">
        <SectionHeading icon={Target} title={x.grantTitle} subtitle={g.split ? x.grantLong : x.grantAll} />
        <Card>
          <CardContent className="grid gap-5 p-5 sm:grid-cols-[auto_1fr] sm:items-center">
            <div className="flex justify-center">
              <ProgressRing value={pct} size={140}>
                <span className="text-center">
                  <span className="block text-xl font-extrabold tabular-nums">{fmtNumber(pct, lang, 1)}%</span>
                </span>
              </ProgressRing>
            </div>
            <div className="space-y-2">
              <p className="text-lg font-extrabold">{remain > 0 ? fill(x.grantRemain, { n: fmtNumber(Math.ceil(remain), lang) }) : x.grantDone}</p>
              <p className="text-muted-foreground text-sm">{fill(x.grantOf, { a: fmtNumber(Math.round(hoursForGoal), lang) })}</p>
              {months !== null && remain > 0 ? (
                <p className="text-sm">{fill(x.grantPace, { n: fmtNumber(Math.round(pace28), lang), m: fmtNumber(months, lang) })}</p>
              ) : null}
              {g.split && g.hoursShorts !== null ? (
                <p className="text-muted-foreground text-xs">
                  {x.grantShorts}: {fmtNumber(Math.round(g.hoursShorts), lang)} · {x.grantAll}: {fmtNumber(Math.round(g.hoursAll), lang)}
                </p>
              ) : null}
              {data.channel.subscribers !== null ? (
                <p className="text-xs font-semibold">{fill(x.subsGoal, { a: fmtNumber(data.channel.subscribers, lang) })}</p>
              ) : null}
              <p className="text-muted-foreground border-t border-border/60 pt-2 text-[11px] leading-relaxed">
                {g.split ? x.grantLongNote : x.grantAllNote} {x.grantApprox}
              </p>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* KPIs */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionHeading icon={BarChart3} title={x.chartTitle} />
          <div className="flex gap-1.5" role="group" aria-label={x.period}>
            <Button size="sm" variant={period === 28 ? "default" : "outline"} onClick={() => setPeriod(28)}>
              {x.d28}
            </Button>
            <Button size="sm" variant={period === 365 ? "default" : "outline"} onClick={() => setPeriod(365)}>
              {x.d365}
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi icon={Clock} label={x.hours} value={fmtNumber(tot.hours, lang, 1)} />
          <Kpi icon={Eye} label={x.views} value={fmtNumber(tot.views, lang)} />
          <Kpi
            icon={Users}
            label={x.subsNet}
            value={`${tot.gained - tot.lost > 0 ? "+" : ""}${fmtNumber(tot.gained - tot.lost, lang)}`}
            sub={`${x.gained} ${fmtNumber(tot.gained, lang)} · ${x.lost} ${fmtNumber(tot.lost, lang)}`}
          />
          <Kpi icon={Video} label={x.avgDur} value={tot.avgViewSec ? fmtDur(tot.avgViewSec) : "—"} />
        </div>
        <Card>
          <CardContent className="space-y-3 p-4">
            <div className="flex flex-wrap gap-1.5">
              {metricBtn("hours", x.hours)}
              {metricBtn("views", x.views)}
              {metricBtn("subs", x.subsNet)}
            </div>
            <LineChart labels={labels} values={values} color="#6366f1" dark={dark} rtl={rtl} height={260} formatValue={fmtVal} formatTick={fmtTick} />
            <div className="text-muted-foreground flex flex-wrap gap-4 text-[11px]">
              <span className="flex items-center gap-1"><UserPlus className="size-3.5" /> {x.gained}: {fmtNumber(tot.gained, lang)}</span>
              <span className="flex items-center gap-1"><UserMinus className="size-3.5" /> {x.lost}: {fmtNumber(tot.lost, lang)}</span>
            </div>
          </CardContent>
        </Card>
        <p className="text-muted-foreground text-[11px]">{fill(x.dataNote, { d: data.range.end })}</p>
      </section>

      {/* Audience */}
      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-3 p-5">
            <h3 className="flex items-center gap-2 text-sm font-extrabold"><Globe2 className="text-brand size-4" /> {x.countries}</h3>
            {data.countries.length ? (
              <ul className="max-h-[16rem] space-y-2 overflow-y-auto pe-1">
                {data.countries.map((c) => (
                  <li key={c.code} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold">{regionName?.of(c.code) ?? c.code}</span>
                      <span className="text-muted-foreground tabular-nums">{fmtNumber(c.views, lang)}</span>
                    </div>
                    <div className="bg-muted h-1.5 overflow-hidden rounded-full">
                      <div className="bg-brand h-full rounded-full" style={{ width: `${(c.views / countryMax) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground text-xs">{x.noData}</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-3 p-5">
            <h3 className="flex items-center gap-2 text-sm font-extrabold"><Users className="text-brand size-4" /> {x.age}</h3>
            {data.age.length ? (
              <>
                <BarChart labels={ageLabels} values={ageTotals} color="#8b5cf6" dark={dark} rtl={rtl} height={200} formatValue={pctFmt} />
                <p className="text-muted-foreground text-xs">
                  {x.male} {fmtNumber((gender.male / gSum) * 100, lang)}% · {x.female} {fmtNumber((gender.female / gSum) * 100, lang)}%
                  {gender.other > 0 ? ` · ${x.other} ${fmtNumber((gender.other / gSum) * 100, lang)}%` : ""}
                </p>
              </>
            ) : (
              <p className="text-muted-foreground text-xs">{x.noData}</p>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Traffic */}
      <Card>
        <CardContent className="space-y-3 p-5">
          <h3 className="text-sm font-extrabold">{x.traffic}</h3>
          {data.traffic.length ? (
            <div className="grid items-center gap-4 sm:grid-cols-2">
              <DoughnutChart labels={trafficLabels} values={trafficValues} colors={COLORS} dark={dark} height={200} formatValue={viewsFmt} />
              <ul className="space-y-1.5 text-xs">
                {data.traffic.map((t, i) => {
                  const total = data.traffic.reduce((s, r) => s + r.views, 0) || 1;
                  return (
                    <li key={t.type} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <span className="size-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                        {trafficLabels[i]}
                      </span>
                      <span className="text-muted-foreground tabular-nums">{fmtNumber((t.views / total) * 100, lang, 1)}%</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <p className="text-muted-foreground text-xs">{x.noData}</p>
          )}
        </CardContent>
      </Card>

      <ChannelSearchCard search={data.channelSearch} related={data.channelRelated} />

      {/* Top videos */}
      <section className="space-y-3">
        <SectionHeading icon={Video} title={x.videos} subtitle={x.retNote} />
        <Card>
          <CardContent className="p-0">
            {data.videos.length ? (
              <div className="max-h-[34rem] overflow-y-auto">
                <Table>
                  <TableHeader className="bg-card sticky top-0 z-10">
                    <TableRow>
                      <TableHead>{x.vTitle}</TableHead>
                      <TableHead>{x.vViews}</TableHead>
                      <TableHead>{x.vHours}</TableHead>
                      <TableHead>{x.vAvg}</TableHead>
                      <TableHead>{x.vRet}</TableHead>
                      <TableHead>{x.vSubs}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.videos.map((v) => (
                      <TableRow key={v.id}>
                        <TableCell className="max-w-[260px] min-w-[180px] whitespace-normal text-xs font-semibold">{v.title}</TableCell>
                        <TableCell className="tabular-nums">{fmtNumber(v.views, lang)}</TableCell>
                        <TableCell className="tabular-nums">{fmtNumber(v.hours, lang, 1)}</TableCell>
                        <TableCell className="tabular-nums">{fmtDur(v.avgSec)}</TableCell>
                        <TableCell className="min-w-[110px]">
                          <div className="flex items-center gap-2">
                            <div className="bg-muted h-1.5 w-14 overflow-hidden rounded-full">
                              <div className="bg-brand h-full" style={{ width: `${Math.min(100, v.avgPct)}%` }} />
                            </div>
                            <span className="text-xs tabular-nums">{fmtNumber(v.avgPct, lang, 1)}%</span>
                          </div>
                        </TableCell>
                        <TableCell className="tabular-nums">{fmtNumber(v.subs, lang)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <p className="text-muted-foreground p-5 text-xs">{x.noData}</p>
            )}
          </CardContent>
        </Card>
      </section>

      <VideoInsightPanel initial={data.insight} videos={data.videos} mock={data.mock} showLists={false} />

      <ReachCard reach={data.reach} flag={reportingFlag} />

      <ReportingCard data={data} flag={reportingFlag} />
    </div>
  );
}

function ReportingCard({ data, flag }: { data: StudioData; flag: string | null }) {
  const { lang } = usePrefs();
  const x = studioTexts[lang];
  const r = data.reporting;
  const flagText = flag === "created" ? x.reportingFlagCreated : flag === "failed" ? x.reportingFlagFailed : flag === "mock" ? x.reportingFlagMock : null;
  return (
    <section id="reporting" className="space-y-3">
      <SectionHeading icon={FileText} title={x.reportingTitle} />
      <Card>
        <CardContent className="space-y-3 p-5 text-sm">
          <p className="text-muted-foreground text-xs leading-relaxed">{x.reportingBody}</p>
          {flagText ? <p className="text-xs font-semibold">{flagText}</p> : null}
          {r?.state === "error" ? <p className="text-xs" dir="auto">{fill(x.reportingErr, { e: r.error ?? "" })}</p> : null}
          {r?.state === "ok" ? (
            <p className="text-xs font-semibold">
              {r.reportsAvailable > 0 ? fill(x.reportingOk, { n: r.reportsAvailable, d: r.latestReportEnd ?? "-" }) : x.reportingWaiting}
            </p>
          ) : null}
          {r?.state === "none" ? (
            <>
              <p className="text-xs">{x.reportingNone}</p>
              <form action="/api/google/reporting" method="post">
                <Button size="sm" variant="outline" type="submit">
                  {x.reportingCreate}
                </Button>
              </form>
            </>
          ) : null}
        </CardContent>
      </Card>
    </section>
  );
}
