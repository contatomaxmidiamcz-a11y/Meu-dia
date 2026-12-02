import { kvDel, kvGet, kvSet } from './db';
import { AppData, EMPTY_DATA } from './types';
import { ITER, Sealed, deriveKey, fromB64, open, randomBytes, seal, toB64 } from './crypto';

const VAULT_KEY = 'vault';
const REMEMBER_KEY = 'remember'; // chave não exportável guardada no aparelho ("manter conectado")
const LEGACY_KEY = 'data'; // versão sem senha: dados em texto puro (migrados na primeira entrada)
const CHECK_TEXT = 'meu-dia-ok';

export class BadCredentials extends Error {
  constructor() {
    super('Usuário ou senha incorretos');
  }
}

export interface Session {
  key: CryptoKey;
  salt: string;
  iter: number;
  check: Sealed;
}

interface VaultRecord {
  v: 1;
  salt: string;
  iter: number;
  check: Sealed;
  data: Sealed;
}

// Só a sessão mais recente pode gravar (evita uma gravação atrasada, feita com a chave antiga,
// sobrescrever o cofre depois de trocar usuário/senha).
let currentSalt = '';
let queue: Promise<unknown> = Promise.resolve();

function normalize(d: unknown): AppData {
  const o = (d && typeof d === 'object' ? d : {}) as Partial<AppData>;
  return {
    appointments: Array.isArray(o.appointments) ? o.appointments : EMPTY_DATA.appointments,
    reminders: Array.isArray(o.reminders) ? o.reminders : EMPTY_DATA.reminders,
    shopping: Array.isArray(o.shopping) ? o.shopping : EMPTY_DATA.shopping,
    tasks: Array.isArray(o.tasks) ? o.tasks : EMPTY_DATA.tasks
  };
}

export async function vaultState(): Promise<{ exists: boolean; legacy?: AppData }> {
  const rec = await kvGet<VaultRecord>(VAULT_KEY);
  if (rec) return { exists: true };
  const legacy = await kvGet<AppData>(LEGACY_KEY);
  return { exists: false, legacy: legacy ? normalize(legacy) : undefined };
}

async function write(session: Session, data: AppData): Promise<void> {
  const rec: VaultRecord = {
    v: 1,
    salt: session.salt,
    iter: session.iter,
    check: session.check,
    data: await seal(session.key, JSON.stringify(data))
  };
  if (session.salt !== currentSalt) return; // sessão antiga: descarta
  await kvSet(VAULT_KEY, rec);
}

export function saveVault(session: Session, data: AppData): Promise<void> {
  const run = queue.then(() => write(session, data));
  queue = run.catch(() => undefined);
  return run;
}

async function newSession(user: string, pass: string): Promise<Session> {
  const salt = randomBytes(16);
  const key = await deriveKey(user, pass, salt, ITER);
  return { key, salt: toB64(salt), iter: ITER, check: await seal(key, CHECK_TEXT) };
}

export async function createVault(user: string, pass: string, initial: AppData): Promise<Session> {
  const session = await newSession(user, pass);
  currentSalt = session.salt;
  await saveVault(session, initial);
  await kvDel(LEGACY_KEY); // apaga a cópia em texto puro, se existir
  return session;
}

export async function unlockVault(user: string, pass: string): Promise<{ session: Session; data: AppData }> {
  const rec = await kvGet<VaultRecord>(VAULT_KEY);
  if (!rec) throw new Error('Cofre não encontrado');
  const key = await deriveKey(user, pass, fromB64(rec.salt), rec.iter);
  try {
    if ((await open(key, rec.check)) !== CHECK_TEXT) throw new BadCredentials();
  } catch {
    throw new BadCredentials();
  }
  const session: Session = { key, salt: rec.salt, iter: rec.iter, check: rec.check };
  const data = normalize(JSON.parse(await open(key, rec.data)));
  currentSalt = session.salt;
  return { session, data };
}

/** Troca usuário/senha: nova chave, novo salt, tudo recriptografado. */
export async function rekeyVault(user: string, pass: string, data: AppData): Promise<Session> {
  const session = await newSession(user, pass);
  currentSalt = session.salt;
  await saveVault(session, data);
  return session;
}

export async function readVaultSalt(): Promise<string | null> {
  const rec = await kvGet<VaultRecord>(VAULT_KEY);
  return rec ? rec.salt : null;
}

export async function readVaultData(session: Session): Promise<AppData | null> {
  const rec = await kvGet<VaultRecord>(VAULT_KEY);
  if (!rec || rec.salt !== session.salt) return null;
  return normalize(JSON.parse(await open(session.key, rec.data)));
}

export async function wipeVault(): Promise<void> {
  currentSalt = '';
  await kvDel(VAULT_KEY, LEGACY_KEY, REMEMBER_KEY);
}

/** "Manter conectado": guarda a chave (não exportável) no IndexedDB deste aparelho. */
export async function rememberSession(session: Session): Promise<void> {
  await kvSet(REMEMBER_KEY, { key: session.key, salt: session.salt, iter: session.iter, check: session.check });
}

export async function forgetSession(): Promise<void> {
  await kvDel(REMEMBER_KEY);
}

export async function isRemembered(): Promise<boolean> {
  return (await kvGet(REMEMBER_KEY)) !== undefined;
}

/** Tenta abrir o cofre com a chave guardada. Se não servir mais (ex.: senha trocada), esquece. */
export async function restoreSession(): Promise<{ session: Session; data: AppData } | null> {
  try {
    const saved = await kvGet<Session>(REMEMBER_KEY);
    const rec = await kvGet<VaultRecord>(VAULT_KEY);
    if (!saved || !rec || saved.salt !== rec.salt || !(saved.key instanceof CryptoKey)) {
      if (saved) await forgetSession();
      return null;
    }
    if ((await open(saved.key, rec.check)) !== CHECK_TEXT) throw new BadCredentials();
    const data = normalize(JSON.parse(await open(saved.key, rec.data)));
    const session: Session = { key: saved.key, salt: rec.salt, iter: rec.iter, check: rec.check };
    currentSalt = session.salt;
    return { session, data };
  } catch {
    await forgetSession().catch(() => undefined);
    return null;
  }
}
