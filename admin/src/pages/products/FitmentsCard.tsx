import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, RotateCw, Search } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { errorMessage } from '../../lib/errors';
import { Spinner } from '../../ui/kit';
import { t, tp } from '../../lib/i18n';

interface Row { vehicle_id: number; vehicles: { make: string; model: string; year_from: number | null; year_to: number | null } | null }
interface Group { make: string; model: string; versions: number; from: number | null; to: number | null; open: boolean }

const PAGE = 1000;
const MAX_PAGES = 50;

/**
 * Veicoli compatibili del prodotto (assetti MTS, cerchi e scarichi
 * Aerotechnik), in sola lettura:
 * arrivano dal listino del fornitore e si aggiornano reimportandolo.
 * Raggruppati per marca e modello, con il numero di versioni (motori).
 * Non compare nulla se il prodotto non ha compatibilità.
 */
export function FitmentsCard({ productId, publicHref }: { productId: string; publicHref: string | null }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState('');

  const load = useCallback(async () => {
    setError(null); setRows(null);
    const all: Row[] = [];
    try {
      for (let page = 0; page < MAX_PAGES; page++) {
        const { data, error: err } = await sb().from('product_fitments')
          .select('vehicle_id, vehicles(make, model, year_from, year_to)')
          .eq('product_id', productId)
          .order('vehicle_id').order('variant_id')
          .range(page * PAGE, page * PAGE + PAGE - 1);
        if (err) throw err;
        all.push(...((data || []) as unknown as Row[]));
        if (!data || data.length < PAGE) break;
      }
      setRows(all);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [productId]);

  useEffect(() => { void load(); }, [load]);

  const { groups, vehicles, makes } = useMemo(() => {
    const byKey = new Map<string, Group & { ids: Set<number> }>();
    const ids = new Set<number>();
    for (const r of rows || []) {
      if (!r.vehicles) continue;
      ids.add(r.vehicle_id);
      const k = `${r.vehicles.make}\u0000${r.vehicles.model}`;
      let g = byKey.get(k);
      if (!g) { g = { make: r.vehicles.make, model: r.vehicles.model, versions: 0, from: null, to: null, open: false, ids: new Set() }; byKey.set(k, g); }
      if (!g.ids.has(r.vehicle_id)) {
        g.ids.add(r.vehicle_id);
        g.versions++;
        const { year_from: yf, year_to: yt } = r.vehicles;
        if (yf != null && (g.from == null || yf < g.from)) g.from = yf;
        if (yt == null && yf != null) g.open = true;
        else if (yt != null && (g.to == null || yt > g.to)) g.to = yt;
      }
    }
    const list = [...byKey.values()].sort((a, b) => a.make.localeCompare(b.make, 'it') || a.model.localeCompare(b.model, 'it'));
    return { groups: list, vehicles: ids.size, makes: new Set(list.map((g) => g.make)).size };
  }, [rows]);

  const shown = useMemo(() => {
    const words = filter.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/\s+/).filter(Boolean);
    if (!words.length) return groups;
    return groups.filter((g) => {
      const hay = `${g.make} ${g.model}`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      return words.every((w) => hay.includes(w));
    });
  }, [groups, filter]);

  if (error) {
    return (
      <section className="card">
        <header className="card__head"><h2>{t('Veicoli compatibili')}</h2></header>
        <div className="card__body row-gap">
          <p className="form-error" role="alert">{t('Impossibile leggere i veicoli compatibili: {errore}', { errore: error })}</p>
          <button type="button" className="btn btn--sm" onClick={() => void load()}><RotateCw size={14} />{t('Riprova')}</button>
        </div>
      </section>
    );
  }
  if (rows === null) {
    return (
      <section className="card" aria-busy="true">
        <header className="card__head"><h2>{t('Veicoli compatibili')}</h2><Spinner size={15} label={t('Caricamento veicoli compatibili…')} /></header>
      </section>
    );
  }
  if (!groups.length) return null;

  const years = (g: Group) => (g.from == null ? '—' : `${g.from}–${g.open ? t('oggi') : g.to ?? ''}`);

  return (
    <section className="card">
      <header className="card__head">
        <h2>{t('Veicoli compatibili')}</h2>
        <span className="muted">{t('Dal listino del fornitore · sola lettura')}</span>
      </header>
      <div className="card__body stack">
        <div className="variants__bar">
          <span className="muted">
            {tp(vehicles, '{n} veicolo', '{n} veicoli')} · {tp(groups.length, '{n} modello', '{n} modelli')} · {tp(makes, '{n} marca', '{n} marche')}
            {filter && ` · ${tp(shown.length, '{n} mostrato', '{n} mostrati')}`}
          </span>
          {groups.length > 8 && (
            <div className="search search--sm">
              <Search size={14} aria-hidden="true" />
              <input className="input input--sm" placeholder={t('Filtra per marca o modello…')} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label={t('Filtra veicoli compatibili')} />
            </div>
          )}
          {publicHref && <a className="btn btn--sm btn--ghost" href={publicHref} target="_blank" rel="noreferrer"><ExternalLink size={14} />{t('Tabella completa sul sito')}</a>}
        </div>
        <div className="table-wrap table-wrap--tight fit-wrap">
          <table className="table">
            <thead><tr><th>{t('Marca')}</th><th>{t('Modello')}</th><th className="num">{t('Versioni')}</th><th>{t('Anni')}</th></tr></thead>
            <tbody>
              {shown.map((g) => (
                <tr key={`${g.make}|${g.model}`}>
                  <td>{g.make}</td>
                  <td>{g.model}</td>
                  <td className="num">{g.versions}</td>
                  <td className="nowrap">{years(g)}</td>
                </tr>
              ))}
              {!shown.length && <tr className="no-hover"><td colSpan={4} className="muted">{t('Nessun modello corrisponde al filtro.')}</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="field__hint">{t('Le compatibilità (ribassamento, carichi sugli assi, note di montaggio) arrivano dal listino del fornitore: per cambiarle si reimporta il listino aggiornato.')}</p>
      </div>
    </section>
  );
}
