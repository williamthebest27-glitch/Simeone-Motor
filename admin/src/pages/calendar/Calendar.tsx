import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CalendarDays, ChevronLeft, ChevronRight, Plus, Receipt } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { errorMessage } from '../../lib/errors';
import { formatMoney, type CalendarEvent, type InvoiceOverview } from '../../lib/fatture';
import { t, uiLocale, useUiLang } from '../../lib/i18n';
import { ErrorState, PageHeader, Spinner } from '../../ui/kit';
import { addDays, dateKey, fromKey, monthLabel, shortDay, startOfDay, startOfWeek, timeKey, weekdays } from './dates';
import { EventDialog, type EventSeed } from './EventDialog';

type View = 'mese' | 'settimana' | 'giorno';
/** Smartphone: vista del giorno (la settimana non sta in larghezza). */
const stretto = () => window.innerWidth < 700;

/** Una voce da disegnare: un evento/promemoria o la scadenza di una fattura. */
interface Item {
  key: string;
  title: string;
  start: Date;
  end: Date;
  allDay: boolean;
  /** primo e ultimo giorno coperti (mezzanotte locale) */
  firstDay: Date;
  lastDay: Date;
  event?: CalendarEvent;
  invoice?: InvoiceOverview;
}

const HOUR_PX = 44;
const SHOW_DEADLINES_KEY = 'sm-cal-scadenze';

function toItems(events: CalendarEvent[], deadlines: InvoiceOverview[]): Item[] {
  const out: Item[] = [];
  for (const e of events) {
    const start = new Date(e.starts_at);
    let end = e.ends_at ? new Date(e.ends_at) : new Date(start.getTime() + (e.all_day ? 0 : (e.kind === 'promemoria' ? 30 : 60) * 60_000));
    if (end < start) end = start;
    // una fine esattamente a mezzanotte non occupa il giorno dopo
    const lastInstant = !e.all_day && end > start ? new Date(end.getTime() - 1) : end;
    out.push({ key: e.id, title: e.title, start, end, allDay: e.all_day, firstDay: startOfDay(start), lastDay: startOfDay(lastInstant), event: e });
  }
  for (const i of deadlines) {
    if (!i.due_date) continue;
    const d = fromKey(i.due_date);
    out.push({ key: `inv-${i.id}`, title: t('Scade {n} · {cliente}', { n: i.number ?? '', cliente: i.client_name }), start: d, end: d, allDay: true, firstDay: d, lastDay: d, invoice: i });
  }
  return out;
}

const covers = (it: Item, day: Date) => it.firstDay <= day && it.lastDay >= day;
const sortItems = (a: Item, b: Item) =>
  Number(b.allDay || +b.firstDay !== +b.lastDay) - Number(a.allDay || +a.firstDay !== +a.lastDay) || +a.start - +b.start || a.title.localeCompare(b.title);

