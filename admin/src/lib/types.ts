export type ProductStatus = 'draft' | 'published' | 'archived';
export type Availability = 'in_stock' | 'on_order' | 'unavailable';
export type RequestStatus = 'new' | 'in_progress' | 'quote_sent' | 'awaiting_reply' | 'closed' | 'cancelled';
export type AdminRole = 'owner' | 'staff';
export type Badge = 'new' | 'sale' | 'clearance' | null;

/** Lingue del sito: l'italiano sta nelle colonne, le altre in translations. */
export type Lang = 'it' | 'de' | 'fr' | 'en';
export type TransLang = Exclude<Lang, 'it'>;
/** { de: { name, description, … }, fr: {…}, en: {…} } — chiavi assenti = testo italiano. */
export type Translations = Partial<Record<TransLang, Record<string, unknown>>>;

export interface SpecField {
  key: string;
  label: string;
  /** etichetta nelle altre lingue */
  labels?: Partial<Record<TransLang, string>>;
  unit: string;
  type: 'text' | 'number';
  scope: 'product' | 'variant';
  filterable: boolean;
}

export type VehicleType = 'auto' | 'moto' | 'tutti';

export interface Category {
  id: string;
  parent_id: string | null;
  name: string;
  slug: string;
  description: string;
  image_path: string | null;
  sort_order: number;
  active: boolean;
  spec_fields: SpecField[];
  translations: Translations;
  /** per quale veicolo, nel catalogo del sito (scelta Auto / Moto) */
  vehicle_type: VehicleType;
  created_at: string;
  updated_at: string;
  product_count?: number;
  published_count?: number;
  child_count?: number;
}

export interface Product {
  id: string;
  category_id: string;
  name: string;
  slug: string;
  sku: string | null;
  brand: string;
  short_description: string;
  description: string;
  price: number | null;
  currency: 'CHF' | 'EUR';
  price_visible: boolean;
  availability: Availability;
  quantity: number | null;
  attributes: Record<string, string | number>;
  specs: { label: string; value: string }[];
  badge: Badge;
  seo_title: string;
  seo_description: string;
  status: ProductStatus;
  published_at: string | null;
  import_key: string | null;
  translations: Translations;
  created_at: string;
  updated_at: string;
}

export interface ProductOverview {
  id: string;
  name: string;
  slug: string;
  sku: string | null;
  brand: string;
  status: ProductStatus;
  availability: Availability;
  badge: Badge;
  currency: string;
  price: number | null;
  price_visible: boolean;
  quantity: number | null;
  category_id: string;
  category_name: string;
  category_slug: string;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  image_path: string | null;
  variant_count: number;
  price_min: number | null;
  price_max: number | null;
  display_price: number | null;
  /** listino di origine (products.source.supplier) */
  supplier: string | null;
}

export interface Variant {
  id: string;
  product_id: string;
  sku: string;
  label: string;
  attributes: Record<string, string | number>;
  price: number | null;
  cost_price: number | null;
  availability: Availability;
  quantity: number | null;
  active: boolean;
  sort_order: number;
  supplier_ref: string | null;
  translations: Translations;
}

export interface ProductImage {
  id: string;
  product_id: string;
  storage_path: string;
  alt: string;
  sort_order: number;
  is_primary: boolean;
  width: number | null;
  height: number | null;
  size_bytes: number | null;
  mime_type: string | null;
}

export interface RequestRow {
  id: string;
  number: string;
  customer_name: string;
  email: string;
  phone: string | null;
  message: string;
  status: RequestStatus;
  privacy_consent_at: string;
  source_url: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
  /** lingua del sito al momento dell'invio */
  locale: Lang;
  /** valuta mostrata al cliente e cambio EUR→CHF di quel giorno */
  display_currency: 'CHF' | 'EUR' | null;
  exchange_rate: number | null;
}

export interface RequestOverview {
  id: string;
  number: string;
  customer_name: string;
  email: string;
  phone: string | null;
  status: RequestStatus;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  items_count: number;
  total_quantity: number;
  items_summary: string;
}

export interface RequestItem {
  id: string;
  request_id: string;
  product_id: string | null;
  variant_id: string | null;
  product_name: string;
  sku: string | null;
  variant_label: string | null;
  unit_price: number | null;
  currency: string | null;
  price_visible: boolean | null;
  quantity: number;
  created_at: string;
  /** prezzo come l'ha visto il cliente (nella sua valuta) */
  display_price: number | null;
  display_currency: string | null;
}

export interface RequestNote {
  id: string;
  request_id: string;
  author_id: string | null;
  body: string;
  created_at: string;
}

export interface RequestEvent {
  id: number;
  request_id: string;
  type: string;
  actor_id: string | null;
  data: Record<string, unknown>;
  created_at: string;
}

export interface AdminUser {
  user_id: string;
  email: string;
  full_name: string;
  role: AdminRole;
  active: boolean;
  created_at: string;
  last_sign_in_at?: string | null;
  password_set?: boolean;
}

export interface Activity {
  id: number;
  actor_id: string | null;
  entity: 'product' | 'category' | 'request' | 'user';
  entity_id: string | null;
  action: string;
  summary: string;
  created_at: string;
}

export interface DashboardStats {
  products_total: number;
  products_published: number;
  products_draft: number;
  products_archived: number;
  products_unavailable: number;
  requests_total: number;
  requests_new: number;
  requests_open: number;
  requests_closed: number;
  requests_cancelled: number;
  requests_by_day: { day: string; count: number }[];
}

export interface PublicConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  email: { notifiche: boolean; clienti: boolean; mittente: string };
  antispam: { turnstile: boolean };
}
