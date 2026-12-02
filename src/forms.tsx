import { FormEvent, ReactNode, useState } from 'react';
import { Appointment, Reminder, ShoppingItem, STATUSES, STATUS_LABEL, Task, TaskStatus, UNITS } from './types';

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
    </label>
  );
}

function Buttons({
  onCancel,
  onDelete,
  label = 'Salvar'
}: {
  onCancel: () => void;
  onDelete?: () => void;
  label?: string;
}) {
  return (
    <div className="form-buttons">
      {onDelete && (
        <button type="button" className="btn btn-quiet push-left" onClick={onDelete}>
          Excluir
        </button>
      )}
      <button type="button" className="btn" onClick={onCancel}>
        Cancelar
      </button>
      <button type="submit" className="btn btn-primary">
        {label}
      </button>
    </div>
  );
}

interface CommonProps<T> {
  initial?: T;
  onSubmit: (v: T) => void;
  onCancel: () => void;
  onDelete?: () => void;
}

export function AppointmentForm({
  initial,
  defaultDate,
  onSubmit,
  onCancel,
  onDelete
}: CommonProps<Omit<Appointment, 'id'>> & { defaultDate: string }) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [date, setDate] = useState(initial?.date ?? defaultDate);
  const [allDay, setAllDay] = useState(initial?.allDay ?? false);
  const [time, setTime] = useState(initial?.time ?? '');
  const [err, setErr] = useState<{ title?: string; date?: string }>({});

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const er: typeof err = {};
    if (!title.trim()) er.title = 'Escreva o que está marcado.';
    if (!date) er.date = 'Escolha a data.';
    setErr(er);
    if (er.title || er.date) return;
    onSubmit({ title: title.trim(), date, allDay, time: allDay || !time ? undefined : time });
  };

  return (
    <form onSubmit={submit} noValidate>
      <Field label="Título" error={err.title}>
        <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Dentista" maxLength={200} enterKeyHint="done" />
      </Field>
      <Field label="Data" error={err.date}>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <label className="check-row">
        <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
        <span>Dia inteiro</span>
      </label>
      {!allDay && (
        <Field label="Horário (opcional)">
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
      )}
      <Buttons onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

export function ReminderForm({
  initial,
  defaultDate,
  onSubmit,
  onCancel,
  onDelete
}: CommonProps<Omit<Reminder, 'id' | 'done'>> & { defaultDate: string }) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [date, setDate] = useState(initial?.date ?? defaultDate);
  const [time, setTime] = useState(initial?.time ?? '');
  const [err, setErr] = useState<{ title?: string; date?: string }>({});

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const er: typeof err = {};
    if (!title.trim()) er.title = 'Escreva o que precisa lembrar.';
    if (!date) er.date = 'Escolha a data.';
    setErr(er);
    if (er.title || er.date) return;
    onSubmit({ title: title.trim(), date, time: time || undefined });
  };

  return (
    <form onSubmit={submit} noValidate>
      <Field label="O que lembrar?" error={err.title}>
        <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Ligar para a mãe" maxLength={200} enterKeyHint="done" />
      </Field>
      <Field label="Data" error={err.date}>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Field label="Horário (opcional)">
        <div className="inline-clear">
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          {time && (
            <button type="button" className="btn btn-sm" onClick={() => setTime('')}>
              Sem horário
            </button>
          )}
        </div>
      </Field>
      <p className="hint">Sem horário, o lembrete aparece em Hoje durante o dia todo.</p>
      <Buttons onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

export function ShoppingForm({
  initial,
  onSubmit,
  onCancel,
  onDelete
}: CommonProps<Pick<ShoppingItem, 'name' | 'qty' | 'unit'>>) {
  const [name, setName] = useState(initial?.name ?? '');
  const [qty, setQty] = useState(initial?.qty ?? '');
  const [unit, setUnit] = useState(initial?.unit ?? '');
  const [err, setErr] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErr('Escreva o nome do item.');
      return;
    }
    onSubmit({ name: name.trim(), qty: qty.trim() || undefined, unit: unit || undefined });
  };

  return (
    <form onSubmit={submit} noValidate>
      <Field label="O que está faltando?" error={err}>
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Leite" maxLength={200} enterKeyHint="done" />
      </Field>
      <div className="field-pair">
        <Field label="Quantidade (opcional)">
          <input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="decimal" maxLength={10} />
        </Field>
        <Field label="Unidade (opcional)">
          <select value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option value="">—</option>
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Buttons onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

export function TaskForm({
  initial,
  defaultStatus = 'todo',
  showStatus,
  onSubmit,
  onCancel,
  onDelete
}: CommonProps<Omit<Task, 'id'>> & { defaultStatus?: TaskStatus; showStatus?: boolean }) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [note, setNote] = useState(initial?.note ?? '');
  const [due, setDue] = useState(initial?.due ?? '');
  const [status, setStatus] = useState<TaskStatus>(initial?.status ?? defaultStatus);
  const [err, setErr] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErr('Escreva o título da tarefa.');
      return;
    }
    onSubmit({ title: title.trim(), note: note.trim() || undefined, due: due || undefined, status });
  };

  return (
    <form onSubmit={submit} noValidate>
      <Field label="Título" error={err}>
        <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Renovar documento" maxLength={200} enterKeyHint="done" />
      </Field>
      <Field label="Anotação (opcional)">
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={2000} />
      </Field>
      <Field label="Prazo (opcional)">
        <div className="inline-clear">
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          {due && (
            <button type="button" className="btn btn-sm" onClick={() => setDue('')}>
              Sem prazo
            </button>
          )}
        </div>
      </Field>
      {showStatus && (
        <Field label="Coluna">
          <select value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Buttons onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}
