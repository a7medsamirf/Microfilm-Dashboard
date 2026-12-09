"use client";

import { Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { fmtCompact, fmtMultiplier } from "@/lib/format";
import type { Lang, Translate } from "@/lib/i18n";
import type { DashboardData } from "@/lib/types";

export function Competitors({ data, lang, t }: { data: DashboardData; lang: Lang; t: Translate }) {
  const rows = data.competitors;
  if (rows.length === 0) {
    return <p className="text-muted-foreground text-xs">{t("comp.empty")}</p>;
  }
  const max = Math.max(...rows.map((row) => row.subscribers ?? 0), 1);
  const nearest = rows
    .filter((row) => !row.self && (row.ratio ?? 0) > 1)
    .sort((a, b) => (a.ratio ?? 0) - (b.ratio ?? 0))
    .slice(0, 3);

  return (
    <div className="space-y-4">
      <Card className="rise">
        <CardContent className="p-0 py-2">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="ps-5">{t("comp.channel")}</TableHead>
                <TableHead className="text-end">{t("comp.subs")}</TableHead>
                <TableHead className="pe-5 text-end">{t("comp.vs")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow
                  key={row.name}
                  className={cn(row.self && "bg-brand/5 hover:bg-brand/10")}
                >
                  <TableCell className="ps-5">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-xs font-semibold" dir="auto">
                        {row.name}
                      </span>
                      {row.self ? (
                        <Badge variant="default" className="shrink-0">
                          {t("comp.you")}
                        </Badge>
                      ) : null}
                    </div>
                    <div className="bg-muted mt-1.5 h-1.5 w-full max-w-[15rem] overflow-hidden rounded-full">
                      <div
                        className={cn("h-full rounded-full", row.self ? "bg-brand" : "bg-brand/35")}
                        style={{ width: `${Math.max(3, Math.sqrt((row.subscribers ?? 0) / max) * 100)}%` }}
                      />
                    </div>
                  </TableCell>
                  <TableCell className="num text-end text-xs font-semibold">
                    {fmtCompact(row.subscribers, lang)}
                  </TableCell>
                  <TableCell className="num pe-5 text-end text-[11px] text-muted-foreground">
                    <span dir="ltr">{row.self ? "—" : fmtMultiplier(row.ratio, lang)}</span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {nearest.length > 0 ? (
        <Card className="rise" style={{ animationDelay: "80ms" }}>
          <CardContent className="flex flex-wrap items-center gap-3 p-4">
            <div className="flex items-center gap-2">
              <span className="bg-brand/10 text-brand grid size-8 place-items-center rounded-xl">
                <Users className="size-4" />
              </span>
              <div>
                <div className="text-xs font-bold">{t("comp.nearest")}</div>
                <div className="text-muted-foreground text-[10px]">{t("comp.nearest.sub")}</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {nearest.map((row) => (
                <span
                  key={row.name}
                  className="border-border bg-muted/50 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold"
                >
                  <span dir="auto">{row.name}</span>
                  <span className="num text-muted-foreground">{fmtCompact(row.subscribers, lang)}</span>
                </span>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
