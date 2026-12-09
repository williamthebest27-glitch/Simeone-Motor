import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Globe, RefreshCw, CheckCircle2, AlertTriangle, ExternalLink, Clock } from 'lucide-react';
import { aggiornaSito, aggiornamentoInCorso, catalogoCambiato, statoSito, type StatoSito } from '../lib/sito';
import { errorMessage } from '../lib/errors';
import { formatDateTime, timeAgo } from '../lib/format';
import { t, tp, tx } from '../lib/i18n';
import { Spinner } from './kit';
import { useToast } from './toast';

/* Ultimo stato letto, condiviso dall'indicatore in alto e dal riquadro della
   Dashboard: tornando sulla Dashboard si vede subito (e si aggiorna in
   sottofondo), e le due parti fanno una sola richiesta insieme. */
let ultimo: StatoSito | null = null;
let inVolo: Promise<StatoSito> | null = null;
function leggiStato(): Promise<StatoSito> {
  if (!inVolo) {
    inVolo = statoSito()
      .then((s) => { ultimo = s; return s; })
      .finally(() => { inVolo = null; });
  }
  return inVolo;
}

/** Stato della copia del catalogo, riletto a intervalli (più spesso mentre un aggiornamento è in corso). */
function useStatoSito() {
  const [stato, setStatoLocale] = useState<StatoSito | null>(ultimo);
  const [errore, setErrore] = useState<string | null>(null);

  const carica = useCallback(async () => {
    try {
      setStatoLocale(await leggiStato());
      setErrore(null);
    } catch (e) {
      setErrore(errorMessage(e));
    }
  }, []);

  const setStato = useCallback((f: (s: StatoSito | null) => StatoSito | null) => {
    setStatoLocale((s) => { const n = f(s); ultimo = n; return n; });
  }, []);

  const inCorso = stato ? aggiornamentoInCorso(stato) === 'in_corso' : false;
  useEffect(() => {
    void carica();
    const timer = setInterval(() => { if (document.visibilityState === 'visible') void carica(); }, inCorso ? 20_000 : 120_000);
    // dopo un salvataggio i trigger del database hanno già aggiornato la versione
    let attesa: ReturnType<typeof setTimeout> | undefined;
    const cambiato = () => { clearTimeout(attesa); attesa = setTimeout(() => void carica(), 800); };
    const focus = () => void carica();
    window.addEventListener('sm:catalogo-changed', cambiato);
    window.addEventListener('focus', focus);
    return () => {
      clearInterval(timer); clearTimeout(attesa);
      window.removeEventListener('sm:catalogo-changed', cambiato);
      window.removeEventListener('focus', focus);
    };
  }, [carica, inCorso]);

  return { stato, errore, carica, setStato };
}

/** Chi ha chiesto l'aggiornamento: un utente del pannello, o quello automatico della notte. */
const richiedente = (u: NonNullable<StatoSito['ultima']>) => (u.motivo === 'notte' ? t('Aggiornamento notturno') : u.da);

