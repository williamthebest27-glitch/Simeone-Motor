import { useMemo, useState } from 'react';
import { Plus, Trash2, Search } from 'lucide-react';
import { AVAILABILITY } from '../../lib/format';
import type { Availability, SpecField, Translations } from '../../lib/types';
import { Switch } from '../../ui/kit';

export interface VariantDraft {
  key: string;
  id?: string;
  sku: string;
  label: string;
  attributes: Record<string, string | number>;
  price: string;
  cost_price: string;
  availability: Availability;
  quantity: string;
  active: boolean;
  /** etichetta e attributi tradotti (dall'import); validi finché la variante non cambia */
  translations?: Translations;
  /** etichetta e attributi al caricamento, per capire se la variante è stata modificata */
  origin?: string;
}

/** Etichetta leggibile della variante, costruita dai campi tecnici. */
export function variantLabel(fields: SpecField[], attrs: Record<string, string | number>): string {
  const has = (k: string) => attrs[k] !== undefined && attrs[k] !== '';
  const parts: string[] = [];
  const used = new Set<string>();
  if (has('larghezza') && has('diametro')) {
    parts.push(`${attrs.larghezza}×${attrs.diametro}"`);
    used.add('larghezza'); used.add('diametro');
  }
  for (const f of fields) {
    if (used.has(f.key) || !has(f.key) || ['foro_centrale', 'peso'].includes(f.key)) continue;
    const v = String(attrs[f.key]);
    if (f.key === 'foratura') parts.push(v.replace(/x/gi, '×'));
    else if (f.key === 'et') parts.push(`ET${v}`);
    else parts.push(f.unit && f.unit !== '"' && f.unit !== 'J' ? `${v} ${f.unit}` : `${v}${f.unit || ''}`);
    used.add(f.key);
  }
  // valori extra arrivati dall'import (finitura diversa, note)
  for (const k of ['finitura', 'nota']) if (has(k) && !fields.some((f) => f.key === k)) parts.push(String(attrs[k]));
  return parts.join(' · ');
}

export function VariantsEditor({ fields, variants, onChange, currency, errors }: {
  fields: SpecField[];
  variants: VariantDraft[];
  onChange: (next: VariantDraft[]) => void;
  currency: string;
  errors: Record<string, string>;
}) {
  const [filter, setFilter] = useState('');
  const vf = fields.filter((f) => f.scope === 'variant');

  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return variants;
    return variants.filter((v) => (v.sku + ' ' + Object.values(v.attributes).join(' ')).toLowerCase().includes(q));
  }, [variants, filter]);

  const update = (key: string, patch: Partial<VariantDraft>) => onChange(variants.map((v) => v.key === key ? { ...v, ...patch } : v));
  const setAttr = (key: string, f: SpecField, raw: string) => {
    const v = variants.find((x) => x.key === key)!;
    const attrs = { ...v.attributes };
    if (raw === '') delete attrs[f.key];
    else attrs[f.key] = f.type === 'number' && raw !== '' && !Number.isNaN(Number(raw.replace(',', '.'))) ? Number(raw.replace(',', '.')) : raw;
    update(key, { attributes: attrs });
  };

  function add() {
    onChange([...variants, {
      key: crypto.randomUUID(), sku: '', label: '', attributes: {}, price: '', cost_price: '',
      availability: variants[variants.length - 1]?.availability || 'on_order', quantity: '', active: true
    }]);
    setFilter('');
  }

  return (
    <div className="variants">
      <div className="variants__bar">
        {variants.length > 8 && (
          <div className="search search--sm">
            <Search size={14} aria-hidden="true" />
            <input className="input input--sm" placeholder="Filtra per codice o misura…" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filtra varianti" />
          </div>
        )}
        <span className="muted">{variants.length} {variants.length === 1 ? 'variante' : 'varianti'}{filter && ` · ${shown.length} mostrate`}</span>
        <button type="button" className="btn btn--sm" onClick={add}><Plus size={14} />Aggiungi variante</button>
      </div>
      {variants.length > 0 && (
        <div className="table-wrap table-wrap--tight">
          <table className="table table--edit">
            <thead>
              <tr>
                <th>Codice *</th>
                {vf.map((f) => <th key={f.key}>{f.label}{f.unit ? ` (${f.unit})` : ''}</th>)}
                <th className="num">Prezzo ({currency})</th>
                <th className="num" title="Visibile solo nel pannello">Prezzo d'acquisto</th>
                <th>Disponibilità</th>
                <th title="Le varianti disattivate non compaiono sul sito">Attiva</th>
                <th><span className="sr">Rimuovi</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((v) => (
                <tr key={v.key} className={v.active ? '' : 'is-off'}>
                  <td>
                    <input className={`input input--sm mono${errors[`v:${v.key}`] ? ' is-invalid' : ''}`} value={v.sku} maxLength={80}
                      onChange={(e) => update(v.key, { sku: e.target.value })} aria-label="Codice variante" title={errors[`v:${v.key}`]} />
                  </td>
                  {vf.map((f) => (
                    <td key={f.key}>
                      <input className="input input--sm" value={v.attributes[f.key] ?? ''} inputMode={f.type === 'number' ? 'decimal' : undefined}
                        onChange={(e) => setAttr(v.key, f, e.target.value)} aria-label={f.label} />
                    </td>
                  ))}
                  <td className="num"><input className={`input input--sm num${errors[`vp:${v.key}`] ? ' is-invalid' : ''}`} value={v.price} inputMode="decimal" onChange={(e) => update(v.key, { price: e.target.value })} aria-label="Prezzo" /></td>
                  <td className="num"><input className="input input--sm num" value={v.cost_price} inputMode="decimal" onChange={(e) => update(v.key, { cost_price: e.target.value })} aria-label="Prezzo d'acquisto" /></td>
                  <td>
                    <select className="input input--sm select" value={v.availability} onChange={(e) => update(v.key, { availability: e.target.value as Availability })} aria-label="Disponibilità">
                      {(Object.keys(AVAILABILITY) as Availability[]).map((a) => <option key={a} value={a}>{AVAILABILITY[a]}</option>)}
                    </select>
                  </td>
                  <td><Switch checked={v.active} onChange={(on) => update(v.key, { active: on })} /></td>
                  <td><button type="button" className="icon-btn icon-btn--sm icon-btn--danger" onClick={() => onChange(variants.filter((x) => x.key !== v.key))} aria-label={`Rimuovi variante ${v.sku}`}><Trash2 size={15} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!vf.length && variants.length > 0 && (
        <p className="field__hint">Questa categoria non ha campi tecnici per variante: aggiungili da Categorie per descrivere misure e versioni.</p>
      )}
    </div>
  );
}
