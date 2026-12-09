import { useMemo, useState } from 'react';
import { Plus, Trash2, Search } from 'lucide-react';
import { AVAILABILITY } from '../../lib/format';
import type { Availability, SpecField, Translations } from '../../lib/types';
import { Switch } from '../../ui/kit';
import { fieldLabel, t, tp } from '../../lib/i18n';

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
            <input className="input input--sm" placeholder={t('Filtra per codice o misura…')} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label={t('Filtra varianti')} />
          </div>
        )}
        <span className="muted">{tp(variants.length, '{n} variante', '{n} varianti')}{filter && ` · ${tp(shown.length, '{n} mostrata', '{n} mostrate')}`}</span>
        <button type="button" className="btn btn--sm" onClick={add}><Plus size={14} />{t('Aggiungi variante')}</button>
      </div>
      {variants.length > 0 && (
        <div className="table-wrap table-wrap--tight">
          <table className="table table--edit table--cards">
            <thead>
              <tr>
                <th>{t('Codice *')}</th>
                {vf.map((f) => <th key={f.key}>{fieldLabel(f)}{f.unit ? ` (${f.unit})` : ''}</th>)}
                <th className="num">{t('Prezzo ({valuta})', { valuta: currency })}</th>
                <th className="num" title={t('Visibile solo nel pannello')}>{t("Prezzo d'acquisto")}</th>
                <th>{t('Disponibilità')}</th>
                <th title={t('Le varianti disattivate non compaiono sul sito')}>{t('Attiva')}</th>
                <th><span className="sr">{t('Rimuovi')}</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((v) => (
                <tr key={v.key} className={v.active ? '' : 'is-off'}>
                  <td className="col-main" data-label={t('Codice *')}>
                    <input className={`input input--sm mono${errors[`v:${v.key}`] ? ' is-invalid' : ''}`} value={v.sku} maxLength={80}
                      onChange={(e) => update(v.key, { sku: e.target.value })} aria-label={t('Codice variante')} title={errors[`v:${v.key}`]} />
                  </td>
                  {vf.map((f) => (
                    <td key={f.key} data-label={f.unit ? `${fieldLabel(f)} (${f.unit})` : fieldLabel(f)}>
                      <input className="input input--sm" value={v.attributes[f.key] ?? ''} inputMode={f.type === 'number' ? 'decimal' : undefined}
                        onChange={(e) => setAttr(v.key, f, e.target.value)} aria-label={fieldLabel(f)} />
                    </td>
                  ))}
                  <td className="num" data-label={t('Prezzo ({valuta})', { valuta: currency })}><input className={`input input--sm num${errors[`vp:${v.key}`] ? ' is-invalid' : ''}`} value={v.price} inputMode="decimal" onChange={(e) => update(v.key, { price: e.target.value })} aria-label={t('Prezzo')} /></td>
                  <td className="num" data-label={t("Prezzo d'acquisto")}><input className="input input--sm num" value={v.cost_price} inputMode="decimal" onChange={(e) => update(v.key, { cost_price: e.target.value })} aria-label={t("Prezzo d'acquisto")} /></td>
                  <td data-label={t('Disponibilità')}>
                    <select className="input input--sm select" value={v.availability} onChange={(e) => update(v.key, { availability: e.target.value as Availability })} aria-label={t('Disponibilità')}>
                      {(Object.keys(AVAILABILITY) as Availability[]).map((a) => <option key={a} value={a}>{AVAILABILITY[a]}</option>)}
                    </select>
                  </td>
                  <td data-label={t('Attiva')}><Switch checked={v.active} onChange={(on) => update(v.key, { active: on })} /></td>
                  <td className="col-actions"><button type="button" className="icon-btn icon-btn--sm icon-btn--danger" onClick={() => onChange(variants.filter((x) => x.key !== v.key))} aria-label={t('Rimuovi variante {codice}', { codice: v.sku })}><Trash2 size={15} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!vf.length && variants.length > 0 && (
        <p className="field__hint">{t('Questa categoria non ha campi tecnici per variante: aggiungili da Categorie per descrivere misure e versioni.')}</p>
      )}
    </div>
  );
}
