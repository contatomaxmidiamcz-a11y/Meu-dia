import { useState } from 'react';
import { useStore } from '../store';
import { useUI } from '../ui';
import { Icon } from '../components';
import { AppointmentRow, ReminderRow, TaskRow } from '../rows';
import { addDays, compareTime, formatLong, parseISODate, weekdayShort, weekStart } from '../dates';
import { NotificacoesCard } from './Notificacoes';

const monthFmt = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });

export function Agenda() {
  const { data, today } = useStore();
  const ui = useUI();
  const [selected, setSelected] = useState(today);

  const start = weekStart(selected);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));

  const appts = (d: string) => data.appointments.filter((a) => a.date === d);
  const rems = (d: string) => data.reminders.filter((r) => r.date === d);
  const tasks = (d: string) => data.tasks.filter((t) => t.due === d);
  const hasItems = (d: string) => appts(d).length + rems(d).length + tasks(d).length > 0;

  const dayAppts = appts(selected).sort((a, b) =>
    compareTime(a.allDay ? undefined : a.time, b.allDay ? undefined : b.time)
  );
  const dayRems = rems(selected).sort(
    (a, b) => Number(a.done) - Number(b.done) || compareTime(a.time, b.time)
  );
  const dayTasks = tasks(selected);
  const empty = !dayAppts.length && !dayRems.length && !dayTasks.length;
  const label = monthFmt.format(parseISODate(selected));

  return (
    <div className="agenda">
      <div className="week-head">
        <h2 className="month">{label.charAt(0).toUpperCase() + label.slice(1)}</h2>
        <div className="week-nav">
          <button className="icon-btn" aria-label="Semana anterior" onClick={() => setSelected(addDays(selected, -7))}>
            <Icon name="left" />
          </button>
          <button className="btn btn-sm" onClick={() => setSelected(today)}>
            Hoje
          </button>
          <button className="icon-btn" aria-label="Próxima semana" onClick={() => setSelected(addDays(selected, 7))}>
            <Icon name="right" />
          </button>
        </div>
      </div>

      <div className="week" role="group" aria-label="Dias da semana">
        {days.map((d) => (
          <button
            key={d}
            className={'day' + (d === selected ? ' day-selected' : '') + (d === today ? ' day-today' : '')}
            aria-pressed={d === selected}
            aria-label={formatLong(d) + (hasItems(d) ? ', com itens' : '')}
            aria-current={d === today ? 'date' : undefined}
            onClick={() => setSelected(d)}
          >
            <span className="day-name">{weekdayShort(d)}</span>
            <span className="day-num">{Number(d.slice(8))}</span>
            <span className={'dot' + (hasItems(d) ? ' dot-on' : '')} aria-hidden="true" />
          </button>
        ))}
      </div>

      <h3 className="day-title">{formatLong(selected)}</h3>

      {empty ? (
        <p className="muted empty">Nada marcado para este dia.</p>
      ) : (
        <ul className="list">
          {dayAppts.map((a) => (
            <AppointmentRow key={a.id} a={a} />
          ))}
          {dayRems.map((r) => (
            <ReminderRow key={r.id} r={r} />
          ))}
          {dayTasks.map((t) => (
            <TaskRow key={t.id} t={t} />
          ))}
        </ul>
      )}

      <button className="btn btn-block" onClick={() => ui.openAdd({ date: selected })}>
        <Icon name="plus" size={20} /> Adicionar neste dia
      </button>

      <NotificacoesCard />
    </div>
  );
}
