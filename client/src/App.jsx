import { BrowserRouter, Outlet, Route, Routes } from 'react-router';
import { AuthProvider } from './context/AuthContext.jsx';
import Header from './components/layout/Header.jsx';
import Footer from './components/layout/Footer.jsx';
import RequireRole from './components/auth/RequireRole.jsx';
import RequireListing from './components/auth/RequireListing.jsx';
import { lazyPage } from './components/ui/lazyPage.jsx';
import {
  AccountPageSkeleton,
  ClaimsPageSkeleton,
  CompanyPageSkeleton,
  FormPageSkeleton,
  ListPageSkeleton,
  MakersPageSkeleton,
  PlanPageSkeleton,
  RequestPageSkeleton,
} from './components/ui/Skeleton.jsx';
import HomePage from './pages/HomePage.jsx';

// Every page except the landing page is its own file, downloaded when it's opened.
// The skeleton has the shape of that page.
const SignInPage = lazyPage(() => import('./pages/SignInPage.jsx'), AccountPageSkeleton);
const SignUpPage = lazyPage(() => import('./pages/SignUpPage.jsx'), AccountPageSkeleton);
const MakerPage = lazyPage(() => import('./pages/MakerPage.jsx'), CompanyPageSkeleton);
const ClaimPage = lazyPage(() => import('./pages/ClaimPage.jsx'), AccountPageSkeleton);
const MyRequestsPage = lazyPage(() => import('./pages/architect/MyRequestsPage.jsx'), ListPageSkeleton);
const NewRequestPage = lazyPage(() => import('./pages/architect/NewRequestPage.jsx'), FormPageSkeleton);
const RequestDetailPage = lazyPage(() => import('./pages/architect/RequestDetailPage.jsx'), RequestPageSkeleton);
const MakerInboxPage = lazyPage(() => import('./pages/maker/MakerInboxPage.jsx'), ListPageSkeleton);
const MakerRequestPage = lazyPage(() => import('./pages/maker/MakerRequestPage.jsx'), RequestPageSkeleton);
const ClaimStatusPage = lazyPage(() => import('./pages/maker/ClaimStatusPage.jsx'), AccountPageSkeleton);
const ListingPage = lazyPage(() => import('./pages/maker/ListingPage.jsx'), FormPageSkeleton);
const PlanPage = lazyPage(() => import('./pages/maker/PlanPage.jsx'), PlanPageSkeleton);
const MakersPage = lazyPage(() => import('./pages/admin/MakersPage.jsx'), MakersPageSkeleton);
const ClaimsPage = lazyPage(() => import('./pages/admin/ClaimsPage.jsx'), ClaimsPageSkeleton);
const NotFoundPage = lazyPage(() => import('./pages/NotFoundPage.jsx'), AccountPageSkeleton);

function Layout() {
  return (
    <>
      <Header />
      <main id="top">
        <Outlet />
      </main>
      <Footer />
    </>
  );
}

const guarded = (role, Page, content = <Page />) => (
  <RequireRole roles={[role]} page={Page}>
    {content}
  </RequireRole>
);
const architect = (Page) => guarded('architect', Page);
const maker = (Page) => guarded('maker', Page);
const makerWithListing = (Page) => guarded('maker', Page, <RequireListing><Page /></RequireListing>);
const admin = (Page) => guarded('admin', Page);

// Pages and who may open them (section 7 of docs/flow-1.md, flow-2.md and flow-3.md)
export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<HomePage />} />
            <Route path="sign-in" element={<SignInPage />} />
            <Route path="sign-up" element={<SignUpPage />} />

            <Route path="makers/:slug" element={<MakerPage />} />
            <Route path="makers/:slug/claim" element={<ClaimPage />} />

            <Route path="requests" element={architect(MyRequestsPage)} />
            <Route path="requests/new" element={architect(NewRequestPage)} />
            <Route path="requests/:id" element={architect(RequestDetailPage)} />

            <Route path="maker/claim" element={maker(ClaimStatusPage)} />
            <Route path="maker/listing" element={makerWithListing(ListingPage)} />
            <Route path="maker/plan" element={makerWithListing(PlanPage)} />
            <Route path="maker/requests" element={makerWithListing(MakerInboxPage)} />
            <Route path="maker/requests/:id" element={makerWithListing(MakerRequestPage)} />

            <Route path="admin/claims" element={admin(ClaimsPage)} />
            <Route path="admin/makers" element={admin(MakersPage)} />

            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
