import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Globe, RefreshCw, CheckCircle2, AlertTriangle, ExternalLink, Clock } from 'lucide-react';
import { aggiornaSito, aggiornamentoInCorso, catalogoCambiato, statoSito, type StatoSito } from '../lib/sito';
import { errorMessage } from '../lib/errors';
import { formatDateTime, timeAgo } from '../lib/format';
import { Spinner } from './kit';
import { useToast } from './toast';

/** Stato della copia del catalogo, riletto a intervalli (più spesso mentre un aggiornamento è in corso). */
function useStatoSito() {
  const [stato, setStato] = useState<StatoSito | null>(null);
  const [errore, setErrore] = useState<string | null>(null);

  const carica = useCallback(async () => {
    try {
      setStato(await statoSito());
      setErrore(null);
    } catch (e) {
      setErrore(errorMessage(e));
    }
  }, []);

  const inCorso = stato ? aggiornamentoInCorso(stato) === 'in_corso' : false;
  useEffect(() => {
    void carica();
    const t = setInterval(() => { if (document.visibilityState === 'visible') void carica(); }, inCorso ? 20_000 : 120_000);
    // dopo un salvataggio i trigger del database hanno già aggiornato la versione
    let attesa: ReturnType<typeof setTimeout> | undefined;
    const cambiato = () => { clearTimeout(attesa); attesa = setTimeout(() => void carica(), 800); };
    const focus = () => void carica();
    window.addEventListener('sm:catalogo-changed', cambiato);
    window.addEventListener('focus', focus);
    return () => {
      clearInterval(t); clearTimeout(attesa);
      window.removeEventListener('sm:catalogo-changed', cambiato);
      window.removeEventListener('focus', focus);
    };
  }, [carica, inCorso]);

  return { stato, errore, carica, setStato };
}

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
      toast.success('Aggiornamento avviato', 'Il sito si aggiorna da solo in 2–4 minuti.');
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
        <h2 id="sito-titolo"><Globe size={16} aria-hidden="true" />Sito pubblico</h2>
        <a className="link-more" href="/" target="_blank" rel="noreferrer">Vedi il sito <ExternalLink size={13} /></a>
      </header>
      <div className="card__body">
        {!stato && !errore && <Spinner label="Lettura dello stato del sito…" />}
        {!stato && errore && (
          <div className="sito__stato sito__stato--warn" role="alert">
            <AlertTriangle size={17} aria-hidden="true" />
            <div><b>Stato del sito non disponibile.</b> {errore}{' '}
              <button type="button" className="btn btn--sm btn--ghost" onClick={() => void carica()}>Riprova</button></div>
          </div>
        )}
        {stato && (
          <>
            <p className="sito__online">
              {stato.online.creata
                ? <>Catalogo online del <b>{formatDateTime(stato.online.creata)}</b>
                  {c && <span className="muted"> · {c.prodotti.toLocaleString('it-CH')} prodotti · {c.varianti.toLocaleString('it-CH')} varianti · {c.veicoli.toLocaleString('it-CH')} veicoli</span>}</>
                : <>Questa pubblicazione del sito non ha la copia del catalogo.</>}
            </p>

            {fase === 'in_corso' && stato.ultima && (
              <div className="sito__stato sito__stato--info" role="status">
                <Spinner size={16} label="Aggiornamento in corso" />
                <div><b>Aggiornamento in corso</b>, richiesto {timeAgo(stato.ultima.richiesto_il)} ({stato.ultima.da}).
                  {' '}Il sito si aggiorna da solo in 2–4 minuti: questa pagina se ne accorge.</div>
              </div>
            )}

            {fase === 'in_ritardo' && stato.ultima && (
              <div className="sito__stato sito__stato--warn" role="alert">
                <AlertTriangle size={17} aria-hidden="true" />
                <div><b>L'aggiornamento del {formatDateTime(stato.ultima.richiesto_il)} non è ancora online.</b>
                  {' '}La pubblicazione su Vercel potrebbe non essere riuscita: intanto il sito resta com'era. Puoi riprovare.</div>
              </div>
            )}

            {!fase && (stato.daPubblicare ? (
              <div className="sito__stato sito__stato--warn">
                <Clock size={17} aria-hidden="true" />
                <div><b>Ci sono modifiche al catalogo non ancora sul sito.</b>
                  {' '}{stato.configurato ? 'Si pubblicano da sole stanotte, oppure subito con il pulsante.' : 'Il pulsante si attiva quando il sito è collegato a Vercel per gli aggiornamenti.'}</div>
              </div>
            ) : (
              <div className="sito__stato sito__stato--ok">
                <CheckCircle2 size={17} aria-hidden="true" />
                <div>Il sito mostra tutte le modifiche del catalogo.</div>
              </div>
            ))}

            {stato.configurato && (stato.daPubblicare || fase === 'in_ritardo') && fase !== 'in_corso' && (
              <div className="sito__azioni">
                <button type="button" className="btn btn--primary" onClick={() => void aggiorna()} disabled={invio}>
                  {invio ? <Spinner size={16} label="Invio…" /> : <RefreshCw size={16} aria-hidden="true" />}Aggiorna il sito ora
                </button>
              </div>
            )}

            {stato.ultima && (
              <p className="sito__nota muted">
                Ultimo aggiornamento richiesto: {formatDateTime(stato.ultima.richiesto_il)} · {stato.ultima.motivo === 'notte' ? 'automatico (notte)' : stato.ultima.da}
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
    return <Link to="/#sito" className="pill pill--req-in_progress sito-pill" title="Il sito si sta aggiornando"><i />Sito in aggiornamento</Link>;
  }
  if (!stato.daPubblicare && fase !== 'in_ritardo') return null;
  return <Link to="/#sito" className="pill pill--req-awaiting_reply sito-pill" title="Ci sono modifiche al catalogo non ancora sul sito"><i />Modifiche da pubblicare</Link>;
}
