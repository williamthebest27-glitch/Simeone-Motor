import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import { sb } from '../../lib/supabase';
import { errorMessage } from '../../lib/errors';
import {
  addressLines, computeTotals, formatDay, formatMoney, formatRate, hasDiscount, lineAmount, lineToDraft,
  type Invoice, type InvoiceOverview, type InvoiceSettings
} from '../../lib/fatture';
import { buildQrBill, isSwissCustomer } from '../../lib/qrfattura';
import { t, useUiLang } from '../../lib/i18n';
import { ErrorState, PageLoader } from '../../ui/kit';
import { QrBillSlip } from './QrBillSlip';

/**
 * La fattura su un foglio A4, pronta per «Stampa» o «Salva come PDF»
 * del browser. Fuori dalla cornice del pannello: sullo schermo un
 * foglio bianco con la barra dei comandi, in stampa solo il foglio.
 *
 * L'emittente è la COPIA salvata nella fattura all'emissione; per
 * una bozza (non valida come fattura) si usano i dati di oggi.
 *
 * Fatture a clienti in Svizzera, emesse e non ancora saldate: in
 * fondo c'è la QR-fattura per il bonifico. Se la fattura lascia
 * libero lo spazio (105 mm) sta sullo stesso foglio, altrimenti su
 * un foglio a parte.
 *
 * Il documento segue la lingua del pannello (italiano o tedesco).
 */
