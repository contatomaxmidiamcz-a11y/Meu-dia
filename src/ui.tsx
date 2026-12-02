import {
  createContext,
  KeyboardEvent,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { useStore } from './store';
import { AppointmentForm, ReminderForm, ShoppingForm, TaskForm } from './forms';
import { STATUSES, STATUS_LABEL, TaskStatus } from './types';
import { Icon } from './components';

export type AddType = 'appointment' | 'reminder' | 'shopping' | 'task';
export type EditKind = 'appointment' | 'reminder' | 'shopping' | 'task';

interface AddOpts {
  type?: AddType;
  date?: string;
  status?: TaskStatus;
}
interface ConfirmOpts {
  title: string;
  message: string;
  confirmLabel: string;
}
interface ToastState {
  id: number;
  msg: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface UI {
  openAdd(o?: AddOpts): void;
  openEdit(ref: { kind: EditKind; id: string }): void;
  openMove(taskId: string): void;
  confirm(o: ConfirmOpts): Promise<boolean>;
  askCredentials(message: string): Promise<{ user: string; pass: string } | null>;
  toast(msg: string, action?: { label: string; run: () => void }, ms?: number): void;
}

const Ctx = createContext<UI | null>(null);
export function useUI(): UI {
  const u = useContext(Ctx);
  if (!u) throw new Error('UIProvider ausente');
  return u;
}

let openModals = 0;

function Modal({ title, onClose, children, id }: { title: string; onClose: () => void; children: ReactNode; id: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    openModals++;
    document.body.classList.add('modal-open');
    // Se nenhum campo pediu foco, foca o próprio diálogo.
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus();
    return () => {
      openModals--;
      if (openModals <= 0) document.body.classList.remove('modal-open');
      prev?.focus?.();
    };
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== 'Tab' || !ref.current) return;
    const items = Array.from(
      ref.current.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])')
    ).filter((el) => !el.hasAttribute('disabled'));
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className="backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={ref} className="dialog" role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} onKeyDown={onKeyDown}>
        <div className="dialog-head">
          <h2 id={id}>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar">
            <Icon name="x" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const TYPE_TITLE: Record<AddType, string> = {
  appointment: 'Novo compromisso',
  reminder: 'Novo lembrete',
  shopping: 'Novo item de compra',
  task: 'Nova tarefa'
};

function AddFlow({ opts, onClose }: { opts: AddOpts; onClose: () => void }) {
  const { today, actions } = useStore();
  const ui = useUI();
  const [type, setType] = useState<AddType | undefined>(opts.type);
  const date = opts.date ?? today;

  if (!type) {
    return (
      <Modal title="O que você quer adicionar?" onClose={onClose} id="add-title">
        <div className="choice-list">
          <button autoFocus className="choice" onClick={() => setType('appointment')}>
            <strong>Compromisso</strong>
            <span>Algo marcado para um dia ou horário</span>
          </button>
          <button className="choice" onClick={() => setType('reminder')}>
            <strong>Lembrete</strong>
            <span>Algo que preciso lembrar</span>
          </button>
          <button className="choice" onClick={() => setType('shopping')}>
            <strong>Item de compra</strong>
            <span>Algo que está faltando</span>
          </button>
          <button className="choice" onClick={() => setType('task')}>
            <strong>Tarefa do planejamento</strong>
            <span>Um cartão no quadro</span>
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={TYPE_TITLE[type]} onClose={onClose} id="add-title">
      {type === 'appointment' && (
        <AppointmentForm
          defaultDate={date}
          onCancel={onClose}
          onSubmit={(v) => {
            actions.addAppointment(v);
            onClose();
            ui.toast('Compromisso salvo');
          }}
        />
      )}
      {type === 'reminder' && (
        <ReminderForm
          defaultDate={date}
          onCancel={onClose}
          onSubmit={(v) => {
            actions.addReminder(v);
            onClose();
            ui.toast('Lembrete salvo');
          }}
        />
      )}
      {type === 'shopping' && (
        <ShoppingForm
          onCancel={onClose}
          onSubmit={(v) => {
            actions.addShopping(v.name, v.qty, v.unit);
            onClose();
            ui.toast('Adicionado às compras');
          }}
        />
      )}
      {type === 'task' && (
        <TaskForm
          defaultStatus={opts.status}
          onCancel={onClose}
          onSubmit={(v) => {
            actions.addTask(v);
            onClose();
            ui.toast('Tarefa salva');
          }}
        />
      )}
    </Modal>
  );
}

function EditFlow({ kind, id, onClose }: { kind: EditKind; id: string; onClose: () => void }) {
  const { data, today, actions } = useStore();
  const ui = useUI();

  const ask = async (what: string, doDelete: () => void) => {
    const ok = await ui.confirm({ title: 'Excluir?', message: `“${what}” será excluído.`, confirmLabel: 'Excluir' });
    if (ok) {
      doDelete();
      onClose();
      ui.toast('Excluído');
    }
  };

  if (kind === 'appointment') {
    const x = data.appointments.find((a) => a.id === id);
    if (!x) return null;
    return (
      <Modal title="Editar compromisso" onClose={onClose} id="edit-title">
        <AppointmentForm
          initial={x}
          defaultDate={today}
          onCancel={onClose}
          onDelete={() => ask(x.title, () => actions.deleteAppointment(id))}
          onSubmit={(v) => {
            actions.updateAppointment(id, v);
            onClose();
          }}
        />
      </Modal>
    );
  }
  if (kind === 'reminder') {
    const x = data.reminders.find((a) => a.id === id);
    if (!x) return null;
    return (
      <Modal title="Editar lembrete" onClose={onClose} id="edit-title">
        <ReminderForm
          initial={x}
          defaultDate={today}
          onCancel={onClose}
          onDelete={() => ask(x.title, () => actions.deleteReminder(id))}
          onSubmit={(v) => {
            actions.updateReminder(id, v);
            onClose();
          }}
        />
      </Modal>
    );
  }
  if (kind === 'shopping') {
    const x = data.shopping.find((a) => a.id === id);
    if (!x) return null;
    return (
      <Modal title="Editar item" onClose={onClose} id="edit-title">
        <ShoppingForm
          initial={x}
          onCancel={onClose}
          onDelete={() => ask(x.name, () => actions.deleteShopping(id))}
          onSubmit={(v) => {
            actions.updateShopping(id, v);
            onClose();
          }}
        />
      </Modal>
    );
  }
  const x = data.tasks.find((a) => a.id === id);
  if (!x) return null;
  return (
    <Modal title="Editar tarefa" onClose={onClose} id="edit-title">
      <TaskForm
        initial={x}
        showStatus
        onCancel={onClose}
        onDelete={() => ask(x.title, () => actions.deleteTask(id))}
        onSubmit={(v) => {
          if (v.status !== x.status) actions.moveTask(id, v.status);
          actions.updateTask(id, { title: v.title, note: v.note, due: v.due });
          onClose();
        }}
      />
    </Modal>
  );
}

function MoveSheet({ taskId, onClose }: { taskId: string; onClose: () => void }) {
  const { data, actions } = useStore();
  const ui = useUI();
  const t = data.tasks.find((x) => x.id === taskId);
  if (!t) return null;
  return (
    <Modal title="Mover para…" onClose={onClose} id="move-title">
      <p className="dialog-sub">{t.title}</p>
      <div className="choice-list">
        {STATUSES.map((s, i) => (
          <button
            key={s}
            autoFocus={i === 0}
            className="choice"
            disabled={s === t.status}
            onClick={() => {
              actions.moveTask(taskId, s);
              onClose();
              ui.toast(`Movido para ${STATUS_LABEL[s]}`);
            }}
          >
            <strong>{STATUS_LABEL[s]}</strong>
            {s === t.status && <span>Coluna atual</span>}
          </button>
        ))}
      </div>
    </Modal>
  );
}

function CredentialsPrompt({
  message,
  onDone
}: {
  message: string;
  onDone: (v: { user: string; pass: string } | null) => void;
}) {
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  return (
    <Modal title="Usuário e senha do backup" onClose={() => onDone(null)} id="cred-title">
      <p className="dialog-text">{message}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (user.trim() && pass) onDone({ user, pass });
        }}
      >
        <label className="field">
          <span className="field-label">Usuário</span>
          <input autoFocus value={user} onChange={(e) => setUser(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} />
        </label>
        <label className="field">
          <span className="field-label">Senha</span>
          <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="off" />
        </label>
        <div className="form-buttons">
          <button type="button" className="btn" onClick={() => onDone(null)}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary">
            Abrir backup
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function UIProvider({ children }: { children: ReactNode }) {
  const [add, setAdd] = useState<AddOpts | null>(null);
  const [edit, setEdit] = useState<{ kind: EditKind; id: string } | null>(null);
  const [move, setMove] = useState<string | null>(null);
  const [conf, setConf] = useState<{ o: ConfirmOpts; resolve: (v: boolean) => void } | null>(null);
  const [cred, setCred] = useState<{ message: string; resolve: (v: { user: string; pass: string } | null) => void } | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const showToast = useCallback<UI['toast']>((msg, action, ms = 6000) => {
    window.clearTimeout(timer.current);
    setToast({ id: Date.now(), msg, actionLabel: action?.label, onAction: action?.run });
    timer.current = window.setTimeout(() => setToast(null), ms);
  }, []);

  const ui = useMemo<UI>(
    () => ({
      openAdd: (o) => setAdd(o ?? {}),
      openEdit: (r) => setEdit(r),
      openMove: (id) => setMove(id),
      confirm: (o) => new Promise<boolean>((resolve) => setConf({ o, resolve })),
      askCredentials: (message) => new Promise((resolve) => setCred({ message, resolve })),
      toast: showToast
    }),
    [showToast]
  );

  const closeConfirm = (v: boolean) => {
    conf?.resolve(v);
    setConf(null);
  };

  return (
    <Ctx.Provider value={ui}>
      {children}
      {add && <AddFlow opts={add} onClose={() => setAdd(null)} />}
      {edit && <EditFlow kind={edit.kind} id={edit.id} onClose={() => setEdit(null)} />}
      {move && <MoveSheet taskId={move} onClose={() => setMove(null)} />}
      {conf && (
        <Modal title={conf.o.title} onClose={() => closeConfirm(false)} id="confirm-title">
          <p className="dialog-text">{conf.o.message}</p>
          <div className="form-buttons">
            <button autoFocus className="btn" onClick={() => closeConfirm(false)}>
              Cancelar
            </button>
            <button className="btn btn-primary" onClick={() => closeConfirm(true)}>
              {conf.o.confirmLabel}
            </button>
          </div>
        </Modal>
      )}
      {cred && (
        <CredentialsPrompt
          message={cred.message}
          onDone={(v) => {
            cred.resolve(v);
            setCred(null);
          }}
        />
      )}
      <div className="toast-zone" role="status" aria-live="polite">
        {toast && (
          <div className="toast" key={toast.id}>
            <span>{toast.msg}</span>
            {toast.onAction && (
              <button
                className="toast-action"
                onClick={() => {
                  toast.onAction?.();
                  setToast(null);
                }}
              >
                {toast.actionLabel}
              </button>
            )}
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}
