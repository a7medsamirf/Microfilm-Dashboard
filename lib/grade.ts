/**
 * One colour scale for every score in the dashboard: red at zero, amber at the middle,
 * green at the top of the range. The number is always printed next to it, so colour
 * never carries the value on its own.
 *
 * Only the hue is computed here. Lightness comes from CSS (--grade-l) so the same hue
 * stays readable on the light theme and on the dark one.
 */

export type GradeTone = "danger" | "warning" | "success";

export interface Grade {
  /** The number, clamped into 0..max. */
  value: number;
  /** Position on the scale, 0-100. */
  pct: number;
  /** 0 = red, 45 = amber, 140 = green. */
  hue: number;
  /** Bucket, for badges that also need a word ("ضعيف" / "متوسط" / "قوي"). */
  tone: GradeTone;
  /** Inline style values: text colour, tinted fill, tinted border. */
  color: string;
  tint: string;
  border: string;
}

export function grade(value: number, max = 100): Grade {
  const ceiling = Number.isFinite(max) && max > 0 ? max : 100;
  const safe = Number.isFinite(value) ? Math.max(0, Math.min(ceiling, value)) : 0;
  const pct = (safe / ceiling) * 100;
  // Red to amber in the first half, amber to green in the second, so 50 lands on yellow.
  const hue = pct <= 50 ? pct * 0.9 : 45 + (pct - 50) * 1.9;
  const tone: GradeTone = pct >= 67 ? "success" : pct >= 34 ? "warning" : "danger";
  const h = hue.toFixed(1);
  return {
    value: safe,
    pct,
    hue: Math.round(hue),
    tone,
    color: `hsl(${h} 74% var(--grade-l))`,
    tint: `hsl(${h} 82% 50% / 0.13)`,
    border: `hsl(${h} 72% 50% / 0.32)`,
  };
}
