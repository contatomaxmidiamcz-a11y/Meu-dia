import { useCallback, useEffect, useState } from 'react';
import type { Reminder } from './types';

const FLAG = 'meudia.avisos';
const subs = new Set<() => void>();
const TEXT_FLAG = 'meudia.avisoTexto';

/** Por padrão a notificação não mostra o texto do lembrete (aparece na tela bloqueada do aparelho). */
export function showTextInNotifications(): boolean {
  try {
    return localStorage.getItem(TEXT_FLAG) === '1';
  } catch {
    return false;
  }
}

export function setShowTextInNotifications(on: boolean): void {
  try {
    if (on) localStorage.setItem(TEXT_FLAG, '1');
    else localStorage.removeItem(TEXT_FLAG);
  } catch {
    /* ignore */
  }
  subs.forEach((s) => s());
}


export type NotifState = 'unsupported' | 'denied' | 'off' | 'on';

export function notificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

function readState(): NotifState {
  if (!notificationsSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  let flag = false;
  try {
    flag = localStorage.getItem(FLAG) === '1';
  } catch {
    /* ignore */
  }
  return Notification.permission === 'granted' && flag ? 'on' : 'off';
}

export function useNotifState() {
  const [state, setState] = useState<NotifState>(readState);
  useEffect(() => {
    const l = () => setState(readState());
    subs.add(l);
    return () => void subs.delete(l);
  }, []);

  const enable = useCallback(async () => {
    if (!notificationsSupported()) return;
    // A permissão só é pedida aqui, quando a pessoa toca em "Ativar notificações".
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      try {
        localStorage.setItem(FLAG, '1');
      } catch {
        /* ignore */
      }
      subs.forEach((s) => s());
      void show('Avisos ativados', 'Você receberá avisos dos lembretes enquanto o Meu Dia estiver aberto e desbloqueado.');
    } else {
      subs.forEach((s) => s());
    }
  }, []);

  const disable = useCallback(() => {
    try {
      localStorage.removeItem(FLAG);
    } catch {
      /* ignore */
    }
    subs.forEach((s) => s());
  }, []);

  return { state, enable, disable };
}

export async function show(title: string, body: string, tag = 'meu-dia'): Promise<void> {
  if (!notificationsSupported() || Notification.permission !== 'granted') return;
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (reg) {
      await reg.showNotification(title, {
        body,
        icon: './icons/icon-192.png',
        badge: './icons/icon-192.png',
        tag
      });
      return;
    }
  } catch {
    /* cai para o construtor */
  }
  try {
    new Notification(title, { body, icon: './icons/icon-192.png' });
  } catch {
    /* alguns navegadores móveis só aceitam via service worker */
  }
}

export function notificationsEnabled(): boolean {
  return readState() === 'on';
}

/** Um lembrete "venceu" se a data passou ou se é hoje e o horário já chegou. Sem horário só vence em dias anteriores. */
export function isDue(r: Reminder, today: string, nowTime: string): boolean {
  if (r.done) return false;
  if (r.date < today) return true;
  return r.date === today && !!r.time && r.time <= nowTime;
}