export function InvoicePrint() {
  const { id } = useParams();
  const [inv, setInv] = useState<Invoice | null>(null);
  const [ov, setOv] = useState<InvoiceOverview | null>(null);
  const [current, setCurrent] = useState<InvoiceSettings>({});
  const [error, setError] = useState<string | null>(null);
  const [withQr, setWithQr] = useState(true);
  const [fits, setFits] = useState(true);
  const docRef = useRef<HTMLElement>(null);
  const lang = useUiLang();

  useEffect(() => {
    let alive = true;
    Promise.all([
      sb().from('invoices').select('*').eq('id', id).maybeSingle(),
      sb().from('invoice_overview').select('*').eq('id', id).maybeSingle(),
      sb().from('invoice_settings').select('data').maybeSingle()
    ]).then(([i, o, s]) => {
      if (!alive) return;
      const err = i.error || o.error || s.error;
      if (err) { setError(errorMessage(err)); return; }
      if (!i.data) { setError(t('Fattura non trovata.')); return; }
      setInv(i.data as Invoice);
      setOv(o.data as InvoiceOverview);
      setCurrent(((s.data as { data: InvoiceSettings } | null)?.data || {}) as InvoiceSettings);
    });
    return () => { alive = false; };
  }, [id]);

  useEffect(() => {
    document.documentElement.classList.add('print-page');
    return () => document.documentElement.classList.remove('print-page');
  }, []);

  useEffect(() => {
    if (!inv) return;
    const prev = document.title;
    // il titolo diventa il nome proposto per il PDF
    const who = (inv.customer?.name || '').replace(/[\\/:*?"<>|]+/g, ' ').trim();
    const base = inv.number ? t('Fattura {n}', { n: inv.number }) : t('Fattura bozza');
    document.title = `${base}${who ? ` - ${who}` : ''}`;
    return () => { document.title = prev; };
  }, [inv, lang]);

  // QR-fattura: solo clienti in Svizzera, fattura emessa con un saldo da pagare
  const swiss = !!inv && isSwissCustomer(inv.customer);
  const qrState = useMemo(() => {
    if (!inv || !ov || !swiss) return null;
    if (inv.status === 'bozza') return { ok: false as const, reason: t('La QR-fattura compare quando la fattura è emessa: serve il numero.') };
    if (inv.status !== 'emessa' || Number(ov.balance) <= 0) return null;
    return buildQrBill({ number: inv.number || '', amount: Number(ov.balance), currency: inv.currency, issuer: inv.issuer || {}, customer: inv.customer || {} });
  }, [inv, ov, swiss, lang]); // lang: motivi e messaggio del codice seguono la lingua
  const qr = withQr && qrState?.ok ? qrState.qr : null;

  // la sezione pagamento sta sul primo foglio solo se la fattura lascia libero
  // lo spazio: col foglio alto 297 mm, il contenuto che deborda va misurato
  useLayoutEffect(() => {
    if (!qr || !fits) return;
    const measure = () => {
      const el = docRef.current;
      if (el && el.scrollHeight > el.clientHeight + 1) setFits(false);
    };
    measure();
    void document.fonts?.ready.then(measure);
  }, [qr, fits]);

  if (error) return <div className="content"><ErrorState error={error} /></div>;
  if (!inv || !ov) return <PageLoader />;

  const draft = inv.status === 'bozza';
  const issuer: InvoiceSettings = draft ? current : inv.issuer || {};
  const cur = inv.currency;
  const groups = (inv.vat_breakdown || []).map((g) => ({ rate: Number(g.rate), net: Number(g.net), vat: Number(g.vat) }));
  const noVat = Number(inv.vat_amount) === 0;
  // sconti in percentuale: colonna e righe nei totali solo se ce ne sono
  const withDiscount = hasDiscount(inv.lines);
  const disc = withDiscount ? computeTotals(inv.lines.map(lineToDraft)) : null;
  const paid = Number(ov.paid_amount);
  const issuerAddr = addressLines({ address: issuer.indirizzo, postal_code: issuer.cap, city: issuer.citta, country: issuer.paese });
  const customerAddr = addressLines(inv.customer || {});
  const hasBank = !!(issuer.iban || issuer.banca);

  return (
    <div className="print-wrap">
      <div className="print-bar">
        <Link to={`/fatture/${inv.id}`} className="btn btn--ghost"><ArrowLeft size={15} />{t('Torna alla fattura')}</Link>
        <span className="spacer" />
        {qrState?.ok && <label className="check-inline"><input type="checkbox" checked={withQr} onChange={(e) => setWithQr(e.target.checked)} />{t('QR-fattura svizzera')}</label>}
        {qrState && !qrState.ok && <span className="print-bar__note">{qrState.reason}</span>}
        <span className="muted small hide-md">{t('Nella finestra di stampa scegli «Salva come PDF» per avere il file.')}</span>
        <button className="btn btn--primary" onClick={() => window.print()}><Printer size={15} />{t('Stampa / Salva PDF')}</button>
      </div>

      <article ref={docRef} className={`doc${inv.status === 'annullata' ? ' doc--void' : ''}${qr && fits ? ' has-qr fits' : ''}`} aria-label={t('Anteprima di stampa della fattura')}>
        {draft && <div className="doc__stamp">{t('Bozza · non valida come fattura')}</div>}
        {inv.status === 'annullata' && <div className="doc__stamp">{t('Annullata')}</div>}

        <header className="doc__head">
          <div className="doc__issuer">
            <img className="doc__logo" src="/img/logo-imperial-email.png" alt="" width={280} height={217} />
            <div>
              {issuer.ragione_sociale && <b className="doc__issuer-name">{issuer.ragione_sociale}</b>}
              {issuerAddr.map((l) => <span key={l}>{l}</span>)}
              {issuer.telefono && <span>{t('Tel. {tel}', { tel: issuer.telefono })}</span>}
              {issuer.email && <span>{issuer.email}</span>}
              {issuer.sito && <span>{issuer.sito}</span>}
              {issuer.partita_iva && <span>{t('P. IVA / UID {n}', { n: issuer.partita_iva })}</span>}
              {issuer.codice_fiscale && <span>{t('C.F. {n}', { n: issuer.codice_fiscale })}</span>}
            </div>
          </div>
          <div className="doc__title">
            <h1>{t('Fattura')}</h1>
            <dl>
              <div><dt>{t('Numero')}</dt><dd>{inv.number || '—'}</dd></div>
              <div><dt>{t('Data')}</dt><dd>{formatDay(inv.issue_date)}</dd></div>
              {inv.due_date && <div><dt>{t('Scadenza')}</dt><dd>{formatDay(inv.due_date)}</dd></div>}
            </dl>
          </div>
        </header>

        <section className="doc__to">
          <span className="doc__label">{t('Destinatario')}</span>
          <b>{inv.customer?.name}</b>
          {inv.customer?.contact_person && <span>{t('c.a. {persona}', { persona: inv.customer.contact_person })}</span>}
          {customerAddr.map((l) => <span key={l}>{l}</span>)}
          {inv.customer?.vat_number && <span>{t('P. IVA / UID {n}', { n: inv.customer.vat_number })}</span>}
        </section>

        <table className="doc__lines">
          <thead>
            <tr><th>{t('Descrizione')}</th><th className="num">{t('Q.tà')}</th><th className="num">{t('Prezzo unit.')}</th>{withDiscount && <th className="num">{t('Sconto')}</th>}<th className="num">{t('IVA')}</th><th className="num">{t('Importo {valuta}', { valuta: cur })}</th></tr>
          </thead>
          <tbody>
            {inv.lines.map((l, i) => (
              <tr key={i}>
                <td>{l.description}</td>
                <td className="num">{Number(l.quantity).toLocaleString('de-CH', { maximumFractionDigits: 3 })}</td>
                <td className="num">{formatMoney(l.unit_price, cur).replace(`${cur} `, '')}</td>
                {withDiscount && <td className="num">{Number(l.discount) > 0 ? `−${formatRate(Number(l.discount))}` : ''}</td>}
                <td className="num">{formatRate(l.vat_rate)}</td>
                <td className="num">{formatMoney(lineAmount(l), cur).replace(`${cur} `, '')}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="doc__bottom">
          <div className="doc__pay">
            {qr ? (
              <>
                <span className="doc__label">{t('Pagamento con la QR-fattura')}</span>
                <dl>
                  <div><dt>{t('Intestatario')}</dt><dd>{qr.creditor.name}</dd></div>
                  <div><dt>IBAN</dt><dd className="doc__mono">{qr.ibanPrinted}</dd></div>
                  {qr.refPrinted && <div><dt>{t('Riferimento')}</dt><dd className="doc__mono">{qr.refPrinted}</dd></div>}
                  {inv.due_date && <div><dt>{t('Entro il')}</dt><dd>{formatDay(inv.due_date)}</dd></div>}
                </dl>
              </>
            ) : hasBank && (
              <>
                <span className="doc__label">{t('Pagamento con bonifico')}</span>
                <dl>
                  {issuer.intestatario || issuer.ragione_sociale ? <div><dt>{t('Intestatario')}</dt><dd>{issuer.intestatario || issuer.ragione_sociale}</dd></div> : null}
                  {issuer.iban && <div><dt>IBAN</dt><dd className="doc__mono">{issuer.iban}</dd></div>}
                  {issuer.bic && <div><dt>BIC</dt><dd className="doc__mono">{issuer.bic}</dd></div>}
                  {issuer.banca && <div><dt>{t('Banca')}</dt><dd>{issuer.banca}</dd></div>}
                  <div><dt>{t('Causale')}</dt><dd>{t('Fattura {n}', { n: inv.number || '' })}</dd></div>
                  {inv.due_date && <div><dt>{t('Entro il')}</dt><dd>{formatDay(inv.due_date)}</dd></div>}
                </dl>
              </>
            )}
          </div>
          <dl className="doc__totals">
            {disc && disc.discount !== 0 && <>
              <div><dt>{t('Prima dello sconto')}</dt><dd>{formatMoney(disc.gross, cur)}</dd></div>
              <div><dt>{t('Sconto')}</dt><dd>−{formatMoney(disc.discount, cur)}</dd></div>
            </>}
            <div><dt>{t('Imponibile')}</dt><dd>{formatMoney(inv.net_amount, cur)}</dd></div>
            {groups.filter((g) => g.rate > 0).map((g) => (
              <div key={g.rate}><dt>{t('IVA {aliquota} su {importo}', { aliquota: formatRate(g.rate), importo: formatMoney(g.net, cur) })}</dt><dd>{formatMoney(g.vat, cur)}</dd></div>
            ))}
            {noVat && <div><dt>{t('IVA')}</dt><dd>{formatMoney(0, cur)}</dd></div>}
            <div className="doc__grand"><dt>{t('Totale')}</dt><dd>{formatMoney(inv.total_amount, cur)}</dd></div>
            {inv.status === 'emessa' && paid > 0 && <>
              <div><dt>{t('Già pagato')}</dt><dd>{formatMoney(paid, cur)}</dd></div>
              <div className="doc__grand doc__grand--due"><dt>{t('Da pagare')}</dt><dd>{formatMoney(ov.balance, cur)}</dd></div>
            </>}
            {inv.status === 'pagata' && <div className="doc__paid"><dt>{t('Pagata il {data}', { data: formatDay(inv.paid_at) })}</dt><dd /></div>}
          </dl>
        </div>

        {noVat && issuer.nota_iva && <p className="doc__note">{issuer.nota_iva}</p>}
        {inv.notes && <section className="doc__notes"><span className="doc__label">{t('Note')}</span><p>{inv.notes}</p></section>}

        <footer className="doc__foot">
          {[issuer.ragione_sociale, issuer.partita_iva && t('P. IVA / UID {n}', { n: issuer.partita_iva }), issuer.email, issuer.sito].filter(Boolean).join(' · ')}
          {issuer.note_piede && <span className="block">{issuer.note_piede}</span>}
        </footer>
        {qr && fits && <QrBillSlip qr={qr} />}
      </article>
      {qr && !fits && (
        <article className="doc doc--slip" aria-label={t('Sezione pagamento')}>
          <QrBillSlip qr={qr} />
        </article>
      )}
    </div>
  );
}