/** Riquadro della Dashboard: quando è stato aggiornato il sito, se ci sono modifiche da pubblicare, pulsante. */
export function SitoPubblico() {
  const { stato, errore, carica, setStato } = useStatoSito();
  const [invio, setInvio] = useState(false);
  const toast = useToast();

  async function aggiorna() {
    setInvio(true);
    try {
      const r = await aggiornaSito();
      setStato((s) => (s ? { ...s, ultima: r.richiesta } : s));
      catalogoCambiato();   // l'indicatore in alto passa a "Sito in aggiornamento"
      toast.success(t('Aggiornamento avviato'), t('Il sito si aggiorna da solo in 2–4 minuti.'));
    } catch (e) {
      toast.error(e);
      void carica();
    } finally {
      setInvio(false);
    }
  }

  const c = stato?.online.conteggi;
  const fase = stato ? aggiornamentoInCorso(stato) : null;

  return (
    <section className="card sito" id="sito" aria-labelledby="sito-titolo">
      <header className="card__head">
        <h2 id="sito-titolo"><Globe size={16} aria-hidden="true" />{t('Sito pubblico')}</h2>
        <a className="link-more" href="/" target="_blank" rel="noreferrer">{t('Vedi il sito')} <ExternalLink size={13} /></a>
      </header>
      <div className="card__body">
        {!stato && !errore && <Spinner label={t('Lettura dello stato del sito…')} />}
        {!stato && errore && (
          <div className="sito__stato sito__stato--warn" role="alert">
            <AlertTriangle size={17} aria-hidden="true" />
            <div><b>{t('Stato del sito non disponibile.')}</b> {errore}{' '}
              <button type="button" className="btn btn--sm btn--ghost" onClick={() => void carica()}>{t('Riprova')}</button></div>
          </div>
        )}
        {stato && (
          <>
            <p className="sito__online">
              {stato.online.creata
                ? <>{tx('Catalogo online del <b>{data}</b>', { data: formatDateTime(stato.online.creata) })}
                  {c && <span className="muted"> · {tp(c.prodotti, '{n} prodotto', '{n} prodotti')} · {tp(c.varianti, '{n} variante', '{n} varianti')} · {tp(c.veicoli, '{n} veicolo', '{n} veicoli')}</span>}</>
                : <>{t('Questa pubblicazione del sito non ha la copia del catalogo.')}</>}
            </p>

            {fase === 'in_corso' && stato.ultima && (
              <div className="sito__stato sito__stato--info" role="status">
                <Spinner size={16} label={t('Aggiornamento in corso')} />
                <div>{tx('<b>Aggiornamento in corso</b>, richiesto {quando} ({da}). Il sito si aggiorna da solo in 2–4 minuti: questa pagina se ne accorge.',
                  { quando: timeAgo(stato.ultima.richiesto_il), da: richiedente(stato.ultima) })}</div>
              </div>
            )}

            {fase === 'in_ritardo' && stato.ultima && (
              <div className="sito__stato sito__stato--warn" role="alert">
                <AlertTriangle size={17} aria-hidden="true" />
                <div>{tx("<b>L'aggiornamento del {data} non è ancora online.</b> La pubblicazione su Vercel potrebbe non essere riuscita: intanto il sito resta com'era. Puoi riprovare.",
                  { data: formatDateTime(stato.ultima.richiesto_il) })}</div>
              </div>
            )}

            {!fase && (stato.daPubblicare ? (
              <div className="sito__stato sito__stato--warn">
                <Clock size={17} aria-hidden="true" />
                <div><b>{t('Ci sono modifiche al catalogo non ancora sul sito.')}</b>
                  {' '}{stato.configurato ? t('Si pubblicano da sole stanotte, oppure subito con il pulsante.') : t('Il pulsante si attiva quando il sito è collegato a Vercel per gli aggiornamenti.')}</div>
              </div>
            ) : (
              <div className="sito__stato sito__stato--ok">
                <CheckCircle2 size={17} aria-hidden="true" />
                <div>{t('Il sito mostra tutte le modifiche del catalogo.')}</div>
              </div>
            ))}

            {stato.configurato && (stato.daPubblicare || fase === 'in_ritardo') && fase !== 'in_corso' && (
              <div className="sito__azioni">
                <button type="button" className="btn btn--primary" onClick={() => void aggiorna()} disabled={invio}>
                  {invio ? <Spinner size={16} label={t('Invio…')} /> : <RefreshCw size={16} aria-hidden="true" />}{t('Aggiorna il sito ora')}
                </button>
              </div>
            )}

            {stato.ultima && (
              <p className="sito__nota muted">
                {t('Ultimo aggiornamento richiesto: {data} · {chi}', {
                  data: formatDateTime(stato.ultima.richiesto_il),
                  chi: stato.ultima.motivo === 'notte' ? t('automatico (notte)') : stato.ultima.da
                })}
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}

/** Indicatore in alto: modifiche non ancora sul sito, o aggiornamento in corso. */
export function SitoPill() {
  const { stato } = useStatoSito();
  if (!stato) return null;
  const fase = aggiornamentoInCorso(stato);
  if (fase === 'in_corso') {
    return <Link to="/#sito" className="pill pill--req-in_progress sito-pill" title={t('Il sito si sta aggiornando')}><i />{t('Sito in aggiornamento')}</Link>;
  }
  if (!stato.daPubblicare && fase !== 'in_ritardo') return null;
  return <Link to="/#sito" className="pill pill--req-awaiting_reply sito-pill" title={t('Ci sono modifiche al catalogo non ancora sul sito')}><i />{t('Modifiche da pubblicare')}</Link>;
}