export function Calendar() {
  const nav = useNavigate();
  const lang = useUiLang();
  const [view, setView] = useState<View>(() => (stretto() ? 'giorno' : 'mese'));
  const [cursor, setCursor] = useState(() => startOfDay(new Date()));
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [deadlines, setDeadlines] = useState<InvoiceOverview[]>([]);
  const [showDeadlines, setShowDeadlines] = useState(() => localStorage.getItem(SHOW_DEADLINES_KEY) !== '0');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ event?: CalendarEvent; seed?: EventSeed } | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(timer); }, []);
  useEffect(() => { localStorage.setItem(SHOW_DEADLINES_KEY, showDeadlines ? '1' : '0'); }, [showDeadlines]);

  // giorni visibili
  const days = useMemo(() => {
    if (view === 'giorno') return [cursor];
    if (view === 'settimana') { const s = startOfWeek(cursor); return Array.from({ length: 7 }, (_, i) => addDays(s, i)); }
    const s = startOfWeek(new Date(cursor.getFullYear(), cursor.getMonth(), 1));
    return Array.from({ length: 42 }, (_, i) => addDays(s, i));
  }, [view, cursor]);
  const rangeStart = days[0];
  const rangeEnd = addDays(days[days.length - 1], 1);

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    // anche gli eventi di più giorni iniziati prima del periodo visibile
    const from = addDays(rangeStart, -62);
    const [ev, inv] = await Promise.all([
      sb().from('calendar_events').select('*').gte('starts_at', from.toISOString()).lt('starts_at', rangeEnd.toISOString()).order('starts_at').limit(2000),
      sb().from('invoice_overview').select('*').eq('status', 'emessa').gte('due_date', dateKey(rangeStart)).lt('due_date', dateKey(rangeEnd)).limit(500)
    ]);
    setLoading(false);
    const err = ev.error || inv.error;
    if (err) { setError(errorMessage(err)); return; }
    setEvents((ev.data || []) as CalendarEvent[]);
    setDeadlines((inv.data || []) as InvoiceOverview[]);
  }, [+rangeStart, +rangeEnd]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { void load(); }, [load]);

  // lang: i titoli delle scadenze sono tradotti
  const items = useMemo(() => toItems(events, showDeadlines ? deadlines : []).filter((it) => it.lastDay >= rangeStart && it.firstDay < rangeEnd),
    [events, deadlines, showDeadlines, rangeStart, rangeEnd, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const step = (dir: number) => setCursor((c) => (view === 'mese' ? new Date(c.getFullYear(), c.getMonth() + dir, 1) : addDays(c, (view === 'giorno' ? 1 : 7) * dir)));
  const openItem = (it: Item) => { if (it.invoice) nav(`/fatture/${it.invoice.id}`); else if (it.event) setDialog({ event: it.event }); };
  const today = startOfDay(now);
  const label = view === 'mese' ? monthLabel(cursor)
    : view === 'giorno' ? new Intl.DateTimeFormat(uiLocale(), { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }).format(cursor)
    : `${shortDay(days[0])} – ${shortDay(days[6])} ${days[6].getFullYear()}`;
  const prevLabel = view === 'mese' ? t('Mese precedente') : view === 'giorno' ? t('Giorno precedente') : t('Settimana precedente');
  const nextLabel = view === 'mese' ? t('Mese successivo') : view === 'giorno' ? t('Giorno successivo') : t('Settimana successiva');

  return (
    <>
      <PageHeader title={t('Calendario')} subtitle={t('Eventi e promemoria del team, con le scadenze delle fatture da incassare.')}
        actions={<button className="btn btn--primary" onClick={() => setDialog({ seed: { date: dateKey(view === 'giorno' || (view === 'mese' && cursor.getMonth() !== today.getMonth()) ? cursor : today) } })}><Plus size={16} />{t('Nuovo')}</button>} />

      <div className="cal-bar">
        <div className="cal-bar__nav">
          <button className="icon-btn" onClick={() => step(-1)} aria-label={prevLabel}><ChevronLeft size={18} /></button>
          <button className="btn btn--sm" onClick={() => setCursor(startOfDay(new Date()))}>{t('Oggi')}</button>
          <button className="icon-btn" onClick={() => step(1)} aria-label={nextLabel}><ChevronRight size={18} /></button>
          <h2 className="cal-bar__label">{label}</h2>
          {loading && <Spinner size={15} />}
        </div>
        <div className="cal-bar__right">
          <label className="check-inline"><input type="checkbox" checked={showDeadlines} onChange={(e) => setShowDeadlines(e.target.checked)} />{t('Scadenze fatture')}</label>
          <div className="seg seg--sm" role="radiogroup" aria-label={t('Vista')}>
            <button type="button" role="radio" aria-checked={view === 'mese'} className={`seg__btn${view === 'mese' ? ' is-on' : ''}`} onClick={() => setView('mese')}>{t('Mese')}</button>
            <button type="button" role="radio" aria-checked={view === 'settimana'} className={`seg__btn${view === 'settimana' ? ' is-on' : ''}`} onClick={() => setView('settimana')}>{t('Settimana')}</button>
            <button type="button" role="radio" aria-checked={view === 'giorno'} className={`seg__btn${view === 'giorno' ? ' is-on' : ''}`} onClick={() => setView('giorno')}>{t('Giorno')}</button>
          </div>
        </div>
      </div>

      {error ? <ErrorState error={error} onRetry={load} /> : view === 'mese' ? (
        <MonthGrid days={days} month={cursor.getMonth()} today={today} items={items}
          onDay={(d) => { if (stretto()) { setCursor(d); setView('giorno'); } else setDialog({ seed: { date: dateKey(d) } }); }}
          onMore={(d) => { setCursor(d); setView(stretto() ? 'giorno' : 'settimana'); }}
          onItem={openItem} />
      ) : (
        <WeekGrid days={days} today={today} now={now} items={items}
          onSlot={(d, time) => setDialog({ seed: { date: dateKey(d), time } })}
          onAllDay={(d) => setDialog({ seed: { date: dateKey(d), allDay: true } })}
          onItem={openItem} />
      )}

      <EventDialog open={!!dialog} event={dialog?.event || null} seed={dialog?.seed || null}
        onClose={() => setDialog(null)} onSaved={() => { setDialog(null); void load(); }} />
    </>
  );
}

/* ---------------- un'etichetta nel calendario ---------------- */
function Chip({ it, compact, onClick }: { it: Item; compact?: boolean; onClick: () => void }) {
  const ev = it.event;
  const cls = it.invoice ? 'cal-chip--invoice' : ev?.kind === 'promemoria' ? 'cal-chip--reminder' : 'cal-chip--event';
  const timed = !it.allDay && +it.firstDay === +it.lastDay;
  return (
    <button type="button" className={`cal-chip ${cls}${ev?.done ? ' is-done' : ''}${compact ? ' cal-chip--compact' : ''}`}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      title={`${it.title}${it.invoice ? ` — ${t('saldo {importo}', { importo: formatMoney(it.invoice.balance, it.invoice.currency) })}` : ''}${ev?.notes ? `\n${ev.notes}` : ''}`}>
      {it.invoice ? <Receipt size={12} /> : ev?.kind === 'promemoria' ? <Bell size={12} /> : null}
      {timed && <span className="cal-chip__time">{timeKey(it.start)}</span>}
      <span className="cal-chip__txt">{it.title}</span>
    </button>
  );
}

/* ---------------- vista mese ---------------- */
function MonthGrid({ days, month, today, items, onDay, onMore, onItem }: {
  days: Date[]; month: number; today: Date; items: Item[];
  onDay: (d: Date) => void; onMore: (d: Date) => void; onItem: (it: Item) => void;
}) {
  const MAX = 3;
  return (
    <div className="cal-month" role="grid" aria-label={t('Mese')}>
      {weekdays().map((w) => <div key={w} className="cal-month__wd" role="columnheader">{w}</div>)}
      {days.map((d) => {
        const list = items.filter((it) => covers(it, d)).sort(sortItems);
        const out = d.getMonth() !== month;
        return (
          <div key={+d} role="gridcell" className={`cal-day${out ? ' is-out' : ''}${+d === +today ? ' is-today' : ''}`}
            onClick={() => onDay(d)} tabIndex={-1} aria-label={d.toLocaleDateString(uiLocale(), { weekday: 'long', day: 'numeric', month: 'long' })}>
            <span className="cal-day__num">{d.getDate()}</span>
            <div className="cal-day__items">
              {list.slice(0, MAX).map((it) => <Chip key={it.key} it={it} onClick={() => onItem(it)} />)}
              {list.length > MAX && <button type="button" className="cal-more" onClick={(e) => { e.stopPropagation(); onMore(d); }}>{t('+{n} altri', { n: list.length - MAX })}</button>}
            </div>
          </div>
        );
      })}
      {!items.length && <p className="cal-empty muted small"><CalendarDays size={14} /> {t('Niente in questo mese: clicca un giorno per aggiungere un evento o un promemoria.')}</p>}
    </div>
  );
}

/* ---------------- vista settimana ---------------- */
interface Placed { it: Item; top: number; height: number; left: number; width: number }

/** Eventi con orario dello stesso giorno, affiancati quando si sovrappongono. */
function layoutDay(list: Item[], day: Date): Placed[] {
  const base = +day;
  const evs = [...list].sort((a, b) => +a.start - +b.start || +b.end - +a.end);
  const placed: Placed[] = [];
  let cluster: { it: Item; col: number; s: number; e: number }[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const cols = Math.max(1, ...cluster.map((c) => c.col + 1));
    for (const c of cluster) {
      placed.push({ it: c.it, top: (c.s / 60) * HOUR_PX, height: Math.max(22, ((c.e - c.s) / 60) * HOUR_PX - 2), left: c.col / cols, width: 1 / cols });
    }
    cluster = [];
  };
  for (const it of evs) {
    const s = Math.max(0, (+it.start - base) / 60_000);
    const e = Math.min(24 * 60, Math.max(s + 30, (+it.end - base) / 60_000));
    if (cluster.length && s >= clusterEnd) flush();
    const used = new Set(cluster.filter((c) => c.e > s).map((c) => c.col));
    let col = 0;
    while (used.has(col)) col++;
    cluster.push({ it, col, s, e });
    clusterEnd = Math.max(clusterEnd, e);
  }
  if (cluster.length) flush();
  return placed;
}

function WeekGrid({ days, today, now, items, onSlot, onAllDay, onItem }: {
  days: Date[]; today: Date; now: Date; items: Item[];
  onSlot: (d: Date, time: string) => void; onAllDay: (d: Date) => void; onItem: (it: Item) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { if (scroller.current) scroller.current.scrollTop = 7 * HOUR_PX; }, []);

  const isTop = (it: Item) => it.allDay || +it.firstDay !== +it.lastDay;
  const slot = (d: Date, e: MouseEvent<HTMLDivElement>) => {
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
    const half = Math.max(0, Math.min(47, Math.floor(y / (HOUR_PX / 2))));
    onSlot(d, `${String(Math.floor(half / 2)).padStart(2, '0')}:${half % 2 ? '30' : '00'}`);
  };
  const nowMin = now.getHours() * 60 + now.getMinutes();

  return (
    <div className={`cal-week${days.length === 1 ? ' cal-week--day' : ''}`}>
      <div className="cal-week__head">
        <span className="cal-week__gutter" />
        {days.map((d) => (
          <div key={+d} className={`cal-week__day${+d === +today ? ' is-today' : ''}`}>
            <span>{weekdays()[(d.getDay() + 6) % 7]}</span><b>{d.getDate()}</b>
          </div>
        ))}
      </div>
      <div className="cal-week__allday">
        <span className="cal-week__gutter small muted">{t('Tutto il giorno')}</span>
        {days.map((d) => (
          <div key={+d} className="cal-week__allcell" onClick={() => onAllDay(d)}>
            {items.filter((it) => isTop(it) && covers(it, d)).sort(sortItems).map((it) => <Chip key={it.key} it={it} compact onClick={() => onItem(it)} />)}
          </div>
        ))}
      </div>
      <div className="cal-week__scroll" ref={scroller}>
        <div className="cal-week__grid" style={{ height: 24 * HOUR_PX }}>
          <div className="cal-week__hours">
            {Array.from({ length: 24 }, (_, h) => <span key={h} style={{ top: h * HOUR_PX }}>{h ? `${String(h).padStart(2, '0')}:00` : ''}</span>)}
          </div>
          {days.map((d) => (
            <div key={+d} className={`cal-week__col${+d === +today ? ' is-today' : ''}`} onClick={(e) => slot(d, e)}>
              {layoutDay(items.filter((it) => !isTop(it) && covers(it, d)), d).map((p) => (
                <div key={p.it.key} className="cal-week__ev" style={{ top: p.top, height: p.height, left: `calc(${p.left * 100}% + 2px)`, width: `calc(${p.width * 100}% - 4px)` }}>
                  <Chip it={p.it} onClick={() => onItem(p.it)} />
                </div>
              ))}
              {+d === +today && <div className="cal-week__now" style={{ top: (nowMin / 60) * HOUR_PX }} aria-hidden="true" />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
