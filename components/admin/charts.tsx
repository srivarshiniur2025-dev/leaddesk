"use client";

import { useId } from "react";

const PALETTE = ["#8B5CF6", "#22D3EE", "#3B82F6", "#14B8A6", "#94A3C8", "#E879F9"];

export function DonutChart({
  title,
  rows,
  loading = false,
}: {
  title: string;
  rows: { label: string; value: number }[];
  loading?: boolean;
}) {
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const segments = rows.reduce<
    { label: string; length: number; offset: number; color: string }[]
  >((items, row, index) => {
    const length = total === 0 ? 0 : (row.value / total) * circumference;
    const offset = items.reduce((sum, item) => sum + item.length, 0);
    items.push({
      label: row.label,
      length,
      offset,
      color: PALETTE[index % PALETTE.length],
    });
    return items;
  }, []);

  return (
    <section className="ops-glass p-5">
      <h2 className="ops-h3 text-ops-ink">{title}</h2>
      {loading ? (
        <p className="mt-3 text-sm text-ops-secondary">Loading chart…</p>
      ) : total === 0 ? (
        <p className="mt-3 text-sm text-ops-secondary">No leads recorded yet.</p>
      ) : (
        <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row">
          <svg viewBox="0 0 140 140" className="size-36 shrink-0" aria-hidden="true">
            <circle cx="70" cy="70" r={radius} fill="none" stroke="rgb(24 37 71)" strokeWidth="16" />
            {segments.map((segment) => (
              <circle
                key={segment.label}
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke={segment.color}
                strokeWidth="16"
                strokeDasharray={`${segment.length} ${circumference - segment.length}`}
                strokeDashoffset={-segment.offset}
                strokeLinecap="butt"
                transform="rotate(-90 70 70)"
              />
            ))}
            <text x="70" y="66" textAnchor="middle" fill="#FFFFFF" fontSize="22" fontWeight="700">
              {total}
            </text>
            <text x="70" y="84" textAnchor="middle" fill="#9299BD" fontSize="11">
              Total
            </text>
          </svg>
          <ul className="w-full space-y-2 text-sm">
            {rows.map((row, index) => (
              <li key={row.label} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-ops-secondary">
                  <span
                    className="size-2.5 rounded-full"
                    style={{ background: PALETTE[index % PALETTE.length] }}
                  />
                  {row.label}
                </span>
                <span className="tabular-nums text-ops-ink">
                  {row.value}
                  <span className="ml-2 text-ops-muted">
                    {Math.round((row.value / total) * 100)}%
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ChartTable title={title} rows={rows} />
    </section>
  );
}

function smoothLine(points: { x: number; y: number }[]) {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const current = points[index];
    const next = points[index + 1];
    const midX = (current.x + next.x) / 2;
    path += ` C ${midX} ${current.y}, ${midX} ${next.y}, ${next.x} ${next.y}`;
  }
  return path;
}

export function AreaChart({
  title,
  rows,
  loading = false,
}: {
  title: string;
  rows: { label: string; value: number }[];
  loading?: boolean;
}) {
  const fillId = useId().replace(/:/g, "");
  const width = 560;
  const height = 220;
  const padX = 36;
  const padY = 24;
  const max = Math.max(1, ...rows.map((row) => row.value));
  const points = rows.map((row, index) => {
    const x =
      rows.length === 1
        ? width / 2
        : padX + (index / (rows.length - 1)) * (width - padX * 2);
    const y = height - padY - (row.value / max) * (height - padY * 2);
    return { ...row, x, y };
  });
  const line = smoothLine(points);
  const area =
    points.length > 0
      ? `${line} L ${points[points.length - 1].x} ${height - padY} L ${points[0].x} ${height - padY} Z`
      : "";

  return (
    <section className="ops-glass p-5">
      <h2 className="ops-h3 text-ops-ink">{title}</h2>
      {loading ? (
        <p className="mt-3 text-sm text-ops-secondary">Loading chart…</p>
      ) : rows.length === 0 ? (
        <p className="mt-3 text-sm text-ops-secondary">No leads recorded yet.</p>
      ) : (
        <svg viewBox={`0 0 ${width} ${height}`} className="mt-4 h-56 w-full" role="img" aria-label={title}>
          <defs>
            <linearGradient id={fillId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.45" />
              <stop offset="55%" stopColor="#3B82F6" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
            const y = height - padY - tick * (height - padY * 2);
            return (
              <g key={tick}>
                <line
                  x1={padX}
                  x2={width - padX}
                  y1={y}
                  y2={y}
                  stroke="rgb(148 163 255 / 0.12)"
                />
                <text x={8} y={y + 4} fill="#9299BD" fontSize="11">
                  {Math.round(tick * max)}
                </text>
              </g>
            );
          })}
          <path d={area} fill={`url(#${fillId})`} />
          <path d={line} fill="none" stroke="#22D3EE" strokeWidth="2" />
          {points.map((point, index) => (
            <circle
              key={point.label}
              cx={point.x}
              cy={point.y}
              r={index === points.length - 1 ? 4.5 : 3.5}
              fill={index === points.length - 1 ? "#22D3EE" : "#8B5CF6"}
            />
          ))}
          {points.filter((_, index) => index === 0 || index === points.length - 1 || index % Math.ceil(points.length / 5) === 0).map((point) => (
            <text key={`${point.label}-label`} x={point.x} y={height - 6} textAnchor="middle" fill="#9299BD" fontSize="11">
              {point.label.slice(5)}
            </text>
          ))}
        </svg>
      )}
      <ChartTable title={title} rows={rows} />
    </section>
  );
}

export function Sparkline({ values }: { values: number[] }) {
  if (values.length === 0) return null;
  const max = Math.max(1, ...values);
  const points = values
    .map((value, index) => {
      const x = values.length === 1 ? 40 : (index / (values.length - 1)) * 80;
      const y = 22 - (value / max) * 18;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <svg viewBox="0 0 80 24" className="h-6 w-20" aria-hidden="true">
      <polyline points={points} fill="none" stroke="#22D3EE" strokeWidth="2" />
    </svg>
  );
}

function ChartTable({
  title,
  rows,
}: {
  title: string;
  rows: { label: string; value: number }[];
}) {
  return (
    <table className="sr-only">
      <caption>{title}</caption>
      <thead>
        <tr>
          <th>Label</th>
          <th>Count</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}>
            <td>{row.label}</td>
            <td>{row.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
