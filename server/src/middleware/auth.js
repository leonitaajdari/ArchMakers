// Access checks used by every protected route (docs/flow-1.md, section 5).

// 401: nobody is signed in.
export function requireAuth(req, res, next) {
  if (req.isAuthenticated()) return next();
  res.status(401).json({ error: 'not_signed_in', message: 'Please sign in to continue.' });
}

const ROLE_NAMES = { architect: 'architects', maker: 'makers', admin: 'admins' };

// 403: signed in, but with a role this endpoint isn't for.
// Usage: router.get('/', requireRole('architect'), handler)
export function requireRole(...roles) {
  const allowed = roles.map((role) => ROLE_NAMES[role]).join(' and ');
  return (req, res, next) => {
    if (!req.isAuthenticated()) return requireAuth(req, res, next);
    if (roles.includes(req.user.role)) return next();
    res.status(403).json({ error: 'wrong_role', message: `Access denied. This is only for ${allowed}.` });
  };
}
