import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Plus, Inbox, Package, FileEdit, CircleSlash, Sparkles, Loader, CheckCircle2, ArrowRight, Activity as ActivityIcon, FolderTree, UserRound, ArrowLeftRight } from 'lucide-react';
import { sb } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { errorMessage } from '../lib/errors';
import { formatDate, formatDateTime, timeAgo } from '../lib/format';
import type { Activity, DashboardStats, RequestOverview } from '../lib/types';
import { EmptyState, ErrorState, PageHeader, PageLoader, RequestBadge } from '../ui/kit';
import { SitoPubblico } from '../ui/sito';
import { hasTranslation, t, tp, tx, uiLocale } from '../lib/i18n';

/* Le descrizioni delle attività le scrivono in italiano i trigger del database
   (supabase/migrations) e api/admin/utenti.js: qui si mostrano nella lingua del pannello.
   Una descrizione che non corrisponde a nessuno schema resta com'è. */
const statoRichiesta = (s: string) => (hasTranslation(s) ? t(s) : s);
const ATTIVITA: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^Prodotto creato: ([\s\S]+)$/, (m) => t('Prodotto creato: {nome}', { nome: m[1] })],
  [/^Prodotto modificato: ([\s\S]+)$/, (m) => t('Prodotto modificato: {nome}', { nome: m[1] })],
  [/^Prodotto pubblicato: ([\s\S]+)$/, (m) => t('Prodotto pubblicato: {nome}', { nome: m[1] })],
  [/^Prodotto archiviato: ([\s\S]+)$/, (m) => t('Prodotto archiviato: {nome}', { nome: m[1] })],
  [/^Prodotto riportato in bozza: ([\s\S]+)$/, (m) => t('Prodotto riportato in bozza: {nome}', { nome: m[1] })],
  [/^Prodotto eliminato: ([\s\S]+)$/, (m) => t('Prodotto eliminato: {nome}', { nome: m[1] })],
  [/^Categoria creata: ([\s\S]+)$/, (m) => t('Categoria creata: {nome}', { nome: m[1] })],
  [/^Categoria modificata: ([\s\S]+)$/, (m) => t('Categoria modificata: {nome}', { nome: m[1] })],
  [/^Categoria eliminata: ([\s\S]+)$/, (m) => t('Categoria eliminata: {nome}', { nome: m[1] })],
  [/^Nuova richiesta (\S+) da ([\s\S]+)$/, (m) => t('Nuova richiesta {n} da {cliente}', { n: m[1], cliente: m[2] })],
  [/^Richiesta eliminata: ([\s\S]+)$/, (m) => t('Richiesta eliminata: {n}', { n: m[1] })],
  [/^Richiesta (\S+): (.+) → (.+)$/, (m) => t('Richiesta {n}: {da} → {a}', { n: m[1], da: statoRichiesta(m[2]), a: statoRichiesta(m[3]) })],
  [/^Utente invitato: (.+) \((titolare|staff)\)$/, (m) => t('Utente invitato: {email} ({ruolo})', { email: m[1], ruolo: m[2] === 'titolare' ? t('titolare') : t('staff') })],
  [/^Utente aggiornato: ([\s\S]+)$/, (m) => t('Utente aggiornato: {email}', { email: m[1] })],
  [/^Utente rimosso: ([\s\S]+)$/, (m) => t('Utente rimosso: {email}', { email: m[1] })]
];
function attivita(summary: string): string {
  for (const [re, tr] of ATTIVITA) {
    const m = summary.match(re);
    if (m) return tr(m);
  }
  return summary;
}

type DatiDashboard = {
  stats: DashboardStats;
  recent: RequestOverview[];
  activity: Activity[];
  names: Record<string, string>;
  /** cambio EUR→CHF che il sito usa per i prezzi (aggiornato in automatico dalla BCE) */
  rate: { rate: number | null; date: string | null } | null;
};

/* Ultimi dati mostrati, per utente: tornando sulla Dashboard (anche dopo aver
   ricaricato la pagina) compaiono subito e si aggiornano in sottofondo.
   sessionStorage: restano solo in questa scheda e spariscono alla sua chiusura
   (e all'uscita dal pannello, vedi lib/auth.tsx). */
const DASHBOARD_CACHE = 'sm:dashboard';   // lo stesso nome lo cancella lib/auth.tsx all'uscita
let memoria: { uid: string; dati: DatiDashboard } | null = null;
function datiSalvati(uid: string | undefined): DatiDashboard | null {
  if (!uid) return null;
  if (!memoria) {
    try { memoria = JSON.parse(sessionStorage.getItem(DASHBOARD_CACHE) || 'null'); } catch { memoria = null; }
  }
  return memoria && memoria.uid === uid ? memoria.dati : null;
}
function salvaDati(uid: string, dati: DatiDashboard) {
  memoria = { uid, dati };
  try { sessionStorage.setItem(DASHBOARD_CACHE, JSON.stringify(memoria)); } catch { /* storage pieno o bloccato: resta la copia in memoria */ }
}

