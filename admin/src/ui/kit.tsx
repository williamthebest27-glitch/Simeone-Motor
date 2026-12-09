import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, MoreHorizontal, Loader2 } from 'lucide-react';
import { AVAILABILITY, BADGE, PRODUCT_STATUS, REQUEST_STATUS } from '../lib/format';
import { t } from '../lib/i18n';
import type { Availability, Badge, ProductStatus, RequestStatus } from '../lib/types';

export function Spinner({ size = 18, label }: { size?: number; label?: string }) {
  return <span className="spinner" role="status" aria-label={label ?? t('Caricamento…')}><Loader2 size={size} /></span>;
}

export function PageLoader() {
  return <div className="page-loader"><Spinner size={26} /></div>;
}

export function PageHeader({ title, subtitle, actions, back }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; back?: ReactNode }) {
  return (
    <div className="page-head">
      <div className="page-head__txt">
        {back}
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="page-head__actions">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      {icon && <div className="empty__ico">{icon}</div>}
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action && <div className="empty__action">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div className="empty empty--error" role="alert">
      <h3>{t('Impossibile caricare i dati')}</h3>
      <p>{error}</p>
      {onRetry && <button className="btn" onClick={onRetry}>{t('Riprova')}</button>}
    </div>
  );
}

export function StatusBadge({ status }: { status: ProductStatus }) {
  return <span className={`pill pill--${status}`}><i />{PRODUCT_STATUS[status]}</span>;
}
export function AvailabilityBadge({ value }: { value: Availability }) {
  return <span className={`avail avail--${value}`}><i />{AVAILABILITY[value]}</span>;
}
export function RequestBadge({ status }: { status: RequestStatus }) {
  return <span className={`pill pill--req-${status}`}><i />{REQUEST_STATUS[status]}</span>;
}
export function ProductBadge({ badge }: { badge: Badge }) {
  if (!badge) return null;
  return <span className={`tag tag--${badge}`}>{BADGE[badge]}</span>;
}

export function Field({ label, hint, error, children, required, htmlFor, counter }: {
  label: string; hint?: ReactNode; error?: string | null; children: ReactNode; required?: boolean; htmlFor?: string; counter?: [number, number];
}) {
  return (
    <div className={`field${error ? ' field--error' : ''}`}>
      <div className="field__top">
        <label htmlFor={htmlFor}>{label}{required && <span className="req" aria-hidden="true"> *</span>}</label>
        {counter && <span className={`field__count${counter[0] > counter[1] ? ' is-over' : ''}`}>{counter[0]}/{counter[1]}</span>}
      </div>
      {children}
      {error ? <p className="field__error" role="alert">{error}</p> : hint ? <p className="field__hint">{hint}</p> : null}
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled, id }: { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean; id?: string }) {
  return (
    <label className={`switch${disabled ? ' is-disabled' : ''}`}>
      <input type="checkbox" role="switch" id={id} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch__track"><span className="switch__thumb" /></span>
      {label && <span className="switch__label">{label}</span>}
    </label>
  );
}

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="pager">
      <span className="pager__info">{t('{da}–{a} di {totale}', { da: from, a: to, totale: total })}</span>
      <div className="pager__btns">
        <button className="icon-btn" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={t('Pagina precedente')}><ChevronLeft size={17} /></button>
        <span className="pager__page">{t('Pagina {n} di {tot}', { n: page, tot: pages })}</span>
        <button className="icon-btn" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={t('Pagina successiva')}><ChevronRight size={17} /></button>
      </div>
    </div>
  );
}

/** Menu a tendina accessibile (azioni di riga, profilo). */
export function Menu({ label, items, trigger, align = 'right' }: {
  label?: string;
  trigger?: ReactNode;
  align?: 'left' | 'right';
  items: ({ label: string; icon?: ReactNode; onClick?: () => void; href?: string; danger?: boolean; disabled?: boolean; external?: boolean } | 'sep')[];
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <div className="menu" ref={ref}>
      {trigger ? (
        <button className="menu__trigger-custom" onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }} aria-haspopup="menu" aria-expanded={open}>{trigger}</button>
      ) : (
        <button className="icon-btn" onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }} aria-haspopup="menu" aria-expanded={open} aria-label={label ?? t('Azioni')}>
          <MoreHorizontal size={18} />
        </button>
      )}
      {open && (
        <div className={`menu__pop menu__pop--${align}`} role="menu" onClick={(e) => e.stopPropagation()}>
          {items.map((it, i) => it === 'sep' ? <div key={i} className="menu__sep" role="separator" /> : it.href ? (
            <a key={i} role="menuitem" className={`menu__item${it.danger ? ' is-danger' : ''}`} href={it.href}
              target={it.external ? '_blank' : undefined} rel={it.external ? 'noreferrer' : undefined} onClick={() => setOpen(false)}>
              {it.icon}{it.label}
            </a>
          ) : (
            <button key={i} role="menuitem" className={`menu__item${it.danger ? ' is-danger' : ''}`} disabled={it.disabled}
              onClick={() => { setOpen(false); it.onClick?.(); }}>
              {it.icon}{it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Thumb({ src, alt = '', size = 44 }: { src: string | null; alt?: string; size?: number }) {
  return (
    <span className="thumb" style={{ width: size, height: size }}>
      {src ? <img src={src} alt={alt} loading="lazy" /> : <span className="thumb__none" aria-hidden="true" />}
    </span>
  );
}

/** Debounce di un valore (ricerche). */
export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => { const timer = setTimeout(() => setV(value), ms); return () => clearTimeout(timer); }, [value, ms]);
  return v;
}
