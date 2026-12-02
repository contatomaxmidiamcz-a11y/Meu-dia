// Limitação de tentativas na interface (freio contra tentativa e erro; a proteção real
// é o custo da derivação de chave + a força da senha).
const KEY = 'meudia.tentativas';

interface Fails {
  n: number;
  until: number;
}

function read(): Fails {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '');
    if (typeof v?.n === 'number' && typeof v?.until === 'number') return v;
  } catch {
    /* ignore */
  }
  return { n: 0, until: 0 };
}

export function lockedSeconds(): number {
  return Math.max(0, Math.ceil((read().until - Date.now()) / 1000));
}

export function registerFailure(): void {
  const f = read();
  const n = f.n + 1;
  const wait = n >= 3 ? Math.min(5 * 2 ** (n - 3), 300) : 0; // 5s, 10s, 20s ... até 5 min
  try {
    localStorage.setItem(KEY, JSON.stringify({ n, until: wait ? Date.now() + wait * 1000 : 0 }));
  } catch {
    /* ignore */
  }
}

export function clearFailures(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export const MIN_PASSWORD = 8;

export function checkNewCredentials(user: string, pass: string, confirm: string): string | null {
  if (user.trim().length < 2) return 'O usuário precisa ter pelo menos 2 caracteres.';
  if (pass.length < MIN_PASSWORD) return `A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`;
  if (pass.toLowerCase() === user.trim().toLowerCase()) return 'A senha não pode ser igual ao usuário.';
  if (pass !== confirm) return 'As senhas não são iguais.';
  return null;
}
