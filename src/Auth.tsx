import { FormEvent, ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppData, EMPTY_DATA } from './types';
import {
  BadCredentials,
  Session,
  createVault,
  forgetSession,
  rekeyVault,
  rememberSession,
  restoreSession,
  unlockVault,
  vaultState,
  wipeVault
} from './vault';
import { MIN_PASSWORD, checkNewCredentials, clearFailures, lockedSeconds, registerFailure } from './auth';
import { StoreProvider } from './store';
import { UIProvider } from './ui';

const HIDDEN_LOCK_MS = 5 * 60_000; // bloqueia se ficar 5 min em segundo plano
const IDLE_LOCK_MS = 15 * 60_000; // ou 15 min sem tocar em nada

interface AuthApi {
  lock(): void;
  session: Session;
  remembered: boolean;
  setRemembered(on: boolean): Promise<void>;
  changeCredentials(curUser: string, curPass: string, newUser: string, newPass: string, data: AppData): Promise<void>;
}
const Ctx = createContext<AuthApi | null>(null);
export function useAuth(): AuthApi {
  const a = useContext(Ctx);
  if (!a) throw new Error('AuthGate ausente');
  return a;
}

type Phase =
  | { k: 'loading' }
  | { k: 'error'; msg: string }
  | { k: 'setup'; legacy?: AppData }
  | { k: 'login'; notice?: string }
  | { k: 'open'; session: Session; initial: AppData; remembered: boolean };

export function AuthGate({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>({ k: 'loading' });

  const refresh = useCallback(async (notice?: string) => {
    try {
      const st = await vaultState();
      if (st.exists && !notice) {
        const restored = await restoreSession();
        if (restored) {
          setPhase({ k: 'open', session: restored.session, initial: restored.data, remembered: true });
          return;
        }
      }
      setPhase(st.exists ? { k: 'login', notice } : { k: 'setup', legacy: st.legacy });
    } catch {
      setPhase({
        k: 'error',
        msg: 'Este navegador não permite guardar dados (modo privativo ou armazenamento bloqueado). O Meu Dia precisa dele para funcionar.'
      });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Sair/bloquear: esquece também a chave guardada, então a próxima abertura pede a senha.
  const lock = useCallback(() => {
    void forgetSession().catch(() => undefined);
    setPhase({ k: 'login' });
  }, []);

  // Bloqueio automático.
  const open = phase.k === 'open';
  const keepOn = phase.k === 'open' && phase.remembered;
  useEffect(() => {
    if (!open || keepOn) return; // conectado de propósito: sem bloqueio automático
    let last = Date.now();
    let hiddenAt = 0;
    const touch = () => {
      last = Date.now();
    };
    const evs = ['pointerdown', 'keydown', 'touchstart', 'scroll'] as const;
    evs.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const vis = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > HIDDEN_LOCK_MS) lock();
      else hiddenAt = 0;
    };
    document.addEventListener('visibilitychange', vis);
    const id = setInterval(() => {
      if (Date.now() - last > IDLE_LOCK_MS) lock();
    }, 15_000);
    return () => {
      evs.forEach((e) => window.removeEventListener(e, touch));
      document.removeEventListener('visibilitychange', vis);
      clearInterval(id);
    };
  }, [open, keepOn, lock]);

  const api = useMemo<AuthApi | null>(() => {
    if (phase.k !== 'open') return null;
    return {
      lock,
      session: phase.session,
      remembered: phase.remembered,
      async setRemembered(on) {
        setPhase((p) => (p.k === 'open' ? { ...p, remembered: on } : p)); // resposta imediata na tela
        try {
          if (on) await rememberSession(phase.session);
          else await forgetSession();
        } catch {
          setPhase((p) => (p.k === 'open' ? { ...p, remembered: !on } : p));
        }
      },
      async changeCredentials(curUser, curPass, newUser, newPass, data) {
        await unlockVault(curUser, curPass); // confirma quem está pedindo (lança BadCredentials)
        const session = await rekeyVault(newUser, newPass, data);
        if (phase.remembered) await rememberSession(session); // mantém conectado com a chave nova
        setPhase((p) => (p.k === 'open' ? { ...p, session } : p));
      }
    };
  }, [phase, lock]);

  if (phase.k === 'loading') {
    return (
      <div className="auth">
        <p className="muted">Carregando…</p>
      </div>
    );
  }
  if (phase.k === 'error') {
    return (
      <div className="auth">
        <div className="auth-card">
          <h1>Meu Dia</h1>
          <p className="banner" role="alert">
            {phase.msg}
          </p>
        </div>
      </div>
    );
  }
  if (phase.k === 'setup') {
    return (
      <Setup
        legacy={phase.legacy}
        onCreate={async (user, pass, remember) => {
          const initial = phase.legacy ?? EMPTY_DATA;
          const session = await createVault(user, pass, initial);
          if (remember) await rememberSession(session).catch(() => undefined);
          clearFailures();
          setPhase({ k: 'open', session, initial, remembered: remember });
        }}
      />
    );
  }
  if (phase.k === 'login') {
    return (
      <Login
        notice={phase.notice}
        onLogin={async (user, pass, remember) => {
          const { session, data } = await unlockVault(user, pass);
          if (remember) await rememberSession(session).catch(() => undefined);
          clearFailures();
          setPhase({ k: 'open', session, initial: data, remembered: remember });
        }}
        onWipe={async () => {
          await wipeVault();
          clearFailures();
          await refresh();
        }}
      />
    );
  }

  return (
    <Ctx.Provider value={api!}>
      <StoreProvider initial={phase.initial} session={phase.session} onSessionLost={() => void refresh('A senha foi alterada em outra aba. Entre de novo.')}>
        <UIProvider>{children}</UIProvider>
      </StoreProvider>
    </Ctx.Provider>
  );
}

function PasswordField({
  label,
  value,
  onChange,
  show,
  autoComplete,
  autoFocus
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  show: boolean;
  autoComplete: string;
  autoFocus?: boolean;
}) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <input
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        autoCapitalize="none"
        spellCheck={false}
      />
    </label>
  );
}
export { PasswordField };

