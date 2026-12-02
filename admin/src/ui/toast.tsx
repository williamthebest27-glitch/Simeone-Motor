import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';
import { errorMessage } from '../lib/errors';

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

  const remove = useCallback((id: number) => setItems((l) => l.filter((t) => t.id !== id)), []);
  const push = useCallback((kind: Kind, title: string, text?: string) => {
    const id = ++seq.current;
    setItems((l) => [...l.slice(-3), { id, kind, title, text }]);
    setTimeout(() => remove(id), kind === 'error' ? 7000 : 3800);
  }, [remove]);

  const api = useMemo<ToastApi>(() => ({
    success: (t, x) => push('success', t, x),
    info: (t, x) => push('info', t, x),
    error: (e, x) => {
      if (typeof e === 'string') push('error', e, x);
      else push('error', 'Operazione non riuscita', errorMessage(e));
    }
  }), [push]);

  return (
    <Ctx.Provider value={api}>
      {children}
      <div className="toasts" role="region" aria-live="polite" aria-label="Notifiche">
        {items.map((t) => (
          <div key={t.id} className={`toast toast--${t.kind}`} role={t.kind === 'error' ? 'alert' : 'status'}>
            <span className="toast__ico" aria-hidden="true">
              {t.kind === 'success' ? <CheckCircle2 size={18} /> : t.kind === 'error' ? <AlertTriangle size={18} /> : <Info size={18} />}
            </span>
            <div className="toast__body">
              <b>{t.title}</b>
              {t.text && <span>{t.text}</span>}
            </div>
            <button className="toast__x" onClick={() => remove(t.id)} aria-label="Chiudi notifica"><X size={15} /></button>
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
