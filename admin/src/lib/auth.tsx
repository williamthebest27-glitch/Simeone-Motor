import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { sb } from './supabase';
import type { AdminUser } from './types';

interface AuthState {
  loading: boolean;
  session: Session | null;
  admin: AdminUser | null;
  /** utente autenticato ma non presente (o disattivato) tra gli admin */
  notAuthorized: boolean;
  isOwner: boolean;
  refreshAdmin: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [notAuthorized, setNotAuthorized] = useState(false);

  const loadAdmin = useCallback(async (s: Session | null) => {
    if (!s) { setAdmin(null); setNotAuthorized(false); return; }
    const { data, error } = await sb()
      .from('admin_users')
      .select('user_id, email, full_name, role, active, created_at')
      .eq('user_id', s.user.id)
      .maybeSingle();
    if (error || !data || !data.active) {
      setAdmin(null);
      setNotAuthorized(true);
    } else {
      setAdmin(data as AdminUser);
      setNotAuthorized(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    sb().auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      setSession(data.session);
      await loadAdmin(data.session);
      if (alive) setLoading(false);
    });
    const { data: sub } = sb().auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'SIGNED_OUT') { setAdmin(null); setNotAuthorized(false); return; }
      if (event === 'SIGNED_IN' || event === 'USER_UPDATED' || event === 'PASSWORD_RECOVERY') {
        // fuori dal callback: evita blocchi del client durante l'evento
        setTimeout(() => { void loadAdmin(s); }, 0);
      }
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, [loadAdmin]);

  const value = useMemo<AuthState>(() => ({
    loading,
    session,
    admin,
    notAuthorized,
    isOwner: admin?.role === 'owner',
    refreshAdmin: () => loadAdmin(session),
    signOut: async () => {
      // dati della Dashboard ricordati in questa scheda (pages/Dashboard.tsx)
      try { sessionStorage.removeItem('sm:dashboard'); } catch { /* storage bloccato */ }
      await sb().auth.signOut();
    }
  }), [loading, session, admin, notAuthorized, loadAdmin]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth fuori da AuthProvider');
  return v;
}
