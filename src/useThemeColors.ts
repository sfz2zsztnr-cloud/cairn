import { useEffect, useState } from "react";
import { ASSET_CLASSES, type AssetClass } from "../shared/types.ts";

/**
 * Les attributs SVG de Recharts n'acceptent pas var(--x) partout : on lit les
 * jetons CSS résolus et on les relit quand le thème du système change.
 */
function read() {
  const s = getComputedStyle(document.documentElement);
  const v = (n: string) => s.getPropertyValue(n).trim();
  return {
    classes: Object.fromEntries(ASSET_CLASSES.map((c) => [c, v(`--c-${c}`)])) as Record<AssetClass, string>,
    line: v("--c-cash"),
    surface: v("--surface"),
    grid: v("--grid"),
    text2: v("--text-2"),
    text3: v("--text-3"),
  };
}

export function useThemeColors() {
  const [colors, setColors] = useState(read);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const on = () => setColors(read());
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return colors;
}
