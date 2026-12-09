/**
 * الجمهور: الدول والأعمار والنوع، من YouTube Analytics مباشرة.
 *
 * There is no stored baseline and no sheet tab behind this any more: either
 * Analytics answered for the selected channel, or the page says it has nothing.
 */

export type AudienceKind = "country" | "age" | "gender" | "device" | "viewer";

export interface AudienceRow {
  kind: AudienceKind;
  label: string;
  share: number;
}

export interface AudienceData {
  rows: AudienceRow[];
  source: "api" | "none";
  /** The last day the answer covers (Analytics lags 1-2 days). */
  asOf: string;
}

export const EMPTY_AUDIENCE: AudienceData = { rows: [], source: "none", asOf: "" };
