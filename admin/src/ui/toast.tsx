import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';
import { errorMessage, serverMessage } from '../lib/errors';
import { t } from '../lib/i18n';

type Kind = 'success' | 'error' | 'info';
interface Toast { id: number; kind: Kind; title: string; text?: string }
interface ToastApi {
  success: (title: string, text?: string) => void;
  error: (titleOrError: unknown, text?: string) => void;
  info: (title: string, text?: string) => void;
}

const Ctx = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const seq = useRef(0);

  const remove = useCallback((id: number) => setItems((l) => l.filter((x) => x.id !== id)), []);
  const push = useCallback((kind: Kind, title: string, text?: string) => {
    const id = ++seq.current;
    // un testo italiano del dizionario arrivato senza t() (es. SUL_SITO) si traduce qui
    setItems((l) => [...l.slice(-3), { id, kind, title: serverMessage(title), text: text && serverMessage(text) }]);
    setTimeout(() => remove(id), kind === 'error' ? 7000 : 3800);
  }, [remove]);

  const api = useMemo<ToastApi>(() => ({
    success: (title, x) => push('success', title, x),
    info: (title, x) => push('info', title, x),
    error: (e, x) => {
      if (typeof e === 'string') push('error', e, x);
      else push('error', t('Operazione non riuscita'), errorMessage(e));
    }
  }), [push]);

  return (
    <Ctx.Provider value={api}>
      {children}
      <div className="toasts" role="region" aria-live="polite" aria-label={t('Notifiche')}>
        {items.map((n) => (
          <div key={n.id} className={`toast toast--${n.kind}`} role={n.kind === 'error' ? 'alert' : 'status'}>
            <span className="toast__ico" aria-hidden="true">
              {n.kind === 'success' ? <CheckCircle2 size={18} /> : n.kind === 'error' ? <AlertTriangle size={18} /> : <Info size={18} />}
            </span>
            <div className="toast__body">
              <b>{n.title}</b>
              {n.text && <span>{n.text}</span>}
            </div>
            <button className="toast__x" onClick={() => remove(n.id)} aria-label={t('Chiudi notifica')}><X size={15} /></button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast(): ToastApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useToast fuori da ToastProvider');
  return v;
}
