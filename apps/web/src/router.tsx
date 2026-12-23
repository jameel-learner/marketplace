/** Web route map (@feature U6 U7). Keep in sync with docs/ARCHITECTURE.md "Web routes". */
import { createBrowserRouter, Navigate } from 'react-router';
import { Layout } from './components/Layout';
import { HomePage } from './pages/Home';
import { OpportunitiesPage, ServicesPage } from './pages/Services';
import { MentorsPage } from './pages/Mentors';
import { AboutPage, ContactPage, PrivacyPage, TermsPage } from './pages/Site';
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
      // U7 simple site structure (group review): public pages.
      { path: '/opportunities', element: <OpportunitiesPage /> },
      { path: '/mentors', element: <MentorsPage /> },
      { path: '/about', element: <AboutPage /> },
      { path: '/contact', element: <ContactPage /> },
      { path: '/register', element: <Navigate to="/contact" replace /> },
      { path: '/privacy', element: <PrivacyPage /> },
      { path: '/terms', element: <TermsPage /> },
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
