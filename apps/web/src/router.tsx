/** Web route map, following the marketplace flowchart (@feature U6). Keep in sync with docs/ARCHITECTURE.md "Web routes". */
import { createBrowserRouter, Navigate } from 'react-router';
import { Layout } from './components/Layout';
import { HomePage } from './pages/Home';
import { ServicesPage } from './pages/Services';
import { ServiceDetailPage } from './pages/ServiceDetail';
import { LoginPage } from './pages/Login';
import { OnboardingPage } from './pages/Onboarding';
import { RecipientPage } from './pages/Recipient';
import { DonorPage } from './pages/Donor';
import { FacilitatorPage } from './pages/Facilitator';
import { NotFoundPage } from './pages/NotFound';
import { ChaptersPage } from './modules/chapters/ChaptersPage';
import { ChapterPage } from './modules/chapters/ChapterPage';
import { PostPage } from './modules/chapters/forum';
import { PlaybookPage } from './modules/chapters/Playbook';
import { InvitePage, ReferralsPage } from './modules/referrals/ReferralsPage';
import { RecognitionPage } from './modules/recognition/RecognitionPage';

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/services', element: <ServicesPage /> },
      { path: '/services/:id', element: <ServiceDetailPage /> },
      { path: '/login', element: <LoginPage /> },
      { path: '/onboarding', element: <OnboardingPage /> },
      { path: '/recipient', element: <RecipientPage /> },
      { path: '/donor', element: <DonorPage /> },
      { path: '/facilitate', element: <FacilitatorPage /> },
      // v3 chapters module (ADR-017). The API answers 404 when the module is off, and the nav hides it.
      { path: '/chapters', element: <ChaptersPage /> },
      { path: '/chapters/:slug', element: <ChapterPage /> },
      { path: '/chapters/:slug/posts/:id', element: <PostPage /> },
      { path: '/chapters/:slug/playbook', element: <PlaybookPage /> },
      // v3 referrals module (ADR-024).
      { path: '/referrals', element: <ReferralsPage /> },
      { path: '/referrals/invite/:token', element: <InvitePage /> },
      // v3 recognition module (ADR-025).
      { path: '/recognition', element: <RecognitionPage /> },
      // Earlier URLs keep working (ADR-015).
      { path: '/journey', element: <Navigate to="/recipient" replace /> },
      { path: '/provider', element: <Navigate to="/donor" replace /> },
      { path: '/admin', element: <Navigate to="/facilitate" replace /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
