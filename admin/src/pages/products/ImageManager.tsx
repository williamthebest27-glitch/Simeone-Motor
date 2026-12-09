import { useRef, useState, type DragEvent } from 'react';
import { ImagePlus, Star, Trash2, ChevronLeft, ChevronRight, GripVertical } from 'lucide-react';
import { formatBytes } from '../../lib/format';
import { validateImage } from './productOps';
import { useToast } from '../../ui/toast';
import { t } from '../../lib/i18n';

export interface ImageDraft {
  key: string;
  id?: string;
  storage_path?: string;
  url: string;          // anteprima (URL pubblico o blob locale)
  file?: File;          // nuova immagine da caricare al salvataggio
  alt: string;
  size?: number | null;
}

export function ImageManager({ images, onChange, productName }: { images: ImageDraft[]; onChange: (next: ImageDraft[]) => void; productName: string }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [dragKey, setDragKey] = useState<string | null>(null);

  function addFiles(list: FileList | File[]) {
    const files = Array.from(list);
    const ok: ImageDraft[] = [];
    for (const f of files) {
      const err = validateImage(f);
      if (err) { toast.error(err); continue; }
      ok.push({ key: crypto.randomUUID(), url: URL.createObjectURL(f), file: f, alt: '', size: f.size });
    }
    if (images.length + ok.length > 20) { toast.error(t('Massimo 20 immagini per prodotto.')); return; }
    if (ok.length) onChange([...images, ...ok]);
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= images.length) return;
    const next = images.slice();
    const [it] = next.splice(from, 1);
    next.splice(to, 0, it);
    onChange(next);
  }

  function onDropZone(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
  }

  return (
    <div className="imgman">
      {images.length > 0 && (
        <ul className="imgman__grid" aria-label={t('Immagini del prodotto (la prima è la principale)')}>
          {images.map((im, i) => (
            <li key={im.key}
              className={`imgman__item${i === 0 ? ' is-primary' : ''}${dragKey === im.key ? ' is-drag' : ''}`}
              draggable
              onDragStart={(e) => { setDragKey(im.key); e.dataTransfer.effectAllowed = 'move'; }}
              onDragEnd={() => setDragKey(null)}
              onDragOver={(e) => { if (dragKey) e.preventDefault(); }}
              onDrop={(e) => {
                e.preventDefault(); e.stopPropagation();
                if (!dragKey) return;
                const from = images.findIndex((x) => x.key === dragKey);
                if (from > -1) move(from, i);
                setDragKey(null);
              }}>
              <div className="imgman__img">
                <img src={im.url} alt={im.alt || productName} />
                <span className="imgman__grip" aria-hidden="true"><GripVertical size={14} /></span>
                {i === 0 ? <span className="imgman__flag">{t('Principale')}</span> : im.file ? <span className="imgman__flag imgman__flag--new">{t('Nuova')}</span> : null}
              </div>
              <input className="input input--sm" placeholder={t('Testo alternativo (per accessibilità e SEO)')} value={im.alt} maxLength={200}
                onChange={(e) => onChange(images.map((x) => x.key === im.key ? { ...x, alt: e.target.value } : x))} aria-label={t('Testo alternativo immagine {n}', { n: i + 1 })} />
              <div className="imgman__bar">
                <button type="button" className="icon-btn icon-btn--sm" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={t('Sposta a sinistra')}><ChevronLeft size={15} /></button>
                <button type="button" className="icon-btn icon-btn--sm" onClick={() => move(i, i + 1)} disabled={i === images.length - 1} aria-label={t('Sposta a destra')}><ChevronRight size={15} /></button>
                <button type="button" className="icon-btn icon-btn--sm" onClick={() => move(i, 0)} disabled={i === 0} aria-label={t('Imposta come principale')} title={t('Imposta come principale')}><Star size={15} /></button>
                <span className="imgman__size">{formatBytes(im.size)}</span>
                <button type="button" className="icon-btn icon-btn--sm icon-btn--danger" onClick={() => onChange(images.filter((x) => x.key !== im.key))} aria-label={t('Rimuovi immagine')}><Trash2 size={15} /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className={`dropzone${over ? ' is-over' : ''}`}
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); if (!dragKey) setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={onDropZone}>
        <ImagePlus size={22} />
        <b>{t('Trascina qui le immagini o clicca per sceglierle')}</b>
        <span>{t('JPG, PNG, WebP o AVIF · vengono ridimensionate e compresse automaticamente · max 20 immagini')}</span>
      </button>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden
        onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ''; }} />
    </div>
  );
}
