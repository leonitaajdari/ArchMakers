// Route guard. Signed out → sign-in page (and back here afterwards).
// `page` is the lazy page behind it: its code is fetched during the sign-in check,
// not after it, and its skeleton keeps the space meanwhile.
// Wrong role → "Access denied". This only decides what to show: the API
// refuses the same users with 401 and 403 on its own.
import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../../context/AuthContext.jsx';
import { ErrorState } from '../ui/States.jsx';
import AccessDenied from '../../pages/AccessDeniedPage.jsx';

export default function RequireRole({ roles, page, children }) {
  const { user, status, loadError, refresh } = useAuth();
  const location = useLocation();

  useEffect(() => {
    page.preload();
  }, [page]);

  if (status === 'loading') return <page.Skeleton label="Checking your sign-in…" />;
  if (status === 'error') {
    return (
      <section className="page container page-narrow">
        <ErrorState error={loadError} title="We couldn't check your sign-in" onRetry={refresh} level={1} />
      </section>
    );
  }
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/sign-in?next=${next}`} replace />;
  }
  if (!roles.includes(user.role)) return <AccessDenied roles={roles} />;
  return children;
}
