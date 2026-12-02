import { useState } from 'react';
import { useStore } from '../store';
import { useUI } from '../ui';
import { Icon, useMatchMedia } from '../components';
import { formatBR } from '../dates';
import { STATUSES, STATUS_LABEL, Task, TaskStatus } from '../types';

export function Planejamento() {
  const { data, today, actions } = useStore();
  const ui = useUI();
  const [tab, setTab] = useState<TaskStatus>('todo');
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<TaskStatus | null>(null);
  const canDrag = useMatchMedia('(hover: hover) and (pointer: fine)');

  const by = (s: TaskStatus) => data.tasks.filter((t) => t.status === s);

  const complete = (t: Task) => {
    const prev = t.status;
    actions.moveTask(t.id, 'done');
    ui.toast('Tarefa concluída', { label: 'Desfazer', run: () => actions.moveTask(t.id, prev) });
  };

  const drop = (status: TaskStatus, beforeId?: string) => {
    if (dragId) actions.moveTask(dragId, status, beforeId);
    setDragId(null);
    setOver(null);
  };

  return (
    <div className="board-wrap">
      <div className="tabs" role="tablist" aria-label="Colunas do quadro">
        {STATUSES.map((s) => (
          <button
            key={s}
            role="tab"
            id={'tab-' + s}
            aria-selected={tab === s}
            aria-controls={'col-' + s}
            className={'tab' + (tab === s ? ' tab-on' : '')}
            onClick={() => setTab(s)}
          >
            {STATUS_LABEL[s]}
            <span className="count">{by(s).length}</span>
          </button>
        ))}
      </div>

      <div className="board">
        {STATUSES.map((s) => (
          <section
            key={s}
            id={'col-' + s}
            role="tabpanel"
            aria-labelledby={'tab-' + s}
            className={'column' + (tab === s ? ' column-on' : '') + (over === s ? ' column-over' : '')}
            onDragOver={(e) => {
              if (!dragId) return;
              e.preventDefault();
              setOver(s);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              drop(s);
            }}
          >
            <h2 className="column-title">
              {STATUS_LABEL[s]}
              <span className="count">{by(s).length}</span>
            </h2>
            <ul className="cards">
              {by(s).map((t) => {
                const overdue = !!t.due && t.due < today && t.status !== 'done';
                return (
                  <li
                    key={t.id}
                    className={'card-item' + (dragId === t.id ? ' dragging' : '') + (canDrag ? ' draggable' : '')}
                    draggable={canDrag}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', t.id);
                      e.dataTransfer.effectAllowed = 'move';
                      setDragId(t.id);
                    }}
                    onDragEnd={() => {
                      setDragId(null);
                      setOver(null);
                    }}
                    onDragOver={(e) => {
                      if (dragId && dragId !== t.id) e.preventDefault();
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      drop(s, t.id);
                    }}
                  >
                    <button className="card-title" onClick={() => ui.openEdit({ kind: 'task', id: t.id })}>
                      {t.title}
                    </button>
                    {t.note && <p className="card-note">{t.note}</p>}
                    {t.due && (
                      <p className="row-meta">
                        {overdue && <span className="badge badge-alert">Atrasada</span>}
                        <span>Prazo: {t.due === today ? 'hoje' : formatBR(t.due)}</span>
                      </p>
                    )}
                    <div className="row-actions">
                      {t.status !== 'done' && (
                        <button className="btn btn-primary btn-sm" onClick={() => complete(t)}>
                          Concluir
                        </button>
                      )}
                      <button className="btn btn-sm" onClick={() => ui.openMove(t.id)}>
                        Mover para…
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            {by(s).length === 0 && <p className="muted empty">Nenhum cartão aqui.</p>}
            <button className="btn btn-block" onClick={() => ui.openAdd({ type: 'task', status: s })}>
              <Icon name="plus" size={20} /> Adicionar cartão
            </button>
          </section>
        ))}
      </div>
    </div>
  );
}
