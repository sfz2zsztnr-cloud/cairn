import type {
  Account, ManualAssetInput, PortfolioResponse, PositionInput, PropertyEstimate, PropertyInput, SecurityHit,
} from "../shared/types.ts";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (res.status === 401 && !path.startsWith("/api/auth/")) {
    window.dispatchEvent(new Event("cairn:unauthorized"));
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`);
  return body as T;
}

export interface BankSessionSummary {
  sessionId: string;
  bank: string;
  validUntil: string;
  accounts: number;
}

export const api = {
  authStatus: () => request<{ required: boolean; authenticated: boolean }>("/api/auth/status"),
  login: (code: string) => request<{ ok: true }>("/api/auth/login", { method: "POST", body: JSON.stringify({ code }) }),
  logout: () => request<void>("/api/auth/logout", { method: "POST" }),
  portfolio: () => request<PortfolioResponse>("/api/portfolio"),
  sync: () => request<PortfolioResponse>("/api/sync", { method: "POST" }),
  addManual: (i: ManualAssetInput) =>
    request<Account>("/api/manual-assets", { method: "POST", body: JSON.stringify(i) }),
  updateManual: (id: string, i: ManualAssetInput) =>
    request<Account>(`/api/manual-assets/${id}`, { method: "PUT", body: JSON.stringify(i) }),
  searchSecurities: (q: string) => request<SecurityHit[]>(`/api/securities/search?q=${encodeURIComponent(q)}`),
  upsertPosition: (id: string, p: PositionInput) =>
    request<Account>(`/api/manual-assets/${id}/positions`, { method: "PUT", body: JSON.stringify(p) }),
  removePosition: (id: string, symbol: string) =>
    request<Account>(`/api/manual-assets/${id}/positions/${encodeURIComponent(symbol)}`, { method: "DELETE" }),
  estimateProperty: (p: PropertyInput) =>
    request<{ place: { label: string }; estimate: PropertyEstimate }>("/api/real-estate/estimate", {
      method: "POST",
      body: JSON.stringify(p),
    }),
  saveNote: (accountId: string, note: string) =>
    request<{ accountId: string; note: string }>("/api/notes", { method: "PUT", body: JSON.stringify({ accountId, note }) }),
  saveGoal: (goal: number | null) =>
    request<{ goal: number | null }>("/api/goal", { method: "PUT", body: JSON.stringify({ goal }) }),
  removeManual: (id: string) => request<void>(`/api/manual-assets/${id}`, { method: "DELETE" }),
  banks: (country: string) =>
    request<{ name: string; country: string; logo?: string }[]>(`/api/banks?country=${country}`),
  bankSessions: () => request<BankSessionSummary[]>("/api/banks/sessions"),
  connectBank: (bank: string, country: string) =>
    request<{ url: string }>("/api/banks/connect", {
      method: "POST",
      body: JSON.stringify({ bank, country }),
    }),
  revokeBank: (id: string) => request<void>(`/api/banks/sessions/${id}`, { method: "DELETE" }),
};
