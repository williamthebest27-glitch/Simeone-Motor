import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';
import { t } from '../lib/i18n';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** impedisce la chiusura (es. durante un salvataggio) */
  busy?: boolean;
}

export function Modal({ open, onClose, title, description, children, footer, size = 'md', busy }: ModalProps) {
  const card = useRef<HTMLDivElement>(null);
  const last = useRef<Element | null>(null);

  useEffect(() => {
    if (!open) return;
    last.current = document.activeElement;
    const timer = setTimeout(() => {
      const el = card.current?.querySelector<HTMLElement>('[data-autofocus], input:not([type=hidden]), select, textarea, button:not(.modal__x)');
      (el || card.current)?.focus();
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) { e.stopPropagation(); onClose(); }
      if (e.key === 'Tab' && card.current) {
        const f = Array.from(card.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'))
          .filter((el) => el.offsetParent !== null);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener('keydown', onKey, true);
    document.documentElement.classList.add('no-scroll');
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', onKey, true);
      document.documentElement.classList.remove('no-scroll');
      (last.current as HTMLElement | null)?.focus?.();
    };
  }, [open, busy, onClose]);

  if (!open) return null;
  return createPortal(
    <div className="modal" role="presentation">
      <div className="modal__scrim" onClick={() => !busy && onClose()} />
      <div className={`modal__card modal__card--${size}`} role="dialog" aria-modal="true" aria-labelledby="modal-title" ref={card} tabIndex={-1}>
        <header className="modal__head">
          <div>
            <h2 id="modal-title">{title}</h2>
            {description && <p>{description}</p>}
          </div>
          <button className="icon-btn modal__x" onClick={onClose} disabled={busy} aria-label={t('Chiudi')}><X size={18} /></button>
        </header>
        {children && <div className="modal__body">{children}</div>}
        {footer && <footer className="modal__foot">{footer}</footer>}
      </div>
    </div>,
    document.body
  );
}

/* ---------- conferma delle operazioni irreversibili ---------- */
interface ConfirmOpts {
  title: string;
  text?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
}
type ConfirmFn = (o: ConfirmOpts) => Promise<boolean>;
const ConfirmCtx = createContext<ConfirmFn | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const confirm = useCallback<ConfirmFn>((o) => new Promise((resolve) => setState({ ...o, resolve })), []);
  const close = (v: boolean) => { state?.resolve(v); setState(null); };

  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      <Modal
        open={!!state}
        onClose={() => close(false)}
        title={state?.title || ''}
        size="sm"
        footer={<>
          <button className="btn btn--ghost" onClick={() => close(false)}>{t('Annulla')}</button>
          <button className={`btn ${state?.danger ? 'btn--danger' : 'btn--primary'}`} onClick={() => close(true)} data-autofocus>
            {state?.confirmLabel || t('Conferma')}
          </button>
        </>}
      >
        {state?.text && (
          <div className="confirm">
            {state.danger && <span className="confirm__ico"><AlertTriangle size={20} /></span>}
            <div>{state.text}</div>
          </div>
        )}
      </Modal>
    </ConfirmCtx.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const v = useContext(ConfirmCtx);
  if (!v) throw new Error('useConfirm fuori da ConfirmProvider');
  return v;
}
