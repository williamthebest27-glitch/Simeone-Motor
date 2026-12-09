import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { EmptyState } from '../ui/kit';
import { t } from '../lib/i18n';

export function NotFound() {
  return (
    <EmptyState
      icon={<Compass size={26} />}
      title={t('Pagina non trovata')}
      text={t("L'indirizzo non corrisponde a nessuna sezione del pannello.")}
      action={<Link className="btn btn--primary" to="/">{t('Torna alla dashboard')}</Link>}
    />
  );
}
