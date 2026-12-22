// For maker pages that need a claimed listing. A maker whose claim is still
// waiting goes to the claim status page. The API refuses them too (403 no_listing).
import { Navigate } from 'react-router';
import { useAuth } from '../../context/AuthContext.jsx';

export default function RequireListing({ children }) {
  const { user } = useAuth();
  return user?.maker ? children : <Navigate to="/maker/claim" replace />;
}
