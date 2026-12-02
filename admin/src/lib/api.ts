import { sb } from './supabase';

/** Chiamata alle funzioni server /api/admin/* con il token dell'utente. */
export async function apiFetch<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const { data } = await sb().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Sessione scaduta: accedi di nuovo.');
  const res = await fetch(path, {
    method: opts.method || 'GET',
    headers: {
      authorization: `Bearer ${token}`,
      ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {})
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error || `Errore HTTP ${res.status}`);
  return body as T;
}
