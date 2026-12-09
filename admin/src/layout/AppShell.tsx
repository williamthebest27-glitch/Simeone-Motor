import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Package, FolderTree, Inbox, Users as UsersIcon, ExternalLink, Search, Menu as MenuIcon,
  X, LogOut, UserRound, KeyRound, ChevronDown, FileText, Wallet, Contact, CalendarDays, RotateCcw
} from 'lucide-react';
import { sb, imageUrl } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { initials, likeTerm, ROLE, REQUEST_STATUS } from '../lib/format';
import { errorMessage } from '../lib/errors';
import { apiFetch } from '../lib/api';
import type { ProductOverview, RequestOverview } from '../lib/types';
import { Field, Menu, Spinner, Thumb, useDebounced } from '../ui/kit';
import { Modal } from '../ui/dialog';
import { useToast } from '../ui/toast';
import { SitoPill } from '../ui/sito';
import { UiLangSwitch } from '../ui/uiLangSwitch';
import { t, tp } from '../lib/i18n';

export function AppShell({ children }: { children: ReactNode }) {
  const [navOpen, setNavOpen] = useState(false);
  const [newCount, setNewCount] = useState(0);
  const [profileOpen, setProfileOpen] = useState(false);
  const loc = useLocation();
  const { admin, signOut } = useAuth();

  useEffect(() => { setNavOpen(false); }, [loc.pathname]);

  const loadCount = useCallback(async () => {
    const { count } = await sb().from('requests').select('id', { count: 'exact', head: true }).eq('status', 'new');
    setNewCount(count || 0);
  }, []);
  useEffect(() => {
    void loadCount();
    const timer = setInterval(() => { if (document.visibilityState === 'visible') void loadCount(); }, 60_000);
    const onFocus = () => void loadCount();
    window.addEventListener('focus', onFocus);
    window.addEventListener('sm:requests-changed', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); window.removeEventListener('sm:requests-changed', onFocus); };
  }, [loadCount, loc.pathname]);

  const nav = [
    { to: '/', label: t('Dashboard'), icon: <LayoutDashboard size={18} />, end: true },
    { to: '/richieste', label: t('Richieste'), icon: <Inbox size={18} />, badge: newCount },
    { to: '/prodotti', label: t('Prodotti'), icon: <Package size={18} /> },
    { to: '/categorie', label: t('Categorie'), icon: <FolderTree size={18} /> },
    { to: '/utenti', label: t('Utenti'), icon: <UsersIcon size={18} /> }
  ];
  // gestionale: fatture, incassi, anagrafica, resi e agenda
  const amministrazione = [
    { to: '/fatture', label: t('Fatture'), icon: <FileText size={18} /> },
    { to: '/pagamenti', label: t('Pagamenti'), icon: <Wallet size={18} /> },
    { to: '/clienti', label: t('Clienti'), icon: <Contact size={18} /> },
    { to: '/resi', label: t('Resi e garanzie'), icon: <RotateCcw size={18} /> },
    { to: '/calendario', label: t('Calendario'), icon: <CalendarDays size={18} /> }
  ];

  return (
    <div className={`shell${navOpen ? ' nav-open' : ''}`}>
      <a className="skip" href="#main">{t('Vai al contenuto')}</a>
      <aside className="side" aria-label={t('Navigazione pannello')}>
        <div className="side__brand">
          <Link to="/" className="side__logo">
            <img src="/img/logo-imperial-200.webp" srcSet="/img/logo-imperial-200.webp 200w, /img/logo-imperial-320.webp 320w" sizes="64px" width={200} height={155} alt="Imperial Performance" />
          </Link>
          <button className="icon-btn side__close" onClick={() => setNavOpen(false)} aria-label={t('Chiudi menu')}><X size={18} /></button>
        </div>
        <nav className="side__nav">
          <span className="side__label">{t('Gestione')}</span>
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `side__link${isActive ? ' is-active' : ''}`}>
              {n.icon}<span>{n.label}</span>
              {!!n.badge && <b className="side__badge" aria-label={tp(n.badge, '{n} nuova', '{n} nuove')}>{n.badge}</b>}
            </NavLink>
          ))}
          <span className="side__label">{t('Amministrazione')}</span>
          {amministrazione.map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => `side__link${isActive ? ' is-active' : ''}`}>
              {n.icon}<span>{n.label}</span>
            </NavLink>
          ))}
          <span className="side__label">{t('Sito')}</span>
          <a className="side__link" href="/" target="_blank" rel="noreferrer"><ExternalLink size={18} /><span>{t('Vedi il sito')}</span></a>
        </nav>
        <div className="side__foot">
          <div className="side__user">
            <span className="avatar">{initials(admin?.full_name || '', admin?.email)}</span>
            <div><b>{admin?.full_name || admin?.email}</b><small>{admin ? ROLE[admin.role] : ''}</small></div>
          </div>
        </div>
      </aside>
      <div className="side-scrim" onClick={() => setNavOpen(false)} />

      <div className="main-col">
        <header className="top">
          <button className="icon-btn top__burger" onClick={() => setNavOpen(true)} aria-label={t('Apri menu')}><MenuIcon size={20} /></button>
          <GlobalSearch />
          <div className="top__right">
            <UiLangSwitch />
            <SitoPill />
            <Menu
              align="right"
              trigger={<span className="top__profile"><span className="avatar avatar--sm">{initials(admin?.full_name || '', admin?.email)}</span><span className="top__name">{admin?.full_name || admin?.email}</span><ChevronDown size={15} /></span>}
              items={[
                { label: t('Il mio profilo'), icon: <UserRound size={16} />, onClick: () => setProfileOpen(true) },
                'sep',
                { label: t('Esci'), icon: <LogOut size={16} />, onClick: () => void signOut() }
              ]}
            />
          </div>
        </header>
        <main id="main" className="content" tabIndex={-1}>{children}</main>
      </div>
      <ProfileDialog open={profileOpen} onClose={() => setProfileOpen(false)} />
    </div>
  );
}

