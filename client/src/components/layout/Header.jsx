import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../../context/AuthContext.jsx';
import Logo from '../ui/Logo.jsx';
import './Header.css';

// Landing page sections (only on the home page)
const landingLinks = [
  { href: '/#maker-types', label: 'Maker types' },
  { href: '/#how-it-works', label: 'How it works' },
  { href: '/#for-makers', label: 'For makers' },
];

// Each role sees only the pages it may open (docs/flow-1.md, section 7).
// Hiding a link is only a convenience: the guard and the API still check.
const roleLinks = {
  architect: [
    { to: '/requests', label: 'My requests', end: true },
    { to: '/requests/new', label: 'New request' },
  ],
  maker: [{ to: '/maker/requests', label: 'Inbox' }],
  admin: [],
};

export default function Header() {
  const { user, status, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const onHome = location.pathname === '/';

  async function handleSignOut() {
    await signOut();
    navigate('/', { replace: true });
  }

  return (
    <header className="site-header">
      <div className="container site-header-inner">
        <Link to="/" className="site-header-logo" aria-label="ArchMakers home">
          <Logo width={150} />
        </Link>

        <nav aria-label="Main" className="site-nav-wrap">
          <ul className="site-nav">
            {onHome && !user &&
              landingLinks.map((link) => (
                <li key={link.href} className="site-nav-landing">
                  <a href={link.href}>{link.label}</a>
                </li>
              ))}
            {user &&
              roleLinks[user.role].map((link) => (
                <li key={link.to}>
                  <NavLink to={link.to} end={link.end}>
                    {link.label}
                  </NavLink>
                </li>
              ))}
          </ul>
        </nav>

        <div className="site-account">
          {status !== 'loading' && !user && (
            <>
              <Link className="site-account-link" to="/sign-in">
                Sign in
              </Link>
              <Link className="button button-primary button-small" to="/sign-up">
                Sign up
              </Link>
            </>
          )}
          {user && (
            <>
              <span className="site-account-name" title={user.email}>
                {user.name}
                <span className="site-account-role">{user.role}</span>
              </span>
              <button type="button" className="button button-secondary button-small" onClick={handleSignOut}>
                Sign out
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
