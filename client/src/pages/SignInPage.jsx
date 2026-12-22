import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { homePathFor, useAuth } from '../context/AuthContext.jsx';
import Field from '../components/ui/Field.jsx';
import { Notice } from '../components/ui/States.jsx';
import { AccountPageSkeleton } from '../components/ui/Skeleton.jsx';

// Only go back to pages on this site after signing in (never to another website)
const safeNext = (next) => (next && next.startsWith('/') && !next.startsWith('//') ? next : null);

export default function SignInPage() {
  const { user, status, signIn } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));

  const [values, setValues] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [sending, setSending] = useState(false);

  if (status === 'loading') return <AccountPageSkeleton label="Checking your sign-in…" />;
  if (user) return <Navigate to={next ?? homePathFor(user)} replace />;

  const change = (name) => (event) => setValues({ ...values, [name]: event.target.value });

  async function submit(event) {
    event.preventDefault();
    const found = {};
    if (!values.email.trim()) found.email = 'Enter your email address.';
    if (!values.password) found.password = 'Enter your password.';
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length) return;

    setSending(true);
    try {
      const me = await signIn(values.email, values.password);
      navigate(next ?? homePathFor(me), { replace: true });
    } catch (error) {
      setErrors(error.fields ?? {});
      setFormError(error.fields ? null : error.message); // e.g. "Email or password is wrong."
      setSending(false);
    }
  }

  return (
    <section className="page container page-narrow">
      <h1 className="page-title">Sign in</h1>
      {next && <p className="page-intro">Please sign in to continue.</p>}

      <form className="form card" onSubmit={submit} noValidate>
        {formError && <Notice kind="error">{formError}</Notice>}
        <Field label="Email" error={errors.email}>
          {(props) => (
            <input {...props} type="email" autoComplete="email" value={values.email} onChange={change('email')} />
          )}
        </Field>
        <Field label="Password" error={errors.password}>
          {(props) => (
            <input {...props} type="password" autoComplete="current-password" value={values.password} onChange={change('password')} />
          )}
        </Field>
        <button className="button button-primary" type="submit" disabled={sending}>
          {sending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>

      <p className="page-aside">
        New to ArchMakers? <Link to={`/sign-up${next ? `?next=${encodeURIComponent(next)}` : ''}`}>Create an architect account</Link>
      </p>
    </section>
  );
}
