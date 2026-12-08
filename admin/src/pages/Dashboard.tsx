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

export function Dashboard() {
  const { admin } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recent, setRecent] = useState<RequestOverview[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  /** cambio EUR→CHF che il sito usa per i prezzi (aggiornato in automatico dalla BCE) */
  const [rate, setRate] = useState<{ rate: number | null; date: string | null } | null>(null);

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
    if (err) { setError(errorMessage(err)); return; }
    setStats(s.data as DashboardStats);
    setRecent((r.data || []) as RequestOverview[]);
    setActivity((a.data || []) as Activity[]);
    // il cambio è un'informazione accessoria: se non si legge, la dashboard resta utilizzabile
    const v = (fx.data?.value || {}) as { rate?: number; date?: string };
    setRate(fx.error ? null : { rate: Number(v.rate) || null, date: v.date || null });
    setNames(Object.fromEntries((u.data || []).map((x: { user_id: string; full_name: string; email: string }) => [x.user_id, x.full_name || x.email])));
  }, []);

  useEffect(() => { void load(); }, [load]);

  // arrivo dall'indicatore in alto ("Modifiche da pubblicare"): porta al riquadro del sito
  const { hash } = useLocation();
  const pronta = Boolean(stats);
  useEffect(() => {
    if (pronta && hash === '#sito') document.getElementById('sito')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [pronta, hash]);

  if (error) return <ErrorState error={error} onRetry={load} />;
  if (!stats) return <PageLoader />;

  const hello = new Date().getHours() < 13 ? 'Buongiorno' : new Date().getHours() < 18 ? 'Buon pomeriggio' : 'Buonasera';
  const firstName = (admin?.full_name || '').split(' ')[0];

  return (
    <>
      <PageHeader
        title={`${hello}${firstName ? `, ${firstName}` : ''}`}
        subtitle={stats.requests_new ? `Hai ${stats.requests_new} ${stats.requests_new === 1 ? 'nuova richiesta' : 'nuove richieste'} da gestire.` : 'Nessuna nuova richiesta in attesa.'}
        actions={<>
          <Link className="btn" to="/richieste?stato=new"><Inbox size={16} />Nuove richieste</Link>
          <Link className="btn btn--primary" to="/prodotti/nuovo"><Plus size={16} />Nuovo prodotto</Link>
        </>}
      />

      <section className="kpis" aria-label="Richieste">
        <Kpi to="/richieste?stato=new" icon={<Sparkles size={18} />} label="Nuove richieste" value={stats.requests_new} accent />
        <Kpi to="/richieste?stato=aperte" icon={<Loader size={18} />} label="In lavorazione" value={stats.requests_open} hint="incluse quelle con preventivo inviato o in attesa" />
        <Kpi to="/richieste?stato=closed" icon={<CheckCircle2 size={18} />} label="Concluse" value={stats.requests_closed} />
        <Kpi to="/richieste" icon={<Inbox size={18} />} label="Richieste totali" value={stats.requests_total} />
      </section>
      <section className="kpis" aria-label="Prodotti">
        <Kpi to="/prodotti" icon={<Package size={18} />} label="Prodotti totali" value={stats.products_total} />
        <Kpi to="/prodotti?stato=published" icon={<CheckCircle2 size={18} />} label="Pubblicati" value={stats.products_published} />
        <Kpi to="/prodotti?stato=draft" icon={<FileEdit size={18} />} label="In bozza" value={stats.products_draft} />
        <Kpi to="/prodotti?disponibilita=unavailable" icon={<CircleSlash size={18} />} label="Non disponibili" value={stats.products_unavailable} />
      </section>

      <SitoPubblico />

      {rate && (
        <p className="rate-note">
          <ArrowLeftRight size={15} aria-hidden="true" />
          {rate.rate
            ? <span>Cambio usato sul sito per i prezzi in euro: <b>1 EUR = {rate.rate.toFixed(4)} CHF</b> (BCE{rate.date ? `, ${formatDate(rate.date)}` : ''}). Si aggiorna da solo ogni giorno.</span>
            : <span>Il cambio BCE non è ancora stato scaricato: finché non arriva, i prezzi si vedono nella valuta del listino.</span>}
        </p>
      )}

      {stats.requests_total > 0 && <RequestsChart data={stats.requests_by_day} />}

      <div className="grid-2">
        <section className="card">
          <header className="card__head">
            <h2>Ultime richieste</h2>
            <Link to="/richieste" className="link-more">Tutte <ArrowRight size={14} /></Link>
          </header>
          {recent.length ? (
            <ul className="list">
              {recent.map((r) => (
                <li key={r.id}>
                  <Link to={`/richieste/${r.id}`} className="list__row">
                    <div className="list__main">
                      <b>{r.customer_name}</b>
                      <small className="truncate">{r.number} · {r.items_summary || 'nessun prodotto'}</small>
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
            <EmptyState icon={<Inbox size={22} />} title="Ancora nessuna richiesta" text="Le richieste inviate dal catalogo pubblico compariranno qui." />
          )}
        </section>

        <section className="card">
          <header className="card__head"><h2>Attività recenti</h2></header>
          {activity.length ? (
            <ul className="feed">
              {activity.map((a) => (
                <li key={a.id}>
                  <span className={`feed__ico feed__ico--${a.entity}`} aria-hidden="true">
                    {a.entity === 'product' ? <Package size={14} /> : a.entity === 'request' ? <Inbox size={14} /> : a.entity === 'category' ? <FolderTree size={14} /> : <UserRound size={14} />}
                  </span>
                  <div>
                    <p>{a.entity === 'request' && a.entity_id && a.action !== 'deleted'
                      ? <Link to={`/richieste/${a.entity_id}`}>{a.summary}</Link>
                      : a.entity === 'product' && a.entity_id && a.action !== 'deleted'
                        ? <Link to={`/prodotti/${a.entity_id}`}>{a.summary}</Link>
                        : a.summary}</p>
                    <small title={formatDateTime(a.created_at)}>{a.actor_id ? names[a.actor_id] || 'Utente rimosso' : a.entity === 'request' && a.action === 'created' ? 'Sito pubblico' : 'Sistema'} · {timeAgo(a.created_at)}</small>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={<ActivityIcon size={22} />} title="Nessuna attività" text="Qui vedrai modifiche a prodotti, categorie e richieste." />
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
      <b className="kpi__value">{value.toLocaleString('it-CH')}</b>
    </Link>
  );
}

/** Richieste ricevute negli ultimi 30 giorni (dati reali, nessun grafico se non ce ne sono). */
function RequestsChart({ data }: { data: { day: string; count: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((s, d) => s + d.count, 0);
  const W = 720, H = 140, gap = 4;
  const bw = (W - gap * (data.length - 1)) / data.length;
  const fmt = new Intl.DateTimeFormat('it-CH', { day: 'numeric', month: 'short' });
  return (
    <section className="card chart">
      <header className="card__head">
        <h2>Richieste negli ultimi 30 giorni</h2>
        <span className="muted">{total} in totale</span>
      </header>
      <svg viewBox={`0 0 ${W} ${H + 22}`} role="img" aria-label={`Richieste giornaliere degli ultimi 30 giorni: ${total} in totale`} preserveAspectRatio="none">
        {[0.5, 1].map((f) => <line key={f} x1="0" x2={W} y1={H - H * f} y2={H - H * f} className="chart__grid" />)}
        {data.map((d, i) => {
          const h = d.count ? Math.max(4, (d.count / max) * (H - 8)) : 2;
          return (
            <g key={d.day}>
              <rect x={i * (bw + gap)} y={H - h} width={bw} height={h} rx="3" className={d.count ? 'chart__bar' : 'chart__bar chart__bar--zero'}>
                <title>{`${fmt.format(new Date(d.day))}: ${d.count} ${d.count === 1 ? 'richiesta' : 'richieste'}`}</title>
              </rect>
            </g>
          );
        })}
        <text x="0" y={H + 17} className="chart__lbl">{fmt.format(new Date(data[0].day))}</text>
        <text x={W} y={H + 17} className="chart__lbl" textAnchor="end">oggi</text>
        <text x={W} y="12" className="chart__lbl" textAnchor="end">max {max}</text>
      </svg>
    </section>
  );
}
