const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const eurCents = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const pct = new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" });
const pctPlain = new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 1 });
const qty = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 6 });
const compact = new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 1 });

export const MASK = "•••••";

export const fmt = {
  eur: (n: number) => eur.format(n),
  eurCents: (n: number) => eurCents.format(n),
  signedEur: (n: number) => (n > 0 ? "+" : "") + eur.format(n),
  pct: (n: number) => pct.format(n),
  share: (n: number) => pctPlain.format(n),
  qty: (n: number) => qty.format(n),
  compactEur: (n: number) => `${compact.format(n)} €`,
  date: (iso: string) =>
    new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }),
  /** « 9 692 €/m² · 1 726 ventes à moins d'1 km (janv. 2025 – déc. 2025) ». */
  estimate: (e: { pricePerSqm: number; sales: number; scope: "nearby" | "commune"; from: string; to: string }) =>
    `${eur.format(e.pricePerSqm)}/m² · médiane de ${e.sales} ventes ${e.scope === "nearby" ? "à moins d'1 km" : "dans la commune"} (${new Date(e.from).toLocaleDateString("fr-FR", { month: "short", year: "numeric" })} – ${new Date(e.to).toLocaleDateString("fr-FR", { month: "short", year: "numeric" })})`,
  dayMonth: (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }),
  monthYear: (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { month: "short", year: "2-digit" }),
};

/** « 7 mois », « 1 an », « 3 ans et 2 mois », « moins d'un mois ». */
export function holdingDuration(months: number): string {
  if (months < 1) return "moins d'un mois";
  const y = Math.floor(months / 12);
  const m = months % 12;
  const ys = y ? `${y} an${y > 1 ? "s" : ""}` : "";
  const ms = m ? `${m} mois` : "";
  return ys && ms ? `${ys} et ${ms}` : ys || ms;
}
