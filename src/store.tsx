import { createContext, ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Session, readVaultData, readVaultSalt, saveVault } from './vault';
import { addDays, timeOf, toISODate } from './dates';
import {
  AppData,
  Appointment,
  Reminder,
  ShoppingItem,
  Task,
  TaskStatus,
  newId
} from './types';

type Draft<T> = Omit<T, 'id'>;

export interface Actions {
  addAppointment(a: Draft<Appointment>): void;
  updateAppointment(id: string, patch: Partial<Appointment>): void;
  deleteAppointment(id: string): void;

  addReminder(r: Omit<Draft<Reminder>, 'done'>): void;
  updateReminder(id: string, patch: Partial<Reminder>): void;
  deleteReminder(id: string): void;
  setReminderDone(id: string, done: boolean): void;
  postponeReminder(id: string): void;
  markNotified(ids: string[]): void;

  addShopping(name: string, qty?: string, unit?: string): void;
  updateShopping(id: string, patch: Partial<ShoppingItem>): void;
  setBought(id: string, bought: boolean): void;
  deleteShopping(id: string): void;
  clearBought(): void;

  addTask(t: { title: string; note?: string; due?: string; status?: TaskStatus }): void;
  updateTask(id: string, patch: Partial<Task>): void;
  deleteTask(id: string): void;
  moveTask(id: string, status: TaskStatus, beforeId?: string): void;

  replaceAll(data: AppData): void;
}

interface Store {
  data: AppData;
  ready: boolean;
  storageError: string | null;
  now: Date;
  today: string;
  actions: Actions;
}

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider ausente');
  return s;
}

const clean = (s?: string) => {
  const v = s?.trim();
  return v ? v : undefined;
};

export function StoreProvider({
  initial,
  session,
  onSessionLost,
  children
}: {
  initial: AppData;
  session: Session;
  onSessionLost: () => void;
  children: ReactNode;
}) {
  const [data, setData] = useState<AppData>(initial);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const channel = useRef<BroadcastChannel | null>(null);
  const lastJson = useRef(JSON.stringify(initial));
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const lostRef = useRef(onSessionLost);
  lostRef.current = onSessionLost;
  const ready = true;

  useEffect(() => {
    navigator.storage?.persist?.().catch(() => undefined);
  }, []);

  // Grava (criptografado) a cada mudança.
  useEffect(() => {
    const json = JSON.stringify(data);
    if (json === lastJson.current) return;
    lastJson.current = json;
    saveVault(sessionRef.current, data)
      .then(() => {
        setStorageError(null);
        channel.current?.postMessage('changed');
      })
      .catch(() =>
        setStorageError('Não foi possível salvar. Exporte um backup em Ajustes para não perder nada.')
      );
  }, [data]);

  // Sincroniza abas abertas ao mesmo tempo; se a senha mudou em outra aba, bloqueia esta.
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel('meu-dia');
    channel.current = ch;
    ch.onmessage = async () => {
      try {
        const salt = await readVaultSalt();
        if (salt !== sessionRef.current.salt) {
          lostRef.current();
          return;
        }
        const d = await readVaultData(sessionRef.current);
        if (!d) return;
        const json = JSON.stringify(d);
        if (json !== lastJson.current) {
          lastJson.current = json;
          setData(d);
        }
      } catch {
        /* ignora */
      }
    };
    return () => ch.close();
  }, []);

  // Relógio: mantém "hoje" e "atrasado" corretos com o app aberto.
  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = setInterval(tick, 15_000);
    const vis = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('focus', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('focus', tick);
    };
  }, []);

  const today = toISODate(now);
  const todayRef = useRef(today);
  todayRef.current = today;

  const actions = useMemo<Actions>(() => {
    const set = (fn: (d: AppData) => AppData) => setData((d) => fn(d));
    return {
      addAppointment: (a) =>
        set((d) => ({
          ...d,
          appointments: [...d.appointments, { ...a, title: a.title.trim(), id: newId() }]
        })),
      updateAppointment: (id, patch) =>
        set((d) => ({ ...d, appointments: d.appointments.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
      deleteAppointment: (id) => set((d) => ({ ...d, appointments: d.appointments.filter((x) => x.id !== id) })),

      addReminder: (r) =>
        set((d) => ({
          ...d,
          reminders: [...d.reminders, { ...r, title: r.title.trim(), done: false, id: newId() }]
        })),
      updateReminder: (id, patch) =>
        set((d) => ({
          ...d,
          reminders: d.reminders.map((x) => {
            if (x.id !== id) return x;
            const next = { ...x, ...patch };
            // Mudou quando toca? Então pode avisar de novo.
            if (next.date !== x.date || next.time !== x.time) next.notifiedAt = undefined;
            return next;
          })
        })),
      deleteReminder: (id) => set((d) => ({ ...d, reminders: d.reminders.filter((x) => x.id !== id) })),
      setReminderDone: (id, done) =>
        set((d) => ({ ...d, reminders: d.reminders.map((x) => (x.id === id ? { ...x, done } : x)) })),
      postponeReminder: (id) =>
        set((d) => ({
          ...d,
          reminders: d.reminders.map((x) =>
            x.id === id ? { ...x, date: addDays(todayRef.current, 1), notifiedAt: undefined } : x
          )
        })),
      markNotified: (ids) =>
        set((d) => ({
          ...d,
          reminders: d.reminders.map((x) => (ids.includes(x.id) ? { ...x, notifiedAt: Date.now() } : x))
        })),

      addShopping: (name, qty, unit) =>
        set((d) => ({
          ...d,
          shopping: [
            ...d.shopping,
            { id: newId(), name: name.trim(), qty: clean(qty), unit: clean(unit), bought: false, createdAt: Date.now() }
          ]
        })),
      updateShopping: (id, patch) =>
        set((d) => ({ ...d, shopping: d.shopping.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
      setBought: (id, bought) =>
        set((d) => ({
          ...d,
          shopping: d.shopping.map((x) =>
            x.id === id ? { ...x, bought, boughtAt: bought ? Date.now() : undefined } : x
          )
        })),
      deleteShopping: (id) => set((d) => ({ ...d, shopping: d.shopping.filter((x) => x.id !== id) })),
      clearBought: () => set((d) => ({ ...d, shopping: d.shopping.filter((x) => !x.bought) })),

      addTask: (t) =>
        set((d) => ({
          ...d,
          tasks: [
            ...d.tasks,
            { id: newId(), title: t.title.trim(), note: clean(t.note), due: t.due || undefined, status: t.status ?? 'todo' }
          ]
        })),
      updateTask: (id, patch) =>
        set((d) => ({ ...d, tasks: d.tasks.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
      deleteTask: (id) => set((d) => ({ ...d, tasks: d.tasks.filter((x) => x.id !== id) })),
      moveTask: (id, status, beforeId) =>
        set((d) => {
          const t = d.tasks.find((x) => x.id === id);
          if (!t || id === beforeId) return d;
          const moved = { ...t, status };
          const rest = d.tasks.filter((x) => x.id !== id);
          const i = beforeId ? rest.findIndex((x) => x.id === beforeId) : -1;
          if (i >= 0) rest.splice(i, 0, moved);
          else rest.push(moved);
          return { ...d, tasks: rest };
        }),

      replaceAll: (next) => set(() => next)
    };
  }, []);

  const value = useMemo(
    () => ({ data, ready, storageError, now, today, actions }),
    [data, ready, storageError, now, today, actions]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function isReminderOverdue(r: Reminder, today: string, now: Date): boolean {
  if (r.done) return false;
  if (r.date < today) return true;
  return r.date === today && !!r.time && r.time <= timeOf(now);
}
