import { notificationsSupported, setShowTextInNotifications, showTextInNotifications, useNotifState } from '../notify';
import { useUI } from '../ui';

export function NotificacoesCard() {
  const { state, enable, disable } = useNotifState();
  const ui = useUI();

  return (
    <div className="card" id="avisos">
      <h3>Avisos dos lembretes</h3>
      {state === 'unsupported' && (
        <p>Este navegador não oferece notificações. Os lembretes continuam aparecendo na tela Hoje.</p>
      )}
      {state === 'denied' && (
        <p>
          As notificações estão bloqueadas para este site. Para liberar, abra as configurações do navegador, procure as
          permissões do site e permita as notificações.
        </p>
      )}
      {state === 'on' && <p className="ok">Avisos ativados neste aparelho.</p>}
      {state === 'off' && notificationsSupported() && <p>Receba um aviso quando chegar a hora de um lembrete.</p>}

      {state === 'off' && (
        <button
          className="btn btn-primary"
          onClick={() => {
            void enable();
            ui.toast('Se o navegador perguntar, escolha “Permitir”.');
          }}
        >
          Ativar notificações
        </button>
      )}
      {state === 'on' && (
        <>
          <label className="check-row check-top">
            <input
              type="checkbox"
              checked={showTextInNotifications()}
              onChange={(e) => setShowTextInNotifications(e.target.checked)}
            />
            <span>Mostrar o texto do lembrete na notificação (pode aparecer na tela bloqueada do aparelho)</span>
          </label>
          <button className="btn" onClick={disable}>
            Desativar avisos
          </button>
        </>
      )}

      <p className="hint">
        Esta versão não usa servidor, então o aviso só toca enquanto o Meu Dia está aberto e desbloqueado (pode ficar em
        segundo plano, mas isso depende do aparelho). Com o app fechado ou bloqueado nada toca: ao entrar, os lembretes
        vencidos aparecem na hora, na tela Hoje. No iPhone, os avisos só funcionam depois de instalar o app na tela de início.
      </p>
    </div>
  );
}
