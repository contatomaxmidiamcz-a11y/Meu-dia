export type TaskStatus = 'todo' | 'doing' | 'done';

export interface Appointment {
  id: string;
  title: string;
  date: string; // AAAA-MM-DD (data local)
  time?: string; // HH:MM (24h)
  allDay: boolean;
}

export interface Reminder {
  id: string;
  title: string;
  date: string;
  time?: string;
  done: boolean;
  notifiedAt?: number;
}

export interface ShoppingItem {
  id: string;
  name: string;
  qty?: string;
  unit?: string;
  bought: boolean;
  createdAt: number;
  boughtAt?: number;
}

export interface Task {
  id: string;
  title: string;
  note?: string;
  due?: string;
  status: TaskStatus;
}

export interface AppData {
  appointments: Appointment[];
  reminders: Reminder[];
  shopping: ShoppingItem[];
  tasks: Task[];
}

export const EMPTY_DATA: AppData = { appointments: [], reminders: [], shopping: [], tasks: [] };

export const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: 'A fazer',
  doing: 'Em andamento',
  done: 'Concluído'
};
export const STATUSES: TaskStatus[] = ['todo', 'doing', 'done'];
export const UNITS = ['un', 'kg', 'g', 'L', 'ml', 'pacote', 'caixa', 'dúzia', 'maço'];

export function newId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}
