import { useStore, isReminderOverdue } from '../store';
import { useUI } from '../ui';
import { Icon, Section } from '../components';
import { AppointmentRow, ReminderRow, TaskRow } from '../rows';
import { compareTime, formatLong } from '../dates';

export function Hoje() {
  const { data, today, now } = useStore();
  const ui = useUI();

  const overdue = data.reminders
    .filter((r) => isReminderOverdue(r, today, now))
    .sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));
  const reminders = data.reminders
    .filter((r) => !r.done && r.date === today && !isReminderOverdue(r, today, now))
    .sort((a, b) => (!a.time && b.time ? 1 : a.time && !b.time ? -1 : compareTime(a.time, b.time)));
  const appts = data.appointments
    .filter((a) => a.date === today)
    .sort((a, b) => compareTime(a.allDay ? undefined : a.time, b.allDay ? undefined : b.time));
  const tasks = data.tasks.filter((t) => t.status !== 'done' && !!t.due && t.due <= today);
  const missing = data.shopping.filter((s) => !s.bought).length;
  const free = !overdue.length && !reminders.length && !appts.length && !tasks.length;

  const goShopping = () => {
    location.hash = '#/compras';
  };

  return (
    <div className="today">
      <p className="date-long">{formatLong(today)}</p>

      {free && (
        <div className="free">
          <p className="free-title">Tudo livre por hoje</p>
          <p className="muted">Nada marcado, nenhum lembrete pendente.</p>
          <button className="btn btn-primary" onClick={() => ui.openAdd()}>
            <Icon name="plus" size={20} /> Adicionar
          </button>
        </div>
      )}

      <div className="today-grid">
        <div>
          {overdue.length > 0 && (
            <Section title="Atrasados" count={overdue.length} accent>
              <ul className="list">
                {overdue.map((r) => (
                  <ReminderRow key={r.id} r={r} showDay />
                ))}
              </ul>
            </Section>
          )}
          {appts.length > 0 && (
            <Section title="Compromissos de hoje" count={appts.length}>
              <ul className="list">
                {appts.map((a) => (
                  <AppointmentRow key={a.id} a={a} />
                ))}
              </ul>
            </Section>
          )}
          {reminders.length > 0 && (
            <Section title="Lembretes" count={reminders.length}>
              <ul className="list">
                {reminders.map((r) => (
                  <ReminderRow key={r.id} r={r} />
                ))}
              </ul>
            </Section>
          )}
        </div>
        <div>
          {tasks.length > 0 && (
            <Section title="Tarefas com prazo" count={tasks.length}>
              <ul className="list">
                {tasks.map((t) => (
                  <TaskRow key={t.id} t={t} />
                ))}
              </ul>
            </Section>
          )}
          <Section title="Compras">
            <button className="shortcut" onClick={goShopping}>
              <Icon name="cart" />
              <span className="shortcut-text">
                <strong>Abrir lista de compras</strong>
                <span>
                  {missing === 0 ? 'Nada faltando' : missing === 1 ? '1 item falta' : `${missing} itens faltam`}
                </span>
              </span>
              <Icon name="right" />
            </button>
          </Section>
        </div>
      </div>
    </div>
  );
}
