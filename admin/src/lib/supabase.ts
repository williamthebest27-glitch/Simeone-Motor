import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { PublicConfig } from './types';

let client: SupabaseClient | null = null;
let config: PublicConfig | null = null;

/** Legge la configurazione pubblica dal server e crea il client Supabase. */
export async function initSupabase(): Promise<PublicConfig> {
  const res = await fetch('/api/config', { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`Configurazione non disponibile (HTTP ${res.status})`);
  const cfg = (await res.json()) as PublicConfig;
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) {
    throw new Error('Supabase non è configurato: imposta SUPABASE_URL e SUPABASE_ANON_KEY nelle variabili d\'ambiente.');
  }
  config = cfg;
  client = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'sm-admin-auth' }
  });
  return cfg;
}

export function sb(): SupabaseClient {
  if (!client) throw new Error('Supabase non inizializzato');
  return client;
}

export function appConfig(): PublicConfig {
  if (!config) throw new Error('Configurazione non caricata');
  return config;
}

export function imageUrl(bucket: 'product-images' | 'category-images', path: string | null | undefined): string | null {
  if (!path || !config) return null;
  return `${config.supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/public/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`;
}
