import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, LogOut, MailCheck, ShieldAlert } from 'lucide-react';
import { sb } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { errorMessage } from '../lib/errors';
import { Field, PageLoader, Spinner } from '../ui/kit';

function Logo() {
  return (
    <div className="auth__logo">
      <svg width="30" height="30" viewBox="0 0 26 26" fill="none" aria-hidden="true">
        <circle cx="13" cy="13" r="11.5" stroke="rgba(255,255,255,.85)" strokeWidth="1.6" />
        <circle cx="13" cy="13" r="4" fill="#e10600" />
      </svg>
      <span>IMPERIAL <b>Performance</b></span>
    </div>
  );
}

function AuthCard({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <main className="auth">
      <div className="auth__glow" aria-hidden="true" />
      <div className="auth__card">
        <Logo />
        <h1>{title}</h1>
        {subtitle && <p className="auth__sub">{subtitle}</p>}
        {children}
      </div>
      <p className="auth__foot">Pannello riservato · <a href="/">torna al sito</a></p>
    </main>
  );
}

function PasswordInput({ id, value, onChange, autoComplete, invalid }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string; invalid?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div className="input-wrap">
      <input id={id} className="input" type={show ? 'text' : 'password'} value={value} autoComplete={autoComplete}
        onChange={(e) => onChange(e.target.value)} aria-invalid={invalid || undefined} required />
      <button type="button" className="input-wrap__btn" onClick={() => setShow((s) => !s)} aria-label={show ? 'Nascondi password' : 'Mostra password'}>
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

export function Login() {
  const { session, loading, notAuthorized } = useAuth();
  const loc = useLocation() as { state?: { from?: string } };
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (loading) return <PageLoader />;
  if (session && !notAuthorized) return <Navigate to={loc.state?.from || '/'} replace />;
  if (session && notAuthorized) return <NotAuthorized />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setError('Inserisci un indirizzo email valido.');
    if (!password) return setError('Inserisci la password.');
    setBusy(true);
    const { error: err } = await sb().auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (err) return setError(errorMessage(err));
    nav(loc.state?.from || '/', { replace: true });
  }

  return (
    <AuthCard title="Accedi al pannello" subtitle="Gestisci catalogo e richieste d'acquisto.">
      <form className="auth__form" onSubmit={submit} noValidate>
        <Field label="Email" htmlFor="email">
          <input id="email" className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </Field>
        <Field label="Password" htmlFor="password">
          <PasswordInput id="password" value={password} onChange={setPassword} autoComplete="current-password" />
        </Field>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn btn--primary btn--block" disabled={busy}>{busy ? <Spinner size={16} /> : null}Accedi</button>
        <Link className="auth__link" to="/password-dimenticata">Password dimenticata?</Link>
      </form>
    </AuthCard>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setError('Inserisci un indirizzo email valido.');
    setBusy(true);
    const { error: err } = await sb().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${location.origin}/admin/imposta-password`
    });
    setBusy(false);
    if (err) return setError(errorMessage(err));
    setSent(true);
  }

  if (sent) {
    return (
      <AuthCard title="Controlla la posta" subtitle={<>Se <b>{email}</b> corrisponde a un utente del pannello, riceverai un link per impostare una nuova password.</>}>
        <div className="auth__icon"><MailCheck size={28} /></div>
        <p className="auth__hint">Non arriva? Controlla lo spam, oppure chiedi al titolare di generarti un link dalla sezione Utenti.</p>
        <Link className="btn btn--block" to="/login"><ArrowLeft size={16} />Torna all'accesso</Link>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Recupera la password" subtitle="Ti inviamo un link per sceglierne una nuova.">
      <form className="auth__form" onSubmit={submit} noValidate>
        <Field label="Email" htmlFor="email">
          <input id="email" className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </Field>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn btn--primary btn--block" disabled={busy}>{busy ? <Spinner size={16} /> : null}Invia link</button>
        <Link className="auth__link" to="/login">Torna all'accesso</Link>
      </form>
    </AuthCard>
  );
}

/** Pagina di arrivo dai link di invito e di recupero password. */
export function SetPassword() {
  const { session, loading } = useAuth();
  const nav = useNavigate();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);

  useEffect(() => {
    // errori restituiti da Supabase nell'URL (link scaduto o già usato)
    const hash = new URLSearchParams(location.hash.slice(1));
    const q = new URLSearchParams(location.search);
    const desc = hash.get('error_description') || q.get('error_description');
    if (desc) setLinkError(/expired|invalid/i.test(desc) ? 'Il link è scaduto o è già stato usato. Richiedine uno nuovo.' : desc.replace(/\+/g, ' '));
  }, []);

  if (loading) return <PageLoader />;
  if (linkError || !session) {
    return (
      <AuthCard title="Link non valido" subtitle={linkError || 'Apri il link ricevuto per impostare la password, oppure richiedine uno nuovo.'}>
        <Link className="btn btn--primary btn--block" to="/password-dimenticata">Richiedi un nuovo link</Link>
        <Link className="auth__link" to="/login">Torna all'accesso</Link>
      </AuthCard>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (pw.length < 10 || !/[a-zA-Z]/.test(pw) || !/\d/.test(pw)) return setError('Usa almeno 10 caratteri, con lettere e numeri.');
    if (pw !== pw2) return setError('Le due password non coincidono.');
    setBusy(true);
    const { error: err } = await sb().auth.updateUser({ password: pw });
    setBusy(false);
    if (err) return setError(errorMessage(err));
    history.replaceState(null, '', location.pathname);
    nav('/', { replace: true });
  }

  return (
    <AuthCard title="Imposta la password" subtitle={<>Account: <b>{session.user.email}</b></>}>
      <form className="auth__form" onSubmit={submit} noValidate>
        <Field label="Nuova password" htmlFor="pw" hint="Almeno 10 caratteri, con lettere e numeri.">
          <PasswordInput id="pw" value={pw} onChange={setPw} autoComplete="new-password" />
        </Field>
        <Field label="Ripeti la password" htmlFor="pw2">
          <PasswordInput id="pw2" value={pw2} onChange={setPw2} autoComplete="new-password" />
        </Field>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn btn--primary btn--block" disabled={busy}>{busy ? <Spinner size={16} /> : null}Salva e accedi</button>
      </form>
    </AuthCard>
  );
}

export function NotAuthorized() {
  const { session, signOut } = useAuth();
  return (
    <AuthCard title="Accesso non autorizzato" subtitle={<>L'account <b>{session?.user.email}</b> non è abilitato al pannello, oppure è stato disattivato.</>}>
      <div className="auth__icon auth__icon--warn"><ShieldAlert size={28} /></div>
      <p className="auth__hint">Chiedi al titolare di invitarti dalla sezione Utenti.</p>
      <button className="btn btn--block" onClick={() => void signOut()}><LogOut size={16} />Esci</button>
    </AuthCard>
  );
}
