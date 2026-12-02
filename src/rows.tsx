import { Appointment, Reminder, Task } from './types';
import { useStore, isReminderOverdue } from './store';
import { useUI } from './ui';
import { dayLabel, formatBR } from './dates';
import { STATUS_LABEL } from './types';

export function ReminderRow({ r, showDay }: { r: Reminder; showDay?: boolean }) {
  const { today, now, actions } = useStore();
  const ui = useUI();
  const overdue = isReminderOverdue(r, today, now);
  const when = (showDay ? dayLabel(r.date, today) + ' · ' : '') + (r.time ? r.time : 'O dia todo');

  const complete = () => {
    actions.setReminderDone(r.id, true);
    ui.toast('Lembrete concluído', { label: 'Desfazer', run: () => actions.setReminderDone(r.id, false) });
  };
  const postpone = () => {
    const prev = r.date;
    actions.postponeReminder(r.id);
    ui.toast('Adiado para amanhã', { label: 'Desfazer', run: () => actions.updateReminder(r.id, { date: prev }) });
  };

  return (
    <li className={'row' + (overdue ? ' row-alert' : '') + (r.done ? ' row-done' : '')}>
      <div className="row-main">
        <button className="row-title" onClick={() => ui.openEdit({ kind: 'reminder', id: r.id })}>
          {r.title}
        </button>
        <div className="row-meta">
          {overdue && <span className="badge badge-alert">Atrasado</span>}
          <span>{r.done ? 'Concluído · ' + when : when}</span>
        </div>
      </div>
      <div className="row-actions">
        {r.done ? (
          <button className="btn btn-sm" onClick={() => actions.setReminderDone(r.id, false)}>
            Reabrir
          </button>
        ) : (
          <>
            <button className="btn btn-primary btn-sm" onClick={complete}>
              Concluir
            </button>
            <button className="btn btn-sm" onClick={postpone}>
              Adiar para amanhã
            </button>
          </>
        )}
      </div>
    </li>
  );
}

export function AppointmentRow({ a, showDay }: { a: Appointment; showDay?: boolean }) {
  const { today } = useStore();
  const ui = useUI();
  const when = a.allDay ? 'Dia inteiro' : a.time ?? 'Sem horário';
  return (
    <li className="row row-appt">
      <div className="row-time">{when}</div>
      <div className="row-main">
        <button className="row-title" onClick={() => ui.openEdit({ kind: 'appointment', id: a.id })}>
          {a.title}
        </button>
        {showDay && <div className="row-meta">{dayLabel(a.date, today)}</div>}
      </div>
    </li>
  );
}

export function TaskRow({ t }: { t: Task }) {
  const { today, actions } = useStore();
  const ui = useUI();
  const overdue = !!t.due && t.due < today && t.status !== 'done';
  const complete = () => {
    const prev = t.status;
    actions.moveTask(t.id, 'done');
    ui.toast('Tarefa concluída', { label: 'Desfazer', run: () => actions.moveTask(t.id, prev) });
  };
  return (
    <li className={'row' + (overdue ? ' row-alert' : '')}>
      <div className="row-main">
        <button className="row-title" onClick={() => ui.openEdit({ kind: 'task', id: t.id })}>
          {t.title}
        </button>
        <div className="row-meta">
          {overdue && <span className="badge badge-alert">Atrasada</span>}
          <span>
            {STATUS_LABEL[t.status]}
            {t.due ? ' · prazo ' + (t.due === today ? 'hoje' : formatBR(t.due)) : ''}
          </span>
        </div>
      </div>
      <div className="row-actions">
        {t.status !== 'done' && (
          <button className="btn btn-primary btn-sm" onClick={complete}>
            Concluir
          </button>
        )}
        <button className="btn btn-sm" onClick={() => ui.openMove(t.id)}>
          Mover para…
        </button>
      </div>
    </li>
  );
}
