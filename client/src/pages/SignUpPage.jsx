import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { homePathFor, useAuth } from '../context/AuthContext.jsx';
import Field from '../components/ui/Field.jsx';
import { Notice } from '../components/ui/States.jsx';
import { AccountPageSkeleton } from '../components/ui/Skeleton.jsx';

const PASSWORD_MIN = 10; // same as server/src/validators/account.js
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const safeNext = (next) => (next && next.startsWith('/') && !next.startsWith('//') ? next : null);

// Sign-up always creates an architect account (docs/flow-1.md, section 1).
export default function SignUpPage() {
  const { user, status, signUp } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));

  const [values, setValues] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [sending, setSending] = useState(false);

  if (status === 'loading') return <AccountPageSkeleton label="Checking your sign-in…" />;
  if (user) return <Navigate to={next ?? homePathFor(user)} replace />;

  const change = (name) => (event) => setValues({ ...values, [name]: event.target.value });

  async function submit(event) {
    event.preventDefault();
    const found = {};
    if (!values.name.trim()) found.name = 'Enter your name.';
    if (!EMAIL.test(values.email.trim())) found.email = 'Enter a valid email address.';
    if (values.password.length < PASSWORD_MIN) found.password = `Use at least ${PASSWORD_MIN} characters.`;
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length) return;

    setSending(true);
    try {
      const me = await signUp(values);
      navigate(next ?? homePathFor(me), { replace: true });
    } catch (error) {
      setErrors(error.fields ?? {});
      setFormError(error.fields ? null : error.message);
      setSending(false);
    }
  }

  return (
    <section className="page container page-narrow">
      <h1 className="page-title">Create an architect account</h1>
      <p className="page-intro">Free for architects and students: send one request to up to 5 model makers.</p>

      <form className="form card" onSubmit={submit} noValidate>
        {formError && <Notice kind="error">{formError}</Notice>}
        <Field label="Your name" error={errors.name}>
          {(props) => <input {...props} type="text" autoComplete="name" maxLength={100} value={values.name} onChange={change('name')} />}
        </Field>
        <Field label="Email" error={errors.email}>
          {(props) => <input {...props} type="email" autoComplete="email" value={values.email} onChange={change('email')} />}
        </Field>
        <Field label="Password" hint={`At least ${PASSWORD_MIN} characters.`} error={errors.password}>
          {(props) => (
            <input {...props} type="password" autoComplete="new-password" maxLength={128} value={values.password} onChange={change('password')} />
          )}
        </Field>
        <button className="button button-primary" type="submit" disabled={sending}>
          {sending ? 'Creating your account…' : 'Create account'}
        </button>
      </form>

      <p className="page-aside">
        Already have an account? <Link to={`/sign-in${next ? `?next=${encodeURIComponent(next)}` : ''}`}>Sign in</Link>
      </p>
      <p className="page-aside">
        Are you a model maker? Open your company's page from the link we sent you and choose "Claim this listing".
      </p>
    </section>
  );
}
