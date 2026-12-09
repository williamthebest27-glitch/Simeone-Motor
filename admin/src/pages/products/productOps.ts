import { sb } from '../../lib/supabase';
import { t } from '../../lib/i18n';

/** Elimina prodotti con le loro immagini nello storage (varianti e righe immagine vanno in cascata). */
export async function deleteProducts(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const { data: imgs, error } = await sb().from('product_images').select('storage_path').in('product_id', ids);
  if (error) throw error;
  const { error: delErr } = await sb().from('products').delete().in('id', ids);
  if (delErr) throw delErr;
  const paths = (imgs || []).map((i: { storage_path: string }) => i.storage_path);
  // file orfani: se la rimozione dallo storage fallisce il prodotto è comunque eliminato
  for (let i = 0; i < paths.length; i += 100) {
    await sb().storage.from('product-images').remove(paths.slice(i, i + 100));
  }
}

const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function validateImage(file: File): string | null {
  if (!ACCEPTED.includes(file.type)) return t('{file}: formato non supportato (usa JPG, PNG, WebP o AVIF).', { file: file.name });
  if (file.size > 20 * 1024 * 1024) return t('{file}: file troppo grande (massimo 20 MB prima della compressione).', { file: file.name });
  return null;
}

/**
 * Ridimensiona nel browser (lato lungo max 1600 px) e converte in WebP,
 * così le pagine del sito restano leggere. Mantiene la trasparenza.
 */
export async function prepareImage(file: File): Promise<{ blob: Blob; width: number; height: number; type: string }> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error(t('{file}: immagine non leggibile.', { file: file.name }));
  const max = 1600;
  const ow = bitmap.width, oh = bitmap.height;
  const scale = Math.min(1, max / Math.max(ow, oh));
  const w = Math.round(bitmap.width * scale), h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/webp', 0.85));
  if (blob && blob.type === 'image/webp' && blob.size <= MAX_IMAGE_BYTES) return { blob, width: w, height: h, type: 'image/webp' };
  if (file.size <= MAX_IMAGE_BYTES) return { blob: file, width: ow, height: oh, type: file.type };
  throw new Error(t('{file}: anche dopo la compressione supera i 5 MB.', { file: file.name }));
}
