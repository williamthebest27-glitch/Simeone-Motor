import { useCallback, useEffect, useState } from 'react';
import { UserPlus, KeyRound, ShieldCheck, Shield, UserX, UserCheck, Trash2, Copy, Users as UsersIcon } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { apiFetch } from '../../lib/api';
import { appConfig } from '../../lib/supabase';
import { errorMessage } from '../../lib/errors';
import { formatDateTime, initials, ROLE, timeAgo } from '../../lib/format';
import type { AdminRole, AdminUser } from '../../lib/types';
import { EmptyState, ErrorState, Field, Menu, PageHeader, PageLoader, Spinner } from '../../ui/kit';
import { Modal, useConfirm } from '../../ui/dialog';
import { useToast } from '../../ui/toast';
import { t, tx } from '../../lib/i18n';

export function Users() {
  const { admin, isOwner } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [link, setLink] = useState<{ email: string; url: string; invited: boolean } | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const r = await apiFetch<{ users: AdminUser[] }>('/api/admin/utenti');
      setUsers(r.users);
    } catch (e) { setError(errorMessage(e)); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function patch(u: AdminUser, body: Partial<{ role: AdminRole; active: boolean }>, msg: string) {
    try {
      await apiFetch('/api/admin/utenti', { method: 'PATCH', body: { user_id: u.user_id, ...body } });
      toast.success(msg);
      void load();
    } catch (e) { toast.error(t('Operazione non riuscita'), errorMessage(e)); }
  }

  async function resetLink(u: AdminUser) {
    try {
      const r = await apiFetch<{ sent: boolean; link: string | null }>('/api/admin/utenti', { method: 'POST', body: { action: 'reset-link', user_id: u.user_id } });
      if (r.sent) toast.success(t('Link inviato'), t('Email con il link per la password inviata a {email}.', { email: u.email }));
      else if (r.link) setLink({ email: u.email, url: r.link, invited: false });
    } catch (e) { toast.error(t('Link non generato'), errorMessage(e)); }
  }

  async function remove(u: AdminUser) {
    const ok = await confirm({
      title: t('Rimuovere l\'utente?'),
      text: tx('<b>{nome}</b> perderà definitivamente l\'accesso al pannello e il suo account verrà eliminato. Note e cronologia restano, senza autore. Per sospendere l\'accesso in modo reversibile usa <b>Disattiva</b>.', { nome: u.full_name || u.email }),
      confirmLabel: t('Rimuovi utente'), danger: true
    });
    if (!ok) return;
    try {
      await apiFetch('/api/admin/utenti', { method: 'DELETE', body: { user_id: u.user_id } });
      toast.success(t('Utente eliminato'));
      void load();
    } catch (e) { toast.error(t('Operazione non riuscita'), errorMessage(e)); }
  }

  if (error) return <ErrorState error={error} onRetry={load} />;
  if (!users) return <PageLoader />;

  return (
    <>
      <PageHeader
        title={t('Utenti autorizzati')}
        subtitle={isOwner ? t('Solo le persone in questo elenco possono accedere al pannello.') : t('Solo il titolare può invitare o modificare gli utenti.')}
        actions={isOwner && <button className="btn btn--primary" onClick={() => setInviteOpen(true)}><UserPlus size={16} />{t('Invita utente')}</button>}
      />
      {!users.length ? <EmptyState icon={<UsersIcon size={22} />} title={t('Nessun utente')} /> : (
        <div className="table-wrap">
          <table className="table table--cards">
            <thead><tr><th>{t('Utente')}</th><th>{t('Ruolo')}</th><th>{t('Stato')}</th><th className="hide-sm">{t('Ultimo accesso')}</th><th className="hide-md">{t('Aggiunto')}</th><th className="col-actions"><span className="sr">{t('Azioni')}</span></th></tr></thead>
            <tbody>
              {users.map((u) => {
                const self = u.user_id === admin?.user_id;
                return (
                  <tr key={u.user_id} className={u.active ? '' : 'is-off'}>
                    <td className="col-main">
                      <div className="cell-prod">
                        <span className="avatar">{initials(u.full_name, u.email)}</span>
                        <div><b className="block">{u.full_name || '—'}{self && <span className="tag tag--self">{t('tu')}</span>}</b><small className="muted">{u.email}</small></div>
                      </div>
                    </td>
                    <td className="col-inline"><span className={`role role--${u.role}`}>{u.role === 'owner' ? <ShieldCheck size={14} /> : <Shield size={14} />}{ROLE[u.role]}</span></td>
                    <td className="col-inline">{u.active ? (u.password_set ? <span className="avail avail--in_stock"><i />{t('Attivo')}</span> : <span className="avail avail--on_order"><i />{t('Invito in attesa')}</span>) : <span className="avail avail--unavailable"><i />{t('Disattivato')}</span>}</td>
                    <td className="hide-sm" title={formatDateTime(u.last_sign_in_at)}>{u.last_sign_in_at ? timeAgo(u.last_sign_in_at) : <span className="muted">{t('Mai')}</span>}</td>
                    <td className="hide-md muted">{formatDateTime(u.created_at)}</td>
                    <td className="col-actions">
                      {isOwner && !self && (
                        <Menu items={[
                          u.role === 'staff'
                            ? { label: t('Rendi titolare'), icon: <ShieldCheck size={15} />, onClick: () => void patch(u, { role: 'owner' }, t('Ruolo aggiornato: titolare')) }
                            : { label: t('Rendi staff'), icon: <Shield size={15} />, onClick: () => void patch(u, { role: 'staff' }, t('Ruolo aggiornato: staff')) },
                          { label: u.password_set ? t('Link per nuova password') : t('Nuovo link di invito'), icon: <KeyRound size={15} />, onClick: () => void resetLink(u) },
                          u.active
                            ? { label: t('Disattiva accesso'), icon: <UserX size={15} />, onClick: () => void patch(u, { active: false }, t('Accesso disattivato')) }
                            : { label: t('Riattiva accesso'), icon: <UserCheck size={15} />, onClick: () => void patch(u, { active: true }, t('Accesso riattivato')) },
                          'sep',
                          { label: t('Rimuovi utente'), icon: <Trash2 size={15} />, danger: true, onClick: () => void remove(u) }
                        ]} />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="card card--info">
        <div className="card__body small">
          {tx('<b>Ruoli.</b> Il <b>titolare</b> gestisce tutto, inclusi utenti ed eliminazione delle richieste. Lo <b>staff</b> gestisce catalogo, categorie e richieste.')}
        </div>
      </div>

      <InviteDialog open={inviteOpen} onClose={() => setInviteOpen(false)} onDone={(r) => { setInviteOpen(false); if (r) setLink(r); void load(); }} />
      <LinkDialog data={link} onClose={() => setLink(null)} />
    </>
  );
}

function InviteDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (link: { email: string; url: string; invited: boolean } | null) => void }) {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<AdminRole>('staff');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (open) { setEmail(''); setName(''); setRole('staff'); setError(null); } }, [open]);

  async function send() {
    setError(null);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError(t('Inserisci un indirizzo email valido.'));
    setBusy(true);
    try {
      const r = await apiFetch<{ sent: boolean; link: string | null }>('/api/admin/utenti', { method: 'POST', body: { action: 'invite', email: email.trim(), full_name: name.trim(), role } });
      if (r.sent) { toast.success(t('Invito inviato'), t('Email inviata a {email}.', { email: email.trim() })); onDone(null); }
      else onDone(r.link ? { email: email.trim(), url: r.link, invited: true } : null);
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} busy={busy} size="sm" title={t('Invita un utente')} description={t('Riceverà un link per impostare la sua password.')}
      footer={<>
        <button className="btn btn--ghost" onClick={onClose} disabled={busy}>{t('Annulla')}</button>
        <button className="btn btn--primary" onClick={send} disabled={busy}>{busy ? <Spinner size={15} /> : <UserPlus size={15} />}{t('Invita')}</button>
      </>}>
      <div className="stack">
        <Field label={t('Email')} htmlFor="i-email" required><input id="i-email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label={t('Nome e cognome')} htmlFor="i-name"><input id="i-name" className="input" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={t('Ruolo')} htmlFor="i-role">
          <select id="i-role" className="input select" value={role} onChange={(e) => setRole(e.target.value as AdminRole)}>
            <option value="staff">{t('Staff — catalogo e richieste')}</option>
            <option value="owner">{t('Titolare — accesso completo')}</option>
          </select>
        </Field>
        {!appConfig().email.clienti && <p className="field__hint">{t('Il servizio email non è ancora configurato: dopo l\'invito ti mostro il link da girare tu all\'utente.')}</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

function LinkDialog({ data, onClose }: { data: { email: string; url: string; invited: boolean } | null; onClose: () => void }) {
  const toast = useToast();
  return (
    <Modal open={!!data} onClose={onClose} size="md" title={data?.invited ? t('Utente invitato') : t('Link per la nuova password')}
      description={t('Invia questo link a {email} in modo privato (es. email o messaggio diretto).', { email: data?.email ?? '' })}
      footer={<button className="btn btn--primary" onClick={onClose}>{t('Chiudi')}</button>}>
      <div className="stack">
        <div className="copybox">
          <code>{data?.url}</code>
          <button className="btn btn--sm" onClick={async () => { try { await navigator.clipboard.writeText(data!.url); toast.success(t('Link copiato')); } catch { toast.error(t('Copia non riuscita')); } }}><Copy size={14} />{t('Copia')}</button>
        </div>
        <p className="field__hint">{t('Il link è personale, vale per un solo utilizzo e scade dopo un\'ora. Se scade, generane un altro dal menu dell\'utente.')}</p>
      </div>
    </Modal>
  );
}
