import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Snapshot } from "../../shared/types.ts";
import { netOf } from "../../shared/portfolio.ts";
import { fmt, MASK } from "../format.ts";
import { usePrivacy } from "../privacy.tsx";
import { useThemeColors } from "../useThemeColors.ts";

export function NetWorthChart({ history }: { history: Snapshot[] }) {
  const c = useThemeColors();
  const { hidden } = usePrivacy();
  const data = history.map((s) => ({ date: s.date, net: Math.round(netOf(s)) }));
  const values = data.map((d) => d.net);
  const min = Math.min(...values);
  const max = Math.max(...values);
  // Bornes « rondes » pour des graduations lisibles (ex. 200 k, 225 k, 250 k…).
  const step = niceStep((max - min) / 4 || Math.abs(max) / 10 || 1);
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step);

  return (
    <div style={{ width: "100%", height: 260 }} role="img" aria-label="Évolution du patrimoine net">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="nw-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={c.line} stopOpacity={0.22} />
              <stop offset="100%" stopColor={c.line} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={c.grid} />
          <XAxis
            dataKey="date"
            tickFormatter={fmt.monthYear}
            tick={{ fill: c.text3, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            minTickGap={48}
          />
          <YAxis
            domain={[lo, hi]}
            ticks={ticks}
            tickFormatter={(v: number) => (hidden ? "" : fmt.compactEur(v))}
            tick={{ fill: c.text3, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={hidden ? 8 : 64}
          />
          <Tooltip
            cursor={{ stroke: c.text3, strokeDasharray: "3 3" }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <div className="chart-tooltip">
                  <div className="muted">{fmt.date(String(payload[0].payload.date))}</div>
                  <div className="v num">{hidden ? MASK : fmt.eur(Number(payload[0].value))}</div>
                </div>
              ) : null
            }
          />
          <Area
            type="monotone"
            dataKey="net"
            stroke={c.line}
            strokeWidth={2}
            fill="url(#nw-fill)"
            activeDot={{ r: 5, stroke: c.surface, strokeWidth: 2, fill: c.line }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function niceStep(raw: number): number {
  const p = 10 ** Math.floor(Math.log10(raw));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
