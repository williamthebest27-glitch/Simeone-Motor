import { createBrowserRouter, Navigate, Outlet, RouterProvider, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { ToastProvider } from './ui/toast';
import { ConfirmProvider } from './ui/dialog';
import { PageLoader } from './ui/kit';
import { AppShell } from './layout/AppShell';
import { Login, ForgotPassword, SetPassword, NotAuthorized } from './pages/Auth';
import { Dashboard } from './pages/Dashboard';
import { ProductList } from './pages/products/ProductList';
import { ProductEditor } from './pages/products/ProductEditor';
import { Categories } from './pages/categories/Categories';
import { RequestList } from './pages/requests/RequestList';
import { RequestDetail } from './pages/requests/RequestDetail';
import { Users } from './pages/users/Users';
import { NotFound } from './pages/NotFound';
import { ClientList } from './pages/clients/ClientList';
import { ClientDetail } from './pages/clients/ClientDetail';
import { InvoiceList } from './pages/invoices/InvoiceList';
import { InvoiceEditor } from './pages/invoices/InvoiceEditor';
import { InvoicePrint } from './pages/invoices/InvoicePrint';
import { PaymentList } from './pages/payments/PaymentList';
import { Calendar } from './pages/calendar/Calendar';
import { ReturnList } from './pages/returns/ReturnList';
import { ReturnEditor } from './pages/returns/ReturnEditor';
import './gestionale.css';

/** `bare`: pagina protetta senza la cornice del pannello (stampa delle fatture). */
function Protected({ bare = false }: { bare?: boolean }) {
  const { loading, session, notAuthorized, admin } = useAuth();
  const loc = useLocation();
  if (loading) return <PageLoader />;
  if (!session) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />;
  if (notAuthorized) return <NotAuthorized />;
  if (!admin) return <PageLoader />;
  return bare ? <Outlet /> : <AppShell><Outlet /></AppShell>;
}

function Providers() {
  return (
    <AuthProvider>
      <ToastProvider>
        <ConfirmProvider>
          <Outlet />
        </ConfirmProvider>
      </ToastProvider>
    </AuthProvider>
  );
}

const router = createBrowserRouter([
  {
    element: <Providers />,
    children: [
      { path: '/login', element: <Login /> },
      { path: '/password-dimenticata', element: <ForgotPassword /> },
      { path: '/imposta-password', element: <SetPassword /> },
      {
        element: <Protected />,
        children: [
          { index: true, element: <Dashboard /> },
          { path: 'prodotti', element: <ProductList /> },
          { path: 'prodotti/nuovo', element: <ProductEditor /> },
          { path: 'prodotti/:id', element: <ProductEditor /> },
          { path: 'categorie', element: <Categories /> },
          { path: 'richieste', element: <RequestList /> },
          { path: 'richieste/:id', element: <RequestDetail /> },
          { path: 'utenti', element: <Users /> },
          { path: 'fatture', element: <InvoiceList /> },
          { path: 'fatture/nuova', element: <InvoiceEditor /> },
          { path: 'fatture/:id', element: <InvoiceEditor /> },
          { path: 'pagamenti', element: <PaymentList /> },
          { path: 'clienti', element: <ClientList /> },
          { path: 'clienti/:id', element: <ClientDetail /> },
          { path: 'resi', element: <ReturnList /> },
          { path: 'resi/nuovo', element: <ReturnEditor /> },
          { path: 'resi/:id', element: <ReturnEditor /> },
          { path: 'calendario', element: <Calendar /> },
          { path: '*', element: <NotFound /> }
        ]
      },
      {
        element: <Protected bare />,
        children: [
          { path: 'fatture/:id/stampa', element: <InvoicePrint /> }
        ]
      }
    ]
  }
], { basename: '/admin' });

export function App() {
  return <RouterProvider router={router} />;
}
