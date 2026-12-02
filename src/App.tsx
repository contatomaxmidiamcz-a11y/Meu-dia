import { useEffect, useRef, useState } from 'react';
import { useStore } from './store';
import { useUI } from './ui';
import { AuthGate, useAuth } from './Auth';
import { Icon } from './components';
import { isDue, notificationsEnabled, show, showTextInNotifications } from './notify';
import { timeOf } from './dates';
import { Hoje } from './screens/Hoje';
import { Agenda } from './screens/Agenda';
import { Compras } from './screens/Compras';
import { Planejamento } from './screens/Planejamento';
import { Ajustes } from './screens/Ajustes';

type Route = 'hoje' | 'agenda' | 'compras' | 'planejamento' | 'ajustes';
const ROUTES: Route[] = ['hoje', 'agenda', 'compras', 'planejamento', 'ajustes'];
const TITLES: Record<Route, string> = {
  hoje: 'Hoje',
  agenda: 'Agenda',
  compras: 'Compras',
  planejamento: 'Planejamento',
  ajustes: 'Ajustes'
};
const NAV: { route: Route; icon: string }[] = [
  { route: 'hoje', icon: 'sun' },
  { route: 'agenda', icon: 'calendar' },
  { route: 'compras', icon: 'cart' },
  { route: 'planejamento', icon: 'board' }
];

function readRoute(): Route {
  const h = location.hash.replace(/^#\/?/, '');
  return (ROUTES as string[]).includes(h) ? (h as Route) : 'hoje';
}

function useRoute(): Route {
  const [route, setRoute] = useState<Route>(readRoute);
  useEffect(() => {
    const l = () => setRoute(readRoute());
    window.addEventListener('hashchange', l);
    return () => window.removeEventListener('hashchange', l);
  }, []);
  return route;
}

/** Avisa dos lembretes que venceram enquanto o app está aberto, e dos que já venceram ao abrir. */
function ReminderWatcher() {
  const { data, today, now, ready, actions } = useStore();
  const ui = useUI();

  useEffect(() => {
    if (!ready) return;
    const t = timeOf(now);
    const due = data.reminders.filter((r) => !r.notifiedAt && isDue(r, today, t));
    if (!due.length) return;
    actions.markNotified(due.map((r) => r.id));
    if (notificationsEnabled()) {
      const withText = showTextInNotifications();
      for (const r of due) void show('Meu Dia', withText ? r.title : 'Você tem um lembrete', r.id);
    }
    ui.toast(
      due.length === 1 ? `Lembrete: ${due[0].title}` : `${due.length} lembretes venceram`,
      { label: 'Ver', run: () => (location.hash = '#/hoje') },
      10_000
    );
  }, [data.reminders, today, now, ready, actions, ui]);

  return null;
}

function Shell() {
  const { ready, storageError } = useStore();
  const ui = useUI();
  const auth = useAuth();
  const route = useRoute();
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    heading.current?.focus();
    window.scrollTo(0, 0);
  }, [route]);

  const showFab = route === 'hoje' || route === 'agenda' || route === 'planejamento';

  return (
    <div className="app">
      <nav className="nav" aria-label="Principal">
        <div className="brand">Meu Dia</div>
        {NAV.map((n) => (
          <a key={n.route} href={`#/${n.route}`} aria-current={route === n.route ? 'page' : undefined}>
            <Icon name={n.icon} />
            <span>{TITLES[n.route]}</span>
          </a>
        ))}
        <a className="nav-settings" href="#/ajustes" aria-current={route === 'ajustes' ? 'page' : undefined}>
          <Icon name="gear" />
          <span>Ajustes</span>
        </a>
      </nav>

      <div className="main-col">
        <header className="topbar">
          <h1 ref={heading} tabIndex={-1}>
            {TITLES[route]}
          </h1>
          {route === 'ajustes' ? (
            <a className="btn btn-sm" href="#/hoje">
              Voltar
            </a>
          ) : (
            <div className="top-actions">
              <button className="icon-btn" aria-label="Bloquear" title="Bloquear" onClick={auth.lock}>
                <Icon name="lock" />
              </button>
              <a className="icon-btn top-gear" href="#/ajustes" aria-label="Ajustes">
                <Icon name="gear" />
              </a>
            </div>
          )}
        </header>

        <main className={'content content-' + route}>
          {storageError && (
            <div className="banner" role="alert">
              {storageError}
            </div>
          )}
          {!ready ? (
            <p className="muted">Carregando…</p>
          ) : (
            <>
              {route === 'hoje' && <Hoje />}
              {route === 'agenda' && <Agenda />}
              {route === 'compras' && <Compras />}
              {route === 'planejamento' && <Planejamento />}
              {route === 'ajustes' && <Ajustes />}
            </>
          )}
        </main>
      </div>

      {showFab && ready && (
        <button className="fab" onClick={() => ui.openAdd()}>
          <Icon name="plus" size={22} /> Adicionar
        </button>
      )}
      <ReminderWatcher />
    </div>
  );
}

export default function App() {
  return (
    <AuthGate>
      <Shell />
    </AuthGate>
  );
}
