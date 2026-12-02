// Criptografia 100% local (Web Crypto): PBKDF2-SHA256 (600 mil iterações) -> AES-GCM 256.
// A chave nunca é gravada; ela existe só na memória enquanto o app está desbloqueado.
const enc = new TextEncoder();
const dec = new TextDecoder();

export const ITER = 600_000;

export interface Sealed {
  iv: string;
  ct: string;
}

export function toB64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(s);
}

export function fromB64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function randomBytes(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n));
}

/** Usuário e senha entram juntos na derivação: errar qualquer um dos dois não abre. */
export async function deriveKey(user: string, pass: string, salt: Uint8Array, iterations = ITER): Promise<CryptoKey> {
  const secret = user.trim().toLowerCase().normalize('NFKC') + '\u0000' + pass.normalize('NFKC');
  const material = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function seal(key: CryptoKey, text: string): Promise<Sealed> {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, enc.encode(text));
  return { iv: toB64(iv), ct: toB64(ct) };
}

/** Lança erro se a chave estiver errada ou o dado tiver sido alterado (AES-GCM autentica). */
export async function open(key: CryptoKey, s: Sealed): Promise<string> {
  const pt = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromB64(s.iv) as BufferSource },
    key,
    fromB64(s.ct) as BufferSource
  );
  return dec.decode(pt);
}
