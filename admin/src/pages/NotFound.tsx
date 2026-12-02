import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { EmptyState } from '../ui/kit';

export function NotFound() {
  return (
    <EmptyState
      icon={<Compass size={26} />}
      title="Pagina non trovata"
      text="L'indirizzo non corrisponde a nessuna sezione del pannello."
      action={<Link className="btn btn--primary" to="/">Torna alla dashboard</Link>}
    />
  );
}
