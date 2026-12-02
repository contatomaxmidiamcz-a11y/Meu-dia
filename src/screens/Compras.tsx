import { FormEvent, useRef, useState } from 'react';
import { useStore } from '../store';
import { useUI } from '../ui';
import { Icon } from '../components';
import { ShoppingItem, UNITS } from '../types';

function qtyText(s: ShoppingItem) {
  return [s.qty, s.unit].filter(Boolean).join(' ');
}

export function Compras() {
  const { data, actions } = useStore();
  const ui = useUI();
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [qty, setQty] = useState('');
  const [unit, setUnit] = useState('');
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState(false);

  const pending = data.shopping.filter((s) => !s.bought).sort((a, b) => b.createdAt - a.createdAt);
  const bought = data.shopping.filter((s) => s.bought).sort((a, b) => (b.boughtAt ?? 0) - (a.boughtAt ?? 0));

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      inputRef.current?.focus();
      return;
    }
    actions.addShopping(name, qty, unit);
    setName('');
    setQty('');
    setUnit('');
    inputRef.current?.focus();
  };

  const toggle = (s: ShoppingItem) => {
    if (!s.bought) {
      actions.setBought(s.id, true);
      ui.toast(`Comprado: ${s.name}`, { label: 'Desfazer', run: () => actions.setBought(s.id, false) });
    } else {
      actions.setBought(s.id, false);
    }
  };

  const clear = async () => {
    const ok = await ui.confirm({
      title: 'Limpar comprados?',
      message: `Os ${bought.length} itens comprados serão removidos da lista.`,
      confirmLabel: 'Limpar'
    });
    if (ok) {
      actions.clearBought();
      ui.toast('Comprados removidos');
    }
  };

  return (
    <div className="shopping">
      <form className="add-bar" onSubmit={add}>
        <label className="sr-only" htmlFor="novo-item">
          O que está faltando?
        </label>
        <input
          id="novo-item"
          ref={inputRef}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="O que está faltando?"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={200}
        />
        <button className="btn btn-primary" type="submit">
          Adicionar
        </button>
      </form>

      <button className="link-btn" type="button" aria-expanded={more} onClick={() => setMore(!more)}>
        {more ? 'Ocultar quantidade e unidade' : 'Quantidade e unidade (opcional)'}
      </button>
      {more && (
        <div className="field-pair qty-row">
          <label className="field">
            <span className="field-label">Quantidade</span>
            <input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="decimal" maxLength={10} />
          </label>
          <label className="field">
            <span className="field-label">Unidade</span>
            <select value={unit} onChange={(e) => setUnit(e.target.value)}>
              <option value="">—</option>
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <h2 className="section-title">
        Faltando<span className="count">{pending.length}</span>
      </h2>
      {pending.length === 0 ? (
        <p className="muted empty">{bought.length ? 'Tudo comprado!' : 'A lista está vazia. Digite acima o que está faltando.'}</p>
      ) : (
        <ul className="list shop-list">
          {pending.map((s) => (
            <li className="shop-row" key={s.id}>
              <button className="circle" aria-label={`Marcar ${s.name} como comprado`} onClick={() => toggle(s)} />
              <button className="shop-name" onClick={() => ui.openEdit({ kind: 'shopping', id: s.id })}>
                {s.name}
                {qtyText(s) && <span className="shop-qty">{qtyText(s)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}

      {bought.length > 0 && (
        <div className="bought">
          <button className="collapse" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span>
              Comprados<span className="count">{bought.length}</span>
            </span>
            <span className={'chev' + (open ? ' chev-open' : '')}>
              <Icon name="down" />
            </span>
          </button>
          {open && (
            <>
              <ul className="list shop-list">
                {bought.map((s) => (
                  <li className="shop-row shop-bought" key={s.id}>
                    <button
                      className="circle circle-on"
                      aria-label={`Desfazer: ${s.name} não foi comprado`}
                      onClick={() => toggle(s)}
                    >
                      <Icon name="check" size={18} />
                    </button>
                    <button className="shop-name" onClick={() => ui.openEdit({ kind: 'shopping', id: s.id })}>
                      {s.name}
                      {qtyText(s) && <span className="shop-qty">{qtyText(s)}</span>}
                    </button>
                  </li>
                ))}
              </ul>
              <button className="btn btn-block" onClick={clear}>
                Limpar comprados
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
