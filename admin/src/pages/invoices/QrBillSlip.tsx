import { useMemo } from 'react';
import { addressPrinted, amountPrinted, qrModulesPath, type QrBill } from '../../lib/qrfattura';
import { t, uiLang } from '../../lib/i18n';

/*
 * La sezione pagamento svizzera, in fondo al foglio A4.
 * Le misure sono quelle dello standard (Style Guide QR-bill), non
 * scelte grafiche: 210 × 105 mm, ricevuta di 62 mm, sezione
 * pagamento di 148 mm, codice di 46 mm con la croce di 7 mm,
 * titoli a 11 pt, etichette a 6/8 pt, testi a 8/10 pt, Arial.
 * Le classi .qrbill* stanno in gestionale.css.
 *
 * Diciture: quelle ufficiali delle Swiss Payment Standards (SIX), nella
 * lingua del pannello. Sono fisse per lingua e non passano dal dizionario:
 * non vanno «tradotte» a senso, e «Ricevuta» qui è l'«Empfangsschein»
 * (nel resto del pannello «Ricevuta» è lo stato di una richiesta).
 */
const DICITURE = {
  it: {
    receipt: 'Ricevuta',
    payment: 'Sezione pagamento',
    account: 'Conto / Pagabile a',
    reference: 'Riferimento',
    info: 'Informazioni supplementari',
    payableBy: 'Pagabile da',
    payableByEmpty: 'Pagabile da (nome/indirizzo)',
    currency: 'Valuta',
    amount: 'Importo',
    acceptance: 'Punto di accettazione',
    separate: 'Da staccare prima del versamento'
  },
  de: {
    receipt: 'Empfangsschein',
    payment: 'Zahlteil',
    account: 'Konto / Zahlbar an',
    reference: 'Referenz',
    info: 'Zusätzliche Informationen',
    payableBy: 'Zahlbar durch',
    payableByEmpty: 'Zahlbar durch (Name/Adresse)',
    currency: 'Währung',
    amount: 'Betrag',
    acceptance: 'Annahmestelle',
    separate: 'Vor der Einzahlung abzutrennen'
  }
} as const;

/** Il quadrato: moduli neri come un unico tracciato vettoriale, nitido a ogni stampante. */
function QrSquare({ payload }: { payload: string }) {
  const { d, size: n } = useMemo(() => qrModulesPath(payload), [payload]);
  const s = 46 / n;
  return (
    <svg className="qrbill__code" viewBox="0 0 46 46" width="46mm" height="46mm" role="img" aria-label={t('Codice QR svizzero per il pagamento')}>
      <path d={d} transform={`scale(${s})`} fill="#000" shapeRendering="crispEdges" />
      {/* croce svizzera 7 × 7 mm: fondo bianco, quadrato nero, croce bianca */}
      <g transform="translate(19.5 19.5)">
        <rect width="7" height="7" fill="#fff" />
        <rect x="0.42" y="0.42" width="6.16" height="6.16" fill="#000" />
        <rect x="2.94" y="1.4" width="1.12" height="4.2" fill="#fff" />
        <rect x="1.4" y="2.94" width="4.2" height="1.12" fill="#fff" />
      </g>
    </svg>
  );
}

function Block({ label, lines }: { label: string; lines: string[] }) {
  return (
    <div className="qrbill__block">
      <b>{label}</b>
      {lines.map((l, i) => <span key={i}>{l}</span>)}
    </div>
  );
}

/** Angoli del riquadro da compilare a mano quando chi paga non è noto. */
function EmptyBox({ w, h }: { w: number; h: number }) {
  const a = 3;
  return (
    <svg className="qrbill__box" width={`${w}mm`} height={`${h}mm`} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path d={`M0 ${a}V0H${a}M${w - a} 0H${w}V${a}M${w} ${h - a}V${h}H${w - a}M${a} ${h}H0V${h - a}`} fill="none" stroke="#000" strokeWidth="0.26" />
    </svg>
  );
}

export function QrBillSlip({ qr }: { qr: QrBill }) {
  const T = DICITURE[uiLang()];
  const account = [qr.ibanPrinted, ...addressPrinted(qr.creditor)];
  return (
    // linee tratteggiate e «Da staccare…» sempre: la fattura si stampa su carta normale o si manda in PDF
    <section className="qrbill qrbill--cut" aria-label={t('Sezione pagamento con QR-fattura')}>
      <p className="qrbill__separate">{T.separate}</p>
      <div className="qrbill__receipt">
        <h2>{T.receipt}</h2>
        <div className="qrbill__info qrbill__info--receipt">
          <Block label={T.account} lines={account} />
          {qr.refPrinted && <Block label={T.reference} lines={[qr.refPrinted]} />}
          {qr.debtor ? <Block label={T.payableBy} lines={addressPrinted(qr.debtor)} />
            : <div className="qrbill__block"><b>{T.payableByEmpty}</b><EmptyBox w={52} h={20} /></div>}
        </div>
        <div className="qrbill__amount qrbill__amount--receipt">
          <div><b>{T.currency}</b><span>{qr.currency}</span></div>
          <div><b>{T.amount}</b><span>{amountPrinted(qr.amount)}</span></div>
        </div>
        <p className="qrbill__acceptance">{T.acceptance}</p>
      </div>

      <div className="qrbill__payment">
        <div className="qrbill__left">
          <h2>{T.payment}</h2>
          <QrSquare payload={qr.payload} />
          <div className="qrbill__amount">
            <div><b>{T.currency}</b><span>{qr.currency}</span></div>
            <div><b>{T.amount}</b><span>{amountPrinted(qr.amount)}</span></div>
          </div>
        </div>
        <div className="qrbill__info">
          <Block label={T.account} lines={account} />
          {qr.refPrinted && <Block label={T.reference} lines={[qr.refPrinted]} />}
          {qr.message && <Block label={T.info} lines={[qr.message]} />}
          {qr.debtor ? <Block label={T.payableBy} lines={addressPrinted(qr.debtor)} />
            : <div className="qrbill__block"><b>{T.payableByEmpty}</b><EmptyBox w={65} h={25} /></div>}
        </div>
      </div>
    </section>
  );
}