function Setup({ onCreate, legacy }: { onCreate: (user: string, pass: string, remember: boolean) => Promise<void>; legacy?: AppData }) {
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [ack, setAck] = useState(false);
  const [remember, setRemember] = useState(true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = checkNewCredentials(user, pass, confirm) ?? (ack ? null : 'Marque a confirmação para continuar.');
    if (problem) {
      setErr(problem);
      return;
    }
    setErr('');
    setBusy(true);
    try {
      await onCreate(user, pass, remember);
    } catch {
      setErr('Não foi possível criar o acesso neste navegador.');
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <form className="auth-card" onSubmit={submit} noValidate>
        <h1>Meu Dia</h1>
        <p className="auth-lead">Crie o seu acesso. Tudo o que você guardar aqui fica criptografado neste aparelho.</p>
        {legacy && <p className="hint">Os dados já salvos neste aparelho serão protegidos com este acesso.</p>}
        <label className="field">
          <span className="field-label">Usuário</span>
          <input
            autoFocus
            value={user}
            onChange={(e) => setUser(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={60}
          />
        </label>
        <PasswordField label={`Senha (mínimo ${MIN_PASSWORD} caracteres)`} value={pass} onChange={setPass} show={show} autoComplete="new-password" />
        <PasswordField label="Repita a senha" value={confirm} onChange={setConfirm} show={show} autoComplete="new-password" />
        <label className="check-row">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
          <span>Mostrar senha</span>
        </label>
        <label className="check-row check-top">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          <span>Manter conectado neste aparelho (não pede a senha de novo)</span>
        </label>
        <label className="check-row check-top">
          <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
          <span>Entendi que, se eu esquecer usuário ou senha, ninguém consegue recuperar os dados. Só o backup salva.</span>
        </label>
        {err && (
          <p className="field-error" role="alert">
            {err}
          </p>
        )}
        <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
          {busy ? 'Protegendo…' : 'Criar acesso'}
        </button>
      </form>
    </div>
  );
}

function Login({
  onLogin,
  onWipe,
  notice
}: {
  onLogin: (user: string, pass: string, remember: boolean) => Promise<void>;
  onWipe: () => Promise<void>;
  notice?: string;
}) {
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(lockedSeconds());
  const [forgot, setForgot] = useState(false);
  const passRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setInterval(() => setWait(lockedSeconds()), 500);
    return () => clearInterval(id);
  }, [wait]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || lockedSeconds() > 0) return;
    if (!user.trim() || !pass) {
      setErr('Digite o usuário e a senha.');
      return;
    }
    setErr('');
    setBusy(true);
    try {
      await onLogin(user, pass, remember);
    } catch (e2) {
      if (e2 instanceof BadCredentials) {
        registerFailure();
        setErr('Usuário ou senha incorretos.');
        setPass('');
      } else {
        setErr('Não foi possível abrir os dados neste navegador.');
      }
      setWait(lockedSeconds());
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <form className="auth-card" onSubmit={submit} noValidate>
        <h1>Meu Dia</h1>
        <p className="auth-lead">Entre para ver os seus dados.</p>
        {notice && <p className="banner">{notice}</p>}
        <label className="field">
          <span className="field-label">Usuário</span>
          <input
            autoFocus
            value={user}
            onChange={(e) => setUser(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={60}
          />
        </label>
        <label className="field">
          <span className="field-label">Senha</span>
          <input
            ref={passRef}
            type={show ? 'text' : 'password'}
            value={pass}
            onChange={(e) => setPass(e.target.value)}
            autoComplete="current-password"
            autoCapitalize="none"
            spellCheck={false}
          />
        </label>
        <label className="check-row">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
          <span>Mostrar senha</span>
        </label>
        <label className="check-row check-top">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          <span>Manter conectado neste aparelho</span>
        </label>
        {err && (
          <p className="field-error" role="alert">
            {err}
          </p>
        )}
        {wait > 0 && (
          <p className="field-error" role="status">
            Muitas tentativas. Aguarde {wait}s para tentar de novo.
          </p>
        )}
        <button className="btn btn-primary btn-block" type="submit" disabled={busy || wait > 0}>
          {busy ? 'Abrindo…' : 'Entrar'}
        </button>

        <button type="button" className="link-btn" onClick={() => setForgot(!forgot)} aria-expanded={forgot}>
          Esqueci o usuário ou a senha
        </button>
        {forgot && (
          <div className="card forgot">
            <p>
              Não há como recuperar: os dados só abrem com usuário e senha, e nada fica guardado em servidor. Se você tem um
              backup, apague tudo, crie um novo acesso e use “Restaurar backup” em Ajustes.
            </p>
            <button
              type="button"
              className="btn"
              onClick={() => {
                if (window.confirm('Apagar TODOS os dados deste aparelho? Isso não pode ser desfeito.')) void onWipe();
              }}
            >
              Apagar tudo e começar de novo
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
