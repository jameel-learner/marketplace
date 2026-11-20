/** Web route map. Keep in sync with docs/ARCHITECTURE.md "Web routes". */
import { createBrowserRouter } from 'react-router';
import { Layout } from './components/Layout';
import { HomePage } from './pages/Home';
import { ServicesPage } from './pages/Services';
import { ServiceDetailPage } from './pages/ServiceDetail';
import { LoginPage } from './pages/Login';
import { OnboardingPage } from './pages/Onboarding';
import { JourneyPage } from './pages/Journey';
import { ProviderPage } from './pages/Provider';
import { AdminPage } from './pages/Admin';
import { NotFoundPage } from './pages/NotFound';

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/services', element: <ServicesPage /> },
      { path: '/services/:id', element: <ServiceDetailPage /> },
      { path: '/login', element: <LoginPage /> },
      { path: '/onboarding', element: <OnboardingPage /> },
      { path: '/journey', element: <JourneyPage /> },
      { path: '/provider', element: <ProviderPage /> },
      { path: '/admin', element: <AdminPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
