import type { ReactNode } from 'react';
import { ShieldCheck, ShieldQuestionMark, ShieldX } from 'lucide-react';
import { formatDay, INVOICE_STATUS, type DisplayStatus } from '../lib/fatture';
import { RETURN_STATUS, type ReturnStatus } from '../lib/resi';
import { t } from '../lib/i18n';

/** Stato della fattura; «in parte» quando è emessa con un pagamento parziale. */
export function InvoiceBadge({ status, partial }: { status: DisplayStatus; partial?: boolean }) {
  const label = partial && (status === 'emessa' || status === 'scaduta')
    ? t('{stato} · pagata in parte', { stato: INVOICE_STATUS[status] })
    : INVOICE_STATUS[status];
  return <span className={`pill pill--inv-${status}${partial ? ' pill--inv-partial' : ''}`}><i />{label}</span>;
}

/** Riquadro numerico in cima alle pagine del gestionale. */
export function StatTile({ icon, label, value, hint, accent }: { icon: ReactNode; label: string; value: ReactNode; hint?: ReactNode; accent?: boolean }) {
  return (
    <div className={`kpi kpi--static${accent ? ' kpi--accent' : ''}`}>
      <span className="kpi__ico" aria-hidden="true">{icon}</span>
      <span className="kpi__label">{label}</span>
      <span className="kpi__value kpi__value--money">{value}</span>
      {hint && <small className="kpi__hint">{hint}</small>}
    </div>
  );
}

/** Stato di una pratica di reso o garanzia. */
export function ReturnBadge({ status }: { status: ReturnStatus }) {
  return <span className={`pill pill--rma-${status}`}><i />{RETURN_STATUS[status]}</span>;
}

/** Richiesta arrivata entro la garanzia, oppure no (calcolato dalla vista). */
export function WarrantyBadge({ status, until }: { status: 'in' | 'out' | null; until: string | null }) {
  if (!status) return <span className="warranty warranty--unknown"><ShieldQuestionMark size={14} />{t('Garanzia da verificare')}</span>;
  return status === 'in'
    ? <span className="warranty warranty--in" title={t('Garanzia: scade il {data}', { data: formatDay(until) })}><ShieldCheck size={14} />{t('In garanzia fino al {data}', { data: formatDay(until) })}</span>
    : <span className="warranty warranty--out" title={t('Garanzia: scaduta il {data}', { data: formatDay(until) })}><ShieldX size={14} />{t('Fuori garanzia dal {data}', { data: formatDay(until) })}</span>;
}
