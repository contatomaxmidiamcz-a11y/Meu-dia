import { AppData, STATUSES, Appointment, Reminder, ShoppingItem, Task, TaskStatus } from './types';
import { TIME_RE, isValidISODate, toISODate } from './dates';
import { ITER, deriveKey, fromB64, open, seal } from './crypto';
import type { Session } from './vault';

export const BACKUP_VERSION = 1;
const MAX_BYTES = 5 * 1024 * 1024;

export function buildBackup(data: AppData): string {
  return JSON.stringify(
    { app: 'meu-dia', version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data },
    null,
    2
  );
}

export function backupFileName(): string {
  return `meu-dia-backup-${toISODate(new Date())}.json`;
}

export interface EncryptedBackup {
  app: 'meu-dia';
  version: 2;
  encrypted: true;
  kdf: { name: 'PBKDF2-SHA256'; iterations: number; salt: string };
  iv: string;
  ct: string;
}

/** O backup sai criptografado com a mesma chave do cofre: só abre com o usuário e a senha atuais. */
export async function buildEncryptedBackup(data: AppData, session: Session): Promise<string> {
  const sealed = await seal(session.key, buildBackup(data));
  const out: EncryptedBackup = {
    app: 'meu-dia',
    version: 2,
    encrypted: true,
    kdf: { name: 'PBKDF2-SHA256', iterations: session.iter, salt: session.salt },
    iv: sealed.iv,
    ct: sealed.ct
  };
  return JSON.stringify(out);
}

/** Devolve o backup criptografado se o texto for um; null se for outro tipo de arquivo. */
export function parseEncryptedBackup(text: string): EncryptedBackup | null {
  try {
    const o = JSON.parse(text);
    if (
      isObj(o) && o.app === 'meu-dia' && o.version === 2 && o.encrypted === true &&
      isObj(o.kdf) && typeof o.kdf.salt === 'string' && typeof o.kdf.iterations === 'number' &&
      o.kdf.iterations >= 100_000 && o.kdf.iterations <= 5_000_000 &&
      typeof o.iv === 'string' && typeof o.ct === 'string'
    ) {
      return o as unknown as EncryptedBackup;
    }
  } catch {
    /* não é JSON */
  }
  return null;
}

export async function decryptBackup(b: EncryptedBackup, user: string, pass: string): Promise<string | null> {
  try {
    const key = await deriveKey(user, pass, fromB64(b.kdf.salt), b.kdf.iterations || ITER);
    return await open(key, { iv: b.iv, ct: b.ct });
  } catch {
    return null;
  }
}

export function downloadText(text: string): void {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = backupFileName();
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

type Result = { ok: true; data: AppData } | { ok: false; error: string };

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const optStr = (v: unknown) => v === undefined || v === null || typeof v === 'string';

function fail(error: string): Result {
  return { ok: false, error };
}

export function validateBackupText(text: string, size = text.length): Result {
  if (size > MAX_BYTES) return fail('O arquivo é grande demais para ser um backup do Meu Dia.');
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail('O arquivo não é um JSON válido.');
  }
  if (!isObj(raw) || raw.app !== 'meu-dia') return fail('Este arquivo não é um backup do Meu Dia.');
  if (typeof raw.version !== 'number' || raw.version > BACKUP_VERSION || raw.version < 1)
    return fail('Versão de backup não reconhecida.');
  const d = raw.data;
  if (!isObj(d)) return fail('O backup não tem a seção de dados.');
  for (const k of ['appointments', 'reminders', 'shopping', 'tasks']) {
    if (!Array.isArray(d[k])) return fail(`O backup está incompleto (faltam "${k}").`);
  }

  const ids = new Set<string>();
  const checkId = (id: unknown, where: string): string | null => {
    if (typeof id !== 'string' || !id || id.length > 100) return `Item sem identificador em ${where}.`;
    if (ids.has(id)) return `Identificador repetido em ${where}.`;
    ids.add(id);
    return null;
  };
  const title = (v: unknown) => typeof v === 'string' && v.trim().length > 0 && v.length <= 500;

  const appointments: Appointment[] = [];
  for (const a of d.appointments as unknown[]) {
    if (!isObj(a)) return fail('Compromisso inválido no backup.');
    const e = checkId(a.id, 'compromissos');
    if (e) return fail(e);
    if (!title(a.title) || !isValidISODate(a.date)) return fail('Compromisso com título ou data inválidos.');
    if (a.time != null && !(typeof a.time === 'string' && TIME_RE.test(a.time)))
      return fail('Compromisso com horário inválido.');
    appointments.push({
      id: a.id as string,
      title: (a.title as string).trim(),
      date: a.date as string,
      time: a.time ? (a.time as string) : undefined,
      allDay: a.allDay === true
    });
  }

  const reminders: Reminder[] = [];
  for (const r of d.reminders as unknown[]) {
    if (!isObj(r)) return fail('Lembrete inválido no backup.');
    const e = checkId(r.id, 'lembretes');
    if (e) return fail(e);
    if (!title(r.title) || !isValidISODate(r.date)) return fail('Lembrete com título ou data inválidos.');
    if (r.time != null && !(typeof r.time === 'string' && TIME_RE.test(r.time)))
      return fail('Lembrete com horário inválido.');
    reminders.push({
      id: r.id as string,
      title: (r.title as string).trim(),
      date: r.date as string,
      time: r.time ? (r.time as string) : undefined,
      done: r.done === true,
      notifiedAt: typeof r.notifiedAt === 'number' ? r.notifiedAt : undefined
    });
  }

  const shopping: ShoppingItem[] = [];
  for (const s of d.shopping as unknown[]) {
    if (!isObj(s)) return fail('Item de compra inválido no backup.');
    const e = checkId(s.id, 'compras');
    if (e) return fail(e);
    if (!title(s.name)) return fail('Item de compra sem nome.');
    if (!optStr(s.qty) || !optStr(s.unit)) return fail('Item de compra com quantidade inválida.');
    shopping.push({
      id: s.id as string,
      name: (s.name as string).trim(),
      qty: (s.qty as string | undefined) || undefined,
      unit: (s.unit as string | undefined) || undefined,
      bought: s.bought === true,
      createdAt: typeof s.createdAt === 'number' ? s.createdAt : Date.now(),
      boughtAt: typeof s.boughtAt === 'number' ? s.boughtAt : undefined
    });
  }

  const tasks: Task[] = [];
  for (const t of d.tasks as unknown[]) {
    if (!isObj(t)) return fail('Cartão inválido no backup.');
    const e = checkId(t.id, 'planejamento');
    if (e) return fail(e);
    if (!title(t.title)) return fail('Cartão sem título.');
    if (!STATUSES.includes(t.status as TaskStatus)) return fail('Cartão com coluna desconhecida.');
    if (!optStr(t.note)) return fail('Cartão com anotação inválida.');
    if (t.due != null && !isValidISODate(t.due)) return fail('Cartão com prazo inválido.');
    tasks.push({
      id: t.id as string,
      title: (t.title as string).trim(),
      note: (t.note as string | undefined) || undefined,
      due: (t.due as string | undefined) || undefined,
      status: t.status as TaskStatus
    });
  }

  return { ok: true, data: { appointments, reminders, shopping, tasks } };
}
