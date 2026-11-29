const P = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export const Icon = {
  home: () => (<svg viewBox="0 0 24 24" {...P}><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" /></svg>),
  wallet: () => (<svg viewBox="0 0 24 24" {...P}><rect x="3" y="6" width="18" height="14" rx="2" /><path d="M16 13h2M3 10h18M7 6V4h10v2" /></svg>),
  chart: () => (<svg viewBox="0 0 24 24" {...P}><path d="M4 19h16M6 15l4-5 4 3 5-7" /></svg>),
  link: () => (<svg viewBox="0 0 24 24" {...P}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></svg>),
  refresh: () => (<svg viewBox="0 0 24 24" {...P}><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16m0 4v-4h-4" /></svg>),
  eye: () => (<svg viewBox="0 0 24 24" {...P}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>),
  eyeOff: () => (<svg viewBox="0 0 24 24" {...P}><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.9 8.3 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>),
  lock: () => (<svg viewBox="0 0 24 24" {...P}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>),
};

export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <ellipse cx="16" cy="25" rx="11" ry="4" fill="var(--accent)" />
      <ellipse cx="16" cy="16.5" rx="8" ry="3.6" fill="var(--accent)" opacity="0.75" />
      <ellipse cx="16" cy="9" rx="5" ry="3" fill="var(--accent)" opacity="0.5" />
    </svg>
  );
}
