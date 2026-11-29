/** Primitives cryptographiques en WebCrypto : identiques sous Node 22 et Cloudflare Workers. */
const enc = new TextEncoder();
const subtle = globalThis.crypto.subtle;

export const toBase64 = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b instanceof Uint8Array ? b : new Uint8Array(b))));
export const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const toHex = (b: ArrayBuffer) =>
  [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

const bytes = (d: string | Uint8Array): Uint8Array<ArrayBuffer> =>
  typeof d === "string" ? enc.encode(d) : new Uint8Array(d);

export async function sha256(data: string | Uint8Array): Promise<ArrayBuffer> {
  return subtle.digest("SHA-256", bytes(data));
}

export async function hmac(
  hash: "SHA-256" | "SHA-512",
  key: string | Uint8Array,
  data: string | Uint8Array,
): Promise<ArrayBuffer> {
  const k = await subtle.importKey("raw", bytes(key), { name: "HMAC", hash }, false, ["sign"]);
  return subtle.sign("HMAC", k, bytes(data));
}

export function randomToken(byteLength = 32): string {
  const b = globalThis.crypto.getRandomValues(new Uint8Array(byteLength));
  return toBase64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Comparaison à temps constant de deux chaînes (via leurs empreintes, de même longueur). */
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([sha256(a), sha256(b)]).then((r) => r.map((v) => new Uint8Array(v)));
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
