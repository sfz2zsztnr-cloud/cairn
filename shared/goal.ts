import type { Snapshot } from "./types.ts";
import { netOf } from "./portfolio.ts";

export interface GoalProgress {
  target: number;
  /** Part atteinte, entre 0 et 1. */
  ratio: number;
  /** Ce qu'il reste à gagner (0 si l'objectif est atteint). */
  remaining: number;
  reached: boolean;
  /** Rythme mensuel moyen du patrimoine net sur les 12 derniers mois, si l'historique couvre au moins 30 jours. */
  monthlyPace?: number;
  /** Date estimée (AAAA-MM-JJ) à laquelle l'objectif serait atteint à ce rythme, si le rythme est positif. */
  eta?: string;
}

const DAY = 86_400_000;
const MONTH_DAYS = 365.25 / 12;

/**
 * Avancement vers un objectif de patrimoine net, et projection simple : au
 * rythme moyen des 12 derniers mois (ou de tout l'historique s'il est plus court),
 * quand l'objectif serait-il atteint ?
 */
export function goalProgress(net: number, target: number, history: Snapshot[], today = new Date()): GoalProgress {
  const remaining = Math.max(0, target - net);
  const reached = net >= target;
  const ratio = target > 0 ? Math.min(1, Math.max(0, net / target)) : 0;
  const out: GoalProgress = { target, ratio, remaining, reached };

  const yearAgo = new Date(today.getTime() - 365 * DAY).toISOString().slice(0, 10);
  const series = history.filter((s) => s.date >= yearAgo);
  if (series.length < 2) return out;
  const first = series[0];
  const days = (today.getTime() - Date.parse(first.date)) / DAY;
  if (days < 30) return out;
  out.monthlyPace = (net - netOf(first)) / (days / MONTH_DAYS);
  if (!reached && out.monthlyPace > 0) {
    const daysLeft = (remaining / out.monthlyPace) * MONTH_DAYS;
    out.eta = new Date(today.getTime() + daysLeft * DAY).toISOString().slice(0, 10);
  }
  return out;
}

/** Lit un montant saisi au clavier (« 250 000 », « 250000 € », « 1,5 M »…) ; undefined si illisible. */
/** Objectif maximal accepté (garde-fou contre une faute de frappe). */
export const GOAL_MAX = 1_000_000_000_000;

export function parseGoalInput(text: string): number | undefined {
  const t = text.toLowerCase().replace(/[\s  €]/g, "").replace(",", ".");
  const m = /^(\d+(?:\.\d+)?)(k|m)?$/.exec(t);
  if (!m) return undefined;
  const n = Number(m[1]) * (m[2] === "k" ? 1_000 : m[2] === "m" ? 1_000_000 : 1);
  return n > 0 && n <= GOAL_MAX ? Math.round(n) : undefined;
}
