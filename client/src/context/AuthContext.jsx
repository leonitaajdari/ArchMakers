// Who is signed in, for the whole app. Asks the API once on page load
// (GET /api/auth/me) and after sign-in, sign-up and sign-out.
// This only decides what to SHOW; the API checks every request itself.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [loadError, setLoadError] = useState(null);

  const refresh = useCallback(async () => {
    setStatus('loading');
    try {
      const { user: me } = await api('/api/auth/me');
      setUser(me);
      setStatus('ready');
    } catch (error) {
      if (error.status === 401) {
        setUser(null); // simply not signed in
        setStatus('ready');
      } else {
        setLoadError(error);
        setStatus('error');
      }
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const signIn = useCallback(async (email, password) => {
    const { user: me } = await api('/api/auth/login', { method: 'POST', json: { email, password } });
    setUser(me);
    return me;
  }, []);

  const signUp = useCallback(async (fields) => {
    const { user: me } = await api('/api/auth/register', { method: 'POST', json: fields });
    setUser(me);
    return me;
  }, []);

  // Claims a listing and creates the maker account in one step (docs/flow-2.md, step 2)
  const signUpMaker = useCallback(async (fields) => {
    const { user: me } = await api('/api/auth/register-maker', { method: 'POST', json: fields });
    setUser(me);
    return me;
  }, []);

  // Like refresh, but without the loading screen: used when a claim was just approved
  const reloadUser = useCallback(async () => {
    try {
      setUser((await api('/api/auth/me')).user);
    } catch {
      // Keep what we have; the next page load asks again
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } finally {
      setUser(null); // even if the call failed, the screen shows signed out
    }
  }, []);

  const value = useMemo(
    () => ({ user, status, loadError, refresh, reloadUser, signIn, signUp, signUpMaker, signOut }),
    [user, status, loadError, refresh, reloadUser, signIn, signUp, signUpMaker, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}

// Where each role starts after signing in
export function homePathFor(user) {
  if (user?.role === 'architect') return '/requests';
  if (user?.role === 'maker') return user.maker ? '/maker/requests' : '/maker/claim';
  if (user?.role === 'admin') return '/admin/claims';
  return '/';
}
