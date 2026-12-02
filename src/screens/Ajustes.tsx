import { ChangeEvent, FormEvent, useRef, useState } from 'react';
import { useStore } from '../store';
import { useUI } from '../ui';
import { useAuth, PasswordField } from '../Auth';
import { buildEncryptedBackup, decryptBackup, downloadText, parseEncryptedBackup, validateBackupText } from '../backup';
import { MIN_PASSWORD, checkNewCredentials } from '../auth';
import { BadCredentials } from '../vault';
import { useInstall } from '../pwa';
import { NotificacoesCard } from './Notificacoes';

function ChangeCredentials({ onDone }: { onDone: () => void }) {
  const { data } = useStore();
  const auth = useAuth();
  const ui = useUI();
  const [curUser, setCurUser] = useState('');
  const [curPass, setCurPass] = useState('');
  const [newUser, setNewUser] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = checkNewCredentials(newUser, newPass, confirm);
    if (problem) {
      setErr(problem);
      return;
    }
    setErr('');
    setBusy(true);
    try {
      await auth.changeCredentials(curUser, curPass, newUser, newPass, data);
      ui.toast('Usuário e senha alterados');
      onDone();
    } catch (e2) {
      setErr(e2 instanceof BadCredentials ? 'Usuário ou senha atuais incorretos.' : 'Não foi possível alterar agora.');
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="inline-form">
      <label className="field">
        <span className="field-label">Usuário atual</span>
        <input autoFocus value={curUser} onChange={(e) => setCurUser(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} />
      </label>
      <PasswordField label="Senha atual" value={curPass} onChange={setCurPass} show={show} autoComplete="current-password" />
      <label className="field">
        <span className="field-label">Novo usuário</span>
        <input value={newUser} onChange={(e) => setNewUser(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} />
      </label>
      <PasswordField label={`Nova senha (mínimo ${MIN_PASSWORD} caracteres)`} value={newPass} onChange={setNewPass} show={show} autoComplete="new-password" />
      <PasswordField label="Repita a nova senha" value={confirm} onChange={setConfirm} show={show} autoComplete="new-password" />
      <label className="check-row">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
        <span>Mostrar senhas</span>
      </label>
      {err && (
        <p className="field-error" role="alert">
          {err}
        </p>
      )}
      <div className="form-buttons">
        <button type="button" className="btn" onClick={onDone}>
          Cancelar
        </button>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Alterando…' : 'Alterar'}
        </button>
      </div>
    </form>
  );
}

export function Ajustes() {
  const { data, actions } = useStore();
  const ui = useUI();
  const auth = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const install = useInstall();
  const [changing, setChanging] = useState(false);

  const exportBackup = async () => {
    try {
      downloadText(await buildEncryptedBackup(data, auth.session));
      ui.toast('Backup criptografado salvo');
    } catch {
      ui.toast('Não foi possível gerar o backup.');
    }
  };

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    let text = '';
    try {
      text = await file.text();
    } catch {
      ui.toast('Não consegui ler o arquivo.');
      return;
    }
    const invalid = (msg: string) =>
      ui.confirm({ title: 'Backup inválido', message: msg + ' Nada foi alterado.', confirmLabel: 'Entendi' });

    const enc = file.size > 6 * 1024 * 1024 ? null : parseEncryptedBackup(text);
    if (enc) {
      const cred = await ui.askCredentials(
        'Este backup é criptografado. Digite o usuário e a senha que estavam valendo quando ele foi gerado.'
      );
      if (!cred) return;
      const plain = await decryptBackup(enc, cred.user, cred.pass);
      if (plain === null) {
        await invalid('Usuário ou senha do backup incorretos, ou o arquivo foi alterado.');
        return;
      }
      text = plain;
    }
    const res = validateBackupText(text, file.size);
    if (!res.ok) {
      await invalid(res.error);
      return;
    }
    const d = res.data;
    const ok = await ui.confirm({
      title: 'Substituir os dados atuais?',
      message: `O backup tem ${d.appointments.length} compromissos, ${d.reminders.length} lembretes, ${d.shopping.length} itens de compra e ${d.tasks.length} cartões. Tudo o que está no app agora será substituído.`,
      confirmLabel: 'Substituir'
    });
    if (ok) {
      actions.replaceAll(d);
      ui.toast('Backup restaurado');
    }
  };

  return (
    <div className="settings">
      <div className="card">
        <h3>Seus dados</h3>
        <p>
          Seus dados ficam salvos só neste navegador e neste aparelho, sem conta e sem servidor, e são criptografados com o
          seu usuário e a sua senha. Sem eles, ninguém consegue ler, nem com acesso ao aparelho.
        </p>
        <p className="hint">
          {auth.remembered
            ? 'Conectado neste aparelho: o app abre direto, sem pedir a senha.'
            : 'O app bloqueia sozinho após 15 minutos sem uso ou 5 minutos em segundo plano.'}
        </p>
      </div>

      <div className="card">
        <h3>Acesso</h3>
        <label className="check-row check-top">
          <input
            type="checkbox"
            checked={auth.remembered}
            onChange={(e) => void auth.setRemembered(e.target.checked)}
          />
          <span>Manter conectado neste aparelho</span>
        </label>
        <p className="hint">
          Ligado, a chave de acesso fica guardada neste aparelho e qualquer pessoa que consiga abrir o app aqui vê seus
          dados. Use só em aparelho seu, com bloqueio de tela. “Sair agora” apaga a chave guardada.
        </p>
        <div className="btn-row">
          <button className="btn" onClick={auth.lock}>
            {auth.remembered ? 'Sair agora' : 'Bloquear agora'}
          </button>
          {!changing && (
            <button className="btn" onClick={() => setChanging(true)}>
              Alterar usuário e senha
            </button>
          )}
        </div>
        {changing && <ChangeCredentials onDone={() => setChanging(false)} />}
        <p className="hint">Não há “esqueci a senha”: só o backup recupera os dados.</p>
      </div>

      <div className="card">
        <h3>Backup</h3>
        <p>
          O backup sai criptografado e só abre com o seu usuário e senha. Guarde uma cópia para trocar de aparelho ou se
          limpar os dados do navegador.
        </p>
        <div className="btn-row">
          <button className="btn btn-primary" onClick={exportBackup}>
            Exportar backup
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()}>
            Restaurar backup
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          tabIndex={-1}
          aria-label="Arquivo de backup"
          onChange={onFile}
        />
      </div>

      <div className="card" id="instalar">
        <h3>Instalar como aplicativo</h3>
        {install.installed ? (
          <p className="ok">O Meu Dia já está instalado neste aparelho.</p>
        ) : (
          <>
            {install.canPrompt && (
              <button className="btn btn-primary" onClick={() => void install.prompt()}>
                Instalar aplicativo
              </button>
            )}
            <ul className="steps">
              <li>
                <strong>iPhone ou iPad (Safari):</strong> toque em Compartilhar e depois em “Adicionar à Tela de Início”.
              </li>
              <li>
                <strong>Android (Chrome):</strong> toque no menu ⋮ e em “Instalar aplicativo” ou “Adicionar à tela inicial”.
              </li>
              <li>
                <strong>Computador (Chrome ou Edge):</strong> clique no ícone de instalar na barra de endereço.
              </li>
            </ul>
          </>
        )}
        <p className="hint">Depois do primeiro carregamento, o app abre mesmo sem internet.</p>
      </div>

      <NotificacoesCard />
    </div>
  );
}