/* ---------- ricerca globale (prodotti e richieste) ---------- */
function GlobalSearch() {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [res, setRes] = useState<{ products: ProductOverview[]; requests: RequestOverview[] }>({ products: [], requests: [] });
  const [active, setActive] = useState(0);
  const dq = useDebounced(q, 250);
  const nav = useNavigate();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.current?.focus(); setOpen(true); }
    };
    const onDoc = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDoc);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDoc); };
  }, []);

  useEffect(() => {
    if (dq.trim().length < 2) { setRes({ products: [], requests: [] }); return; }
    let alive = true;
    setLoading(true);
    Promise.all([
      sb().from('product_overview').select('id, name, sku, status, image_path, category_name').ilike('search_text', likeTerm(dq)).order('updated_at', { ascending: false }).limit(6),
      sb().from('request_overview').select('id, number, customer_name, email, status, created_at').ilike('search_text', likeTerm(dq)).order('created_at', { ascending: false }).limit(5)
    ]).then(([p, r]) => {
      if (!alive) return;
      setRes({ products: (p.data || []) as ProductOverview[], requests: (r.data || []) as RequestOverview[] });
      setActive(0);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [dq]);

  const flat = [
    ...res.requests.map((r) => ({ key: 'r' + r.id, to: `/richieste/${r.id}` })),
    ...res.products.map((p) => ({ key: 'p' + p.id, to: `/prodotti/${p.id}` }))
  ];
  const go = (to: string) => { setOpen(false); setQ(''); nav(to); };

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (flat[active]) go(flat[active].to);
  }

  const narrow = useNarrow();
  return (
    <div className="gsearch" ref={box}>
      <form onSubmit={onSubmit} role="search">
        <Search size={16} className="gsearch__ico" aria-hidden="true" />
        <input ref={input} className="gsearch__input" placeholder={narrow ? t('Cerca…') : t('Cerca prodotti, codici, richieste, clienti…')} value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(flat.length - 1, a + 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
            if (e.key === 'Escape') setOpen(false);
          }}
          aria-label={t('Ricerca globale')} aria-expanded={open} aria-controls="gsearch-list" role="combobox" />
        <kbd className="gsearch__kbd">Ctrl K</kbd>
      </form>
      {open && q.trim().length >= 2 && (
        <div className="gsearch__pop" id="gsearch-list" role="listbox">
          {loading && <div className="gsearch__state"><Spinner size={15} /> {t('Ricerca…')}</div>}
          {!loading && !flat.length && <div className="gsearch__state">{t('Nessun risultato per «{q}»', { q })}</div>}
          {!!res.requests.length && <div className="gsearch__group">{t('Richieste')}</div>}
          {res.requests.map((r, i) => (
            <button key={r.id} role="option" aria-selected={active === i} className={`gsearch__item${active === i ? ' is-active' : ''}`} onMouseEnter={() => setActive(i)} onClick={() => go(`/richieste/${r.id}`)}>
              <span className="gsearch__num">{r.number}</span>
              <span className="gsearch__txt"><b>{r.customer_name}</b><small>{r.email} · {REQUEST_STATUS[r.status]}</small></span>
            </button>
          ))}
          {!!res.products.length && <div className="gsearch__group">{t('Prodotti')}</div>}
          {res.products.map((p, j) => {
            const i = res.requests.length + j;
            return (
              <button key={p.id} role="option" aria-selected={active === i} className={`gsearch__item${active === i ? ' is-active' : ''}`} onMouseEnter={() => setActive(i)} onClick={() => go(`/prodotti/${p.id}`)}>
                <Thumb src={imageUrl('product-images', p.image_path)} size={32} />
                <span className="gsearch__txt"><b>{p.name}</b><small>{p.sku || '—'} · {p.category_name}</small></span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------- profilo: nome e password ---------- */
function ProfileDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { admin, refreshAdmin } = useAuth();
  const toast = useToast();
  const [name, setName] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (open) { setName(admin?.full_name || ''); setPw(''); setPw2(''); setError(null); } }, [open, admin]);

  async function save() {
    setError(null);
    if (pw && (pw.length < 10 || !/[a-zA-Z]/.test(pw) || !/\d/.test(pw))) return setError(t('La password deve avere almeno 10 caratteri, con lettere e numeri.'));
    if (pw !== pw2) return setError(t('Le due password non coincidono.'));
    setBusy(true);
    try {
      if (admin && name.trim() !== admin.full_name) {
        await apiFetch('/api/admin/utenti', { method: 'PATCH', body: { user_id: admin.user_id, full_name: name.trim() } });
      }
      if (pw) {
        const { error: err } = await sb().auth.updateUser({ password: pw });
        if (err) throw err;
      }
      await refreshAdmin();
      toast.success(t('Profilo aggiornato'));
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={t('Il mio profilo')} description={admin?.email} busy={busy} size="sm"
      footer={<>
        <button className="btn btn--ghost" onClick={onClose} disabled={busy}>{t('Annulla')}</button>
        <button className="btn btn--primary" onClick={save} disabled={busy}>{busy && <Spinner size={15} />}{t('Salva')}</button>
      </>}>
      <div className="stack">
        <Field label={t('Nome visualizzato')} htmlFor="pf-name">
          <input id="pf-name" className="input" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="divider-label"><KeyRound size={14} />{t('Cambia password (facoltativo)')}</div>
        <Field label={t('Nuova password')} htmlFor="pf-pw" hint={t('Almeno 10 caratteri, con lettere e numeri.')}>
          <input id="pf-pw" className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        </Field>
        <Field label={t('Ripeti la password')} htmlFor="pf-pw2">
          <input id="pf-pw2" className="input" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
        </Field>
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

/* Su smartphone la casella di ricerca è stretta: testo d'aiuto corto. */
const STRETTO = '(max-width: 640px)';
function useNarrow() {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(STRETTO); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); },
    () => window.matchMedia(STRETTO).matches,
    () => false
  );
}
