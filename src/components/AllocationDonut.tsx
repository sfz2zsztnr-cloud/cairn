import { useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { ASSET_CLASSES, ASSET_CLASS_LABELS, type AssetClass } from "../../shared/types.ts";
import { fmt } from "../format.ts";
import { Amount } from "../privacy.tsx";
import { useThemeColors } from "../useThemeColors.ts";

export function AllocationDonut({ byClass }: { byClass: Record<AssetClass, number> }) {
  const c = useThemeColors();
  const [active, setActive] = useState<AssetClass | null>(null);
  const total = ASSET_CLASSES.reduce((s, k) => s + Math.max(0, byClass[k]), 0);
  // L'ordre des classes (donc des couleurs) est fixe ; seules les classes non nulles sont tracées.
  const data = ASSET_CLASSES.filter((k) => byClass[k] > 0).map((k) => ({ key: k, value: byClass[k] }));
  const shown = active ? data.find((d) => d.key === active) : undefined;

  return (
    <div>
      <div style={{ position: "relative", height: 200 }}>
        <ResponsiveContainer>
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="key"
              innerRadius="68%"
              outerRadius="100%"
              paddingAngle={1.2}
              stroke={c.surface}
              strokeWidth={2}
              cornerRadius={3}
              isAnimationActive={false}
              onMouseEnter={(_, i) => setActive(data[i].key)}
              onMouseLeave={() => setActive(null)}
            >
              {data.map((d) => (
                <Cell key={d.key} fill={c.classes[d.key]} opacity={active && active !== d.key ? 0.35 : 1} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", pointerEvents: "none", textAlign: "center" }}>
          <div>
            <div className="muted small">{shown ? ASSET_CLASS_LABELS[shown.key] : "Actifs bruts"}</div>
            <div style={{ fontWeight: 700, fontSize: 18 }}>
              <Amount value={shown ? shown.value : total} format={fmt.eur} />
            </div>
            {shown && <div className="muted small">{fmt.share(shown.value / total)}</div>}
          </div>
        </div>
      </div>
      <ul className="legend">
        {data.map((d) => (
          <li
            key={d.key}
            className={active === d.key ? "hl" : undefined}
            onMouseEnter={() => setActive(d.key)}
            onMouseLeave={() => setActive(null)}
          >
            <span className="swatch" style={{ background: c.classes[d.key] }} />
            <span>{ASSET_CLASS_LABELS[d.key]}</span>
            <Amount value={d.value} format={fmt.eur} />
            <span className="share num">{fmt.share(d.value / total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