export function Dashboard() {
  const { admin } = useAuth();
  const uid = admin?.user_id;
  const [dati, setDati] = useState<DatiDashboard | null>(() => datiSalvati(uid));
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const [s, r, a, u, fx] = await Promise.all([
      sb().rpc('dashboard_stats'),
      sb().from('request_overview').select('*').order('created_at', { ascending: false }).limit(6),
      sb().from('activity_log').select('*').order('created_at', { ascending: false }).limit(12),
      sb().from('admin_users').select('user_id, full_name, email'),
      sb().from('site_settings').select('value').eq('key', 'eur_chf').maybeSingle()
    ]);
    const err = s.error || r.error || a.error || u.error;
    if (err || !s.data) { setError(err ? errorMessage(err) : t('Dati non disponibili.')); return; }
    // il cambio è un'informazione accessoria: se non si legge, la dashboard resta utilizzabile
    const v = (fx.data?.value || {}) as { rate?: number; date?: string };
    const nuovi: DatiDashboard = {
      stats: s.data as DashboardStats,
      recent: (r.data || []) as RequestOverview[],
      activity: (a.data || []) as Activity[],
      rate: fx.error ? null : { rate: Number(v.rate) || null, date: v.date || null },
      names: Object.fromEntries((u.data || []).map((x: { user_id: string; full_name: string; email: string }) => [x.user_id, x.full_name || x.email]))
    };
    setDati(nuovi);
    if (uid) salvaDati(uid, nuovi);
  }, [uid]);

  useEffect(() => { void load(); }, [load]);

  // arrivo dall'indicatore in alto ("Modifiche da pubblicare"): porta al riquadro del sito
  const { hash } = useLocation();
  const pronta = Boolean(dati);
  useEffect(() => {
    if (pronta && hash === '#sito') document.getElementById('sito')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [pronta, hash]);

  // con i dati salvati in vista, un aggiornamento non riuscito non li nasconde
  if (error && !dati) return <ErrorState error={error} onRetry={load} />;
  if (!dati) return <PageLoader />;
  const { stats, recent, activity, names, rate } = dati;

  const hello = new Date().getHours() < 13 ? t('Buongiorno') : new Date().getHours() < 18 ? t('Buon pomeriggio') : t('Buonasera');
  const firstName = (admin?.full_name || '').split(' ')[0];

  return (
    <>
      <PageHeader
        title={`${hello}${firstName ? `, ${firstName}` : ''}`}
        subtitle={stats.requests_new ? tp(stats.requests_new, 'Hai {n} nuova richiesta da gestire.', 'Hai {n} nuove richieste da gestire.') : t('Nessuna nuova richiesta in attesa.')}
        actions={<>
          <Link className="btn" to="/richieste?stato=new"><Inbox size={16} />{t('Nuove richieste')}</Link>
          <Link className="btn btn--primary" to="/prodotti/nuovo"><Plus size={16} />{t('Nuovo prodotto')}</Link>
        </>}
      />

      <section className="kpis" aria-label={t('Richieste')}>
        <Kpi to="/richieste?stato=new" icon={<Sparkles size={18} />} label={t('Nuove richieste')} value={stats.requests_new} accent />
        <Kpi to="/richieste?stato=aperte" icon={<Loader size={18} />} label={t('In lavorazione')} value={stats.requests_open} hint={t('incluse quelle con preventivo inviato o in attesa')} />
        <Kpi to="/richieste?stato=closed" icon={<CheckCircle2 size={18} />} label={t('Concluse')} value={stats.requests_closed} />
        <Kpi to="/richieste" icon={<Inbox size={18} />} label={t('Richieste totali')} value={stats.requests_total} />
      </section>
      <section className="kpis" aria-label={t('Prodotti')}>
        <Kpi to="/prodotti" icon={<Package size={18} />} label={t('Prodotti totali')} value={stats.products_total} />
        <Kpi to="/prodotti?stato=published" icon={<CheckCircle2 size={18} />} label={t('Pubblicati')} value={stats.products_published} />
        <Kpi to="/prodotti?stato=draft" icon={<FileEdit size={18} />} label={t('In bozza')} value={stats.products_draft} />
        <Kpi to="/prodotti?disponibilita=unavailable" icon={<CircleSlash size={18} />} label={t('Non disponibili')} value={stats.products_unavailable} />
      </section>

      <SitoPubblico />

      {rate && (
        <p className="rate-note">
          <ArrowLeftRight size={15} aria-hidden="true" />
          {rate.rate
            ? <span>{rate.date
              ? tx('Cambio usato sul sito per i prezzi in euro: <b>1 EUR = {cambio} CHF</b> (BCE, {data}). Si aggiorna da solo ogni giorno.', { cambio: rate.rate.toFixed(4), data: formatDate(rate.date) })
              : tx('Cambio usato sul sito per i prezzi in euro: <b>1 EUR = {cambio} CHF</b> (BCE). Si aggiorna da solo ogni giorno.', { cambio: rate.rate.toFixed(4) })}</span>
            : <span>{t('Il cambio BCE non è ancora stato scaricato: finché non arriva, i prezzi si vedono nella valuta del listino.')}</span>}
        </p>
      )}

      {stats.requests_total > 0 && <RequestsChart data={stats.requests_by_day} />}

      <div className="grid-2">
        <section className="card">
          <header className="card__head">
            <h2>{t('Ultime richieste')}</h2>
            <Link to="/richieste" className="link-more">{t('Tutte')} <ArrowRight size={14} /></Link>
          </header>
          {recent.length ? (
            <ul className="list">
              {recent.map((r) => (
                <li key={r.id}>
                  <Link to={`/richieste/${r.id}`} className="list__row">
                    <div className="list__main">
                      <b>{r.customer_name}</b>
                      <small className="truncate">{r.number} · {r.items_summary || t('nessun prodotto')}</small>
                    </div>
                    <div className="list__side">
                      <RequestBadge status={r.status} />
                      <small title={formatDateTime(r.created_at)}>{timeAgo(r.created_at)}</small>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={<Inbox size={22} />} title={t('Ancora nessuna richiesta')} text={t('Le richieste inviate dal catalogo pubblico compariranno qui.')} />
          )}
        </section>

        <section className="card">
          <header className="card__head"><h2>{t('Attività recenti')}</h2></header>
          {activity.length ? (
            <ul className="feed">
              {activity.map((a) => (
                <li key={a.id}>
                  <span className={`feed__ico feed__ico--${a.entity}`} aria-hidden="true">
                    {a.entity === 'product' ? <Package size={14} /> : a.entity === 'request' ? <Inbox size={14} /> : a.entity === 'category' ? <FolderTree size={14} /> : <UserRound size={14} />}
                  </span>
                  <div>
                    <p>{a.entity === 'request' && a.entity_id && a.action !== 'deleted'
                      ? <Link to={`/richieste/${a.entity_id}`}>{attivita(a.summary)}</Link>
                      : a.entity === 'product' && a.entity_id && a.action !== 'deleted'
                        ? <Link to={`/prodotti/${a.entity_id}`}>{attivita(a.summary)}</Link>
                        : attivita(a.summary)}</p>
                    <small title={formatDateTime(a.created_at)}>{a.actor_id ? names[a.actor_id] || t('Utente rimosso') : a.entity === 'request' && a.action === 'created' ? t('Sito pubblico') : t('Sistema')} · {timeAgo(a.created_at)}</small>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={<ActivityIcon size={22} />} title={t('Nessuna attività')} text={t('Qui vedrai modifiche a prodotti, categorie e richieste.')} />
          )}
        </section>
      </div>
    </>
  );
}

function Kpi({ to, icon, label, value, hint, accent }: { to: string; icon: ReactNode; label: string; value: number; hint?: string; accent?: boolean }) {
  return (
    <Link to={to} className={`kpi${accent && value > 0 ? ' kpi--accent' : ''}`} title={hint}>
      <span className="kpi__ico">{icon}</span>
      <span className="kpi__label">{label}</span>
      <b className="kpi__value">{value.toLocaleString(uiLocale())}</b>
    </Link>
  );
}

/** Richieste ricevute negli ultimi 30 giorni (dati reali, nessun grafico se non ce ne sono). */
function RequestsChart({ data }: { data: { day: string; count: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((s, d) => s + d.count, 0);
  const W = 720, H = 140, gap = 4;
  const bw = (W - gap * (data.length - 1)) / data.length;
  const fmt = new Intl.DateTimeFormat(uiLocale(), { day: 'numeric', month: 'short' });
  return (
    <section className="card chart">
      <header className="card__head">
        <h2>{t('Richieste negli ultimi 30 giorni')}</h2>
        <span className="muted">{t('{n} in totale', { n: total })}</span>
      </header>
      <svg viewBox={`0 0 ${W} ${H + 22}`} role="img" aria-label={t('Richieste giornaliere degli ultimi 30 giorni: {n} in totale', { n: total })} preserveAspectRatio="none">
        {[0.5, 1].map((f) => <line key={f} x1="0" x2={W} y1={H - H * f} y2={H - H * f} className="chart__grid" />)}
        {data.map((d, i) => {
          const h = d.count ? Math.max(4, (d.count / max) * (H - 8)) : 2;
          return (
            <g key={d.day}>
              <rect x={i * (bw + gap)} y={H - h} width={bw} height={h} rx="3" className={d.count ? 'chart__bar' : 'chart__bar chart__bar--zero'}>
                <title>{tp(d.count, '{data}: {n} richiesta', '{data}: {n} richieste', { data: fmt.format(new Date(d.day)) })}</title>
              </rect>
            </g>
          );
        })}
        <text x="0" y={H + 17} className="chart__lbl">{fmt.format(new Date(data[0].day))}</text>
        <text x={W} y={H + 17} className="chart__lbl" textAnchor="end">{t('oggi')}</text>
        <text x={W} y="12" className="chart__lbl" textAnchor="end">{t('max {n}', { n: max })}</text>
      </svg>
    </section>
  );
}
