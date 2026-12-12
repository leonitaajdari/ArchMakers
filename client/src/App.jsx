import { BrowserRouter, Outlet, Route, Routes } from 'react-router';
import { AuthProvider } from './context/AuthContext.jsx';
import Header from './components/layout/Header.jsx';
import Footer from './components/layout/Footer.jsx';
import RequireRole from './components/auth/RequireRole.jsx';
import HomePage from './pages/HomePage.jsx';
import SignInPage from './pages/SignInPage.jsx';
import SignUpPage from './pages/SignUpPage.jsx';
import MyRequestsPage from './pages/architect/MyRequestsPage.jsx';
import NewRequestPage from './pages/architect/NewRequestPage.jsx';
import RequestDetailPage from './pages/architect/RequestDetailPage.jsx';
import MakerInboxPage from './pages/maker/MakerInboxPage.jsx';
import MakerRequestPage from './pages/maker/MakerRequestPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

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

const architect = (page) => <RequireRole roles={['architect']}>{page}</RequireRole>;
const maker = (page) => <RequireRole roles={['maker']}>{page}</RequireRole>;

// Pages and who may open them (docs/flow-1.md, section 7)
export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<HomePage />} />
            <Route path="sign-in" element={<SignInPage />} />
            <Route path="sign-up" element={<SignUpPage />} />

            <Route path="requests" element={architect(<MyRequestsPage />)} />
            <Route path="requests/new" element={architect(<NewRequestPage />)} />
            <Route path="requests/:id" element={architect(<RequestDetailPage />)} />

            <Route path="maker/requests" element={maker(<MakerInboxPage />)} />
            <Route path="maker/requests/:id" element={maker(<MakerRequestPage />)} />

            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
