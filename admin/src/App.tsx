import type { ComponentType } from 'react';
import { createBrowserRouter, Navigate, Outlet, RouterProvider, useLocation } from 'react-router-dom';
import { useUiLang } from './lib/i18n';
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

/* Cambio di lingua (interruttore IT / DE): le pagine si ridisegnano nella nuova
   lingua senza perdere quello che si sta scrivendo. Gli elementi delle rotte
   sono fissi, quindi ogni pagina passa da Page, che segue la lingua e crea di
   nuovo l'elemento della pagina (stesso componente: lo stato resta). */
function Page({ c: C }: { c: ComponentType }) {
  useUiLang();
  return <C />;
}
const page = (C: ComponentType) => <Page c={C} />;

/** `bare`: pagina protetta senza la cornice del pannello (stampa delle fatture). */
function Protected({ bare = false }: { bare?: boolean }) {
  useUiLang();
  const { loading, session, notAuthorized, admin } = useAuth();
  const loc = useLocation();
  if (loading) return <PageLoader />;
  if (!session) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />;
  if (notAuthorized) return <NotAuthorized />;
  if (!admin) return <PageLoader />;
  return bare ? <Outlet /> : <AppShell><Outlet /></AppShell>;
}

function Providers() {
  useUiLang();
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
      { path: '/login', element: page(Login) },
      { path: '/password-dimenticata', element: page(ForgotPassword) },
      { path: '/imposta-password', element: page(SetPassword) },
      {
        element: <Protected />,
        children: [
          { index: true, element: page(Dashboard) },
          { path: 'prodotti', element: page(ProductList) },
          { path: 'prodotti/nuovo', element: page(ProductEditor) },
          { path: 'prodotti/:id', element: page(ProductEditor) },
          { path: 'categorie', element: page(Categories) },
          { path: 'richieste', element: page(RequestList) },
          { path: 'richieste/:id', element: page(RequestDetail) },
          { path: 'utenti', element: page(Users) },
          { path: 'fatture', element: page(InvoiceList) },
          { path: 'fatture/nuova', element: page(InvoiceEditor) },
          { path: 'fatture/:id', element: page(InvoiceEditor) },
          { path: 'pagamenti', element: page(PaymentList) },
          { path: 'clienti', element: page(ClientList) },
          { path: 'clienti/:id', element: page(ClientDetail) },
          { path: 'resi', element: page(ReturnList) },
          { path: 'resi/nuovo', element: page(ReturnEditor) },
          { path: 'resi/:id', element: page(ReturnEditor) },
          { path: 'calendario', element: page(Calendar) },
          { path: '*', element: page(NotFound) }
        ]
      },
      {
        element: <Protected bare />,
        children: [
          { path: 'fatture/:id/stampa', element: page(InvoicePrint) }
        ]
      }
    ]
  }
], { basename: '/admin' });

export function App() {
  return <RouterProvider router={router} />;
}
