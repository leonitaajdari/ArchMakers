import { Link } from 'react-router';
import { homePathFor, useAuth } from '../context/AuthContext.jsx';

const ROLE_NAMES = { architect: 'architects', maker: 'makers', admin: 'admins' };

// Shown when a signed-in user opens a page their role can't use.
export default function AccessDeniedPage({ roles = [] }) {
  const { user } = useAuth();
  const forWhom = roles.map((role) => ROLE_NAMES[role]).join(' and ');
  return (
    <section className="page container page-narrow">
      <div className="state state-error" role="alert">
        <h1 className="state-title">Access denied</h1>
        <p className="state-text">
          {forWhom ? `This page is only for ${forWhom}.` : 'Your account cannot open this page.'} You are signed in as{' '}
          <strong>{user?.email}</strong> ({user?.role}).
        </p>
        <Link className="button button-secondary" to={homePathFor(user)}>
          Go to your start page
        </Link>
      </div>
    </section>
  );
}
