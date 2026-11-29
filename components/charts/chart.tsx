"use client";

import { useEffect, useRef } from "react";
import {
  Chart,
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Tooltip,
  Filler,
  DoughnutController,
  ArcElement,
  BarController,
  BarElement,
  LogarithmicScale,
} from "chart.js";

Chart.register(
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  LogarithmicScale,
  CategoryScale,
  Tooltip,
  Filler,
  DoughnutController,
  ArcElement,
  BarController,
  BarElement,
);

const FONT = "Tajawal, ui-sans-serif, system-ui, sans-serif";

function rgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function palette(dark: boolean) {
  return {
    tick: dark ? "#98a0b3" : "#5f6474",
    grid: dark ? "rgba(255,255,255,0.07)" : "rgba(18,19,27,0.07)",
    tooltipBg: dark ? "#171a24" : "#12131b",
    tooltipText: "#f4f5fa",
  };
}

const tooltipBase = (dark: boolean) => ({
  backgroundColor: palette(dark).tooltipBg,
  titleColor: palette(dark).tooltipText,
  bodyColor: palette(dark).tooltipText,
  titleFont: { family: FONT, size: 12, weight: 700 as const },
  bodyFont: { family: FONT, size: 12 },
  padding: 10,
  cornerRadius: 10,
  displayColors: false,
  borderWidth: 0,
});

