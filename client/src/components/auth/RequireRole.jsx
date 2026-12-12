// Route guard. Signed out → sign-in page (and back here afterwards).
// Wrong role → "Access denied". This only decides what to show: the API
// refuses the same users with 401 and 403 on its own.
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../../context/AuthContext.jsx';
import { ErrorState, LoadingState } from '../ui/States.jsx';
import AccessDenied from '../../pages/AccessDeniedPage.jsx';

export default function RequireRole({ roles, children }) {
  const { user, status, loadError, refresh } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <LoadingState label="Checking your sign-in…" />;
  if (status === 'error') return <ErrorState error={loadError} title="We couldn't check your sign-in" onRetry={refresh} level={1} />;
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/sign-in?next=${next}`} replace />;
  }
  if (!roles.includes(user.role)) return <AccessDenied roles={roles} />;
  return children;
}
