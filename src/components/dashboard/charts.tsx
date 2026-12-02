"use client";

import { useFormatter, useTranslations } from "next-intl";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

// Explicit colors (the theme chart tokens are grayscale). Readable on a light background.
const PALETTE = ["#4f46e5", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#64748b"];
// Theme tokens from globals.css, so the charts follow the light / dark theme.
const GRID = "var(--border)";
const AXIS = { fontSize: 12, fill: "var(--muted-foreground)" };
const TOOLTIP = {
  contentStyle: { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--popover-foreground)" },
  itemStyle: { color: "var(--popover-foreground)" },
  labelStyle: { color: "var(--popover-foreground)" },
  cursor: { fill: "var(--muted)", opacity: 0.6 },
};
const TIMEZONE = "Asia/Almaty";

function Empty() {
  const t = useTranslations("dashboard");
  return <p className="flex h-full items-center justify-center text-sm text-muted-foreground">{t("noChartData")}</p>;
}

/** Deals per pipeline stage (horizontal bars). Labels are translated on the server. */
export function FunnelChart({ data }: { data: { name: string; count: number; sum: number }[] }) {
  const t = useTranslations("dashboard.charts");
  const format = useFormatter();
  if (data.every((d) => d.count === 0)) return <div className="h-64"><Empty /></div>;
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
          <CartesianGrid horizontal={false} stroke={GRID} />
          <XAxis type="number" allowDecimals={false} tick={AXIS} />
          <YAxis type="category" dataKey="name" width={110} tick={AXIS} />
          <Tooltip {...TOOLTIP}
            formatter={(value, _name, item) => [`${value} · ${format.number(item.payload.sum)} ₸`, t("deals")]}
          />
          <Bar dataKey="count" radius={[0, 4, 4, 0]}>
            {data.map((_, i) => (
              <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** New leads per day (area). `day` is YYYY-MM-DD. */
export function LeadsPerDayChart({ data }: { data: { day: string; count: number }[] }) {
  const t = useTranslations("dashboard.charts");
  const format = useFormatter();
  const fmt = (day: string, opts: Pick<Intl.DateTimeFormatOptions, "day" | "month" | "weekday" | "year">) =>
    format.dateTime(new Date(`${day}T12:00:00+05:00`), { timeZone: TIMEZONE, ...opts });
  if (data.every((d) => d.count === 0)) return <div className="h-64"><Empty /></div>;
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ left: -16, right: 8, top: 8 }}>
          <defs>
            <linearGradient id="leadsFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={PALETTE[0]} stopOpacity={0.3} />
              <stop offset="100%" stopColor={PALETTE[0]} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="day" tick={AXIS} minTickGap={24} tickFormatter={(d: string) => fmt(d, { day: "numeric", month: "short" })} />
          <YAxis allowDecimals={false} tick={AXIS} />
          <Tooltip {...TOOLTIP}
            labelFormatter={(d) => fmt(String(d), { day: "numeric", month: "long" })}
            formatter={(value) => [value, t("leads")]}
          />
          <Area type="monotone" dataKey="count" stroke={PALETTE[0]} strokeWidth={2} fill="url(#leadsFill)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Leads by source (donut with legend). */
export function SourceChart({ data }: { data: { name: string; count: number }[] }) {
  if (data.length === 0) return <div className="h-64"><Empty /></div>;
  return (
    <div className="flex h-64 items-center gap-4">
      <div className="h-full flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="count" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2}>
              {data.map((_, i) => (
                <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
              ))}
            </Pie>
            <Tooltip {...TOOLTIP} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="w-40 space-y-1.5 text-sm">
        {data.map((d, i) => (
          <li key={d.name} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} />
            <span className="flex-1 truncate">{d.name}</span>
            <span className="tabular-nums text-muted-foreground">{d.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Revenue by course (vertical bars, tenge). */
export function RevenueByCourseChart({ data }: { data: { name: string; revenue: number }[] }) {
  const t = useTranslations("dashboard.charts");
  const format = useFormatter();
  if (data.length === 0) return <div className="h-64"><Empty /></div>;
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="name" tick={AXIS} interval={0} tickFormatter={(s: string) => (s.length > 14 ? `${s.slice(0, 13)}…` : s)} />
          <YAxis tick={AXIS} tickFormatter={(v: number) => format.number(v, { notation: "compact" })} width={48} />
          <Tooltip {...TOOLTIP} formatter={(value) => [`${format.number(Number(value))} ₸`, t("revenue")]} />
          <Bar dataKey="revenue" fill={PALETTE[2]} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