export function LineChart({
  labels,
  values,
  color,
  dark,
  rtl,
  height = 260,
  formatValue,
  formatTick,
}: {
  labels: string[];
  values: (number | null)[];
  color: string;
  dark: boolean;
  rtl: boolean;
  height?: number;
  formatValue: (value: number) => string;
  formatTick?: (value: number) => string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const p = palette(dark);
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, rgba(color, dark ? 0.34 : 0.22));
    gradient.addColorStop(1, rgba(color, 0));
    const many = labels.length > 8;

    const chart = new Chart(ctx, {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            data: values,
            borderColor: color,
            backgroundColor: gradient,
            fill: true,
            tension: 0.35,
            borderWidth: 2.5,
            pointRadius: many ? 0 : 4.5,
            pointHoverRadius: 6,
            pointBackgroundColor: color,
            pointBorderColor: dark ? "#0f1118" : "#ffffff",
            pointBorderWidth: 2,
            spanGaps: true,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 700 },
        layout: { padding: { top: 6, right: 10, left: 10, bottom: 2 } },
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            ...tooltipBase(dark),
            callbacks: {
              label: (item) => formatValue(Number(item.parsed.y ?? 0)),
            },
          },
        },
        scales: {
          x: {
            reverse: rtl,
            offset: true,
            grid: { display: false },
            border: { display: false },
            ticks: {
              color: p.tick,
              font: { family: FONT, size: 11 },
              maxRotation: 0,
              autoSkipPadding: 12,
            },
          },
          y: {
            beginAtZero: false,
            grace: "14%",
            grid: { color: p.grid, drawTicks: false },
            border: { display: false },
            ticks: {
              color: p.tick,
              font: { family: FONT, size: 11 },
              padding: 6,
              maxTicksLimit: 5,
              callback: (value) => (formatTick ?? formatValue)(Number(value)),
            },
          },
        },
      },
    });

    return () => chart.destroy();
  }, [labels, values, color, dark, rtl, height, formatValue, formatTick]);

  return (
    <div style={{ height }} className="relative w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}

export interface LineSeries {
  label: string;
  values: (number | null)[];
  color: string;
  dashed?: boolean;
  /** Second (opposite-side) axis, used for the 0-1 relative retention scale. */
  axis?: "y" | "y2";
}

/** Two series with independent axes — retention vs. relative retention. */
export function MultiLineChart({
  labels,
  series,
  dark,
  rtl,
  height = 260,
  formatValue,
  formatY,
  formatY2,
  yMax,
  y2Max,
}: {
  labels: string[];
  series: LineSeries[];
  dark: boolean;
  rtl: boolean;
  height?: number;
  formatValue: (value: number, seriesLabel: string) => string;
  formatY?: (value: number) => string;
  formatY2?: (value: number) => string;
  yMax?: number;
  y2Max?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const p = palette(dark);
    const hasY2 = series.some((s) => s.axis === "y2");
    const many = labels.length > 8;

    const chart = new Chart(ctx, {
      type: "line",
      data: {
        labels,
        datasets: series.map((s) => ({
          label: s.label,
          data: s.values,
          borderColor: s.color,
          backgroundColor: s.color,
          borderDash: s.dashed ? [6, 4] : undefined,
          fill: false,
          tension: 0.3,
          borderWidth: 2.5,
          pointRadius: many ? 0 : 3.5,
          pointHoverRadius: 5,
          yAxisID: s.axis ?? "y",
          spanGaps: true,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 700 },
        layout: { padding: { top: 6, right: 10, left: 10, bottom: 2 } },
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            ...tooltipBase(dark),
            callbacks: {
              label: (item) => `${item.dataset.label}: ${formatValue(Number(item.parsed.y ?? 0), String(item.dataset.label))}`,
            },
          },
        },
        scales: {
          x: {
            reverse: rtl,
            offset: true,
            grid: { display: false },
            border: { display: false },
            ticks: { color: p.tick, font: { family: FONT, size: 11 }, maxRotation: 0, autoSkipPadding: 12 },
          },
          y: {
            position: rtl ? "right" : "left",
            beginAtZero: true,
            suggestedMax: yMax,
            grid: { color: p.grid, drawTicks: false },
            border: { display: false },
            ticks: {
              color: p.tick,
              font: { family: FONT, size: 11 },
              padding: 6,
              maxTicksLimit: 5,
              callback: (value) => (formatY ?? ((v: number) => String(v)))(Number(value)),
            },
          },
          ...(hasY2
            ? {
                y2: {
                  position: rtl ? "left" : "right",
                  beginAtZero: true,
                  max: y2Max ?? 1,
                  grid: { display: false },
                  border: { display: false },
                  ticks: {
                    color: p.tick,
                    font: { family: FONT, size: 11 },
                    padding: 6,
                    maxTicksLimit: 4,
                    callback: (value) => (formatY2 ?? ((v: number) => String(v)))(Number(value)),
                  },
                },
              }
            : {}),
        },
      },
    });

    return () => chart.destroy();
  }, [labels, series, dark, rtl, height, formatValue, formatY, formatY2, yMax, y2Max]);

  return (
    <div style={{ height }} className="relative w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}

export function DoughnutChart({
  labels,
  values,
  colors,
  dark,
  height = 200,
  formatValue,
}: {
  labels: string[];
  values: number[];
  colors: string[];
  dark: boolean;
  height?: number;
  formatValue: (value: number) => string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const chart = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels,
        datasets: [
          {
            data: values,
            backgroundColor: colors,
            borderWidth: 0,
            hoverOffset: 6,
            spacing: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "72%",
        animation: { duration: 700 },
        plugins: {
          legend: { display: false },
          tooltip: {
            ...tooltipBase(dark),
            callbacks: { label: (item) => `${item.label}: ${formatValue(Number(item.parsed ?? 0))}` },
          },
        },
      },
    });
    return () => chart.destroy();
  }, [labels, values, colors, dark, height, formatValue]);

  return (
    <div style={{ height }} className="relative w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}

export function BarChart({
  labels,
  values,
  color,
  dark,
  rtl,
  height = 240,
  formatValue,
  highlightIndex = -1,
  highlightColor,
}: {
  labels: string[];
  values: number[];
  color: string;
  dark: boolean;
  rtl: boolean;
  height?: number;
  formatValue: (value: number) => string;
  highlightIndex?: number;
  highlightColor?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const p = palette(dark);
    const background = values.map((_, index) =>
      index === highlightIndex ? highlightColor ?? color : rgba(color, dark ? 0.55 : 0.75),
    );

    const chart = new Chart(ctx, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            data: values,
            backgroundColor: background,
            borderRadius: 8,
            borderSkipped: false,
            maxBarThickness: 26,
          },
        ],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 700 },
        plugins: {
          legend: { display: false },
          tooltip: {
            ...tooltipBase(dark),
            callbacks: { label: (item) => formatValue(Number(item.parsed.x ?? 0)) },
          },
        },
        scales: {
          x: {
            reverse: rtl,
            beginAtZero: true,
            grid: { color: p.grid, drawTicks: false },
            border: { display: false },
            ticks: {
              color: p.tick,
              font: { family: FONT, size: 11 },
              maxTicksLimit: 4,
              callback: (value) => formatValue(Number(value)),
            },
          },
          y: {
            position: rtl ? "right" : "left",
            grid: { display: false },
            border: { display: false },
            ticks: { color: p.tick, font: { family: FONT, size: 11.5 }, crossAlign: "far" },
          },
        },
      },
    });
    return () => chart.destroy();
  }, [labels, values, color, dark, rtl, height, formatValue, highlightIndex, highlightColor]);

  return (
    <div style={{ height }} className="relative w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}
