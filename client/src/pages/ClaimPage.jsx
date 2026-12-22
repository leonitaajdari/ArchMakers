// The claim form (docs/flow-2.md, step 2): creates the maker account and the claim together.
import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { homePathFor, useAuth } from '../context/AuthContext.jsx';
import { useApiData } from '../hooks/useApiData.js';
import ClaimAgainButton from '../components/makers/ClaimAgainButton.jsx';
import Field from '../components/ui/Field.jsx';
import { ErrorState, Notice } from '../components/ui/States.jsx';
import { AccountPageSkeleton } from '../components/ui/Skeleton.jsx';

const PASSWORD_MIN = 10; // same as server/src/validators/account.js
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ClaimForm({ maker }) {
  const { signUpMaker } = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [sending, setSending] = useState(false);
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
      await signUpMaker({ slug: maker.slug, ...values });
      navigate('/maker/claim', { replace: true });
    } catch (error) {
      setErrors(error.fields ?? {});
      setFormError(error.fields ? null : error.message); // e.g. "This listing has already been claimed."
      setSending(false);
    }
  }

  return (
    <form className="form card" onSubmit={submit} noValidate>
      {formError && <Notice kind="error">{formError}</Notice>}
      <Field label="Your name" error={errors.name}>
        {(props) => <input {...props} type="text" autoComplete="name" maxLength={100} value={values.name} onChange={change('name')} />}
      </Field>
      <Field label="Email" hint="An address at your company's own domain is quicker to check." error={errors.email}>
        {(props) => <input {...props} type="email" autoComplete="email" value={values.email} onChange={change('email')} />}
      </Field>
      <Field label="Password" hint={`At least ${PASSWORD_MIN} characters.`} error={errors.password}>
        {(props) => (
          <input {...props} type="password" autoComplete="new-password" maxLength={128} value={values.password} onChange={change('password')} />
        )}
      </Field>
      <button className="button button-primary" type="submit" disabled={sending}>
        {sending ? 'Sending your claim…' : 'Claim this listing'}
      </button>
    </form>
  );
}

export default function ClaimPage() {
  const { slug } = useParams();
  const { user, status } = useAuth();
  // view=claim: opening this form isn't a visit to the company page, so it isn't counted
  const { loading, error, data, reload } = useApiData(`/api/makers/${encodeURIComponent(slug)}?view=claim`);

  if (loading || status === 'loading') return <AccountPageSkeleton label="Loading the company…" />;
  if (user && (user.role !== 'maker' || user.maker)) return <Navigate to={homePathFor(user)} replace />;
  if (error) {
    const missing = error.status === 404;
    return (
      <section className="page container page-narrow">
        <ErrorState error={error} title={missing ? 'Company not found' : 'This company could not load'} onRetry={missing ? undefined : reload} level={1} />
      </section>
    );
  }

  const { maker } = data;
  return (
    <section className="page container page-narrow appear">
      <p className="breadcrumb">
        <Link to={`/makers/${maker.slug}`}>Back to the company page</Link>
      </p>
      <h1 className="page-title">Claim {maker.name}</h1>
      <p className="page-intro">
        {maker.city}. We check every claim by contacting the company on its public phone number or email.
      </p>
      {maker.status === 'claimed' && <Notice kind="error">This listing has already been claimed.</Notice>}
      {maker.status !== 'claimed' && (user ? <ClaimAgainButton slug={maker.slug} /> : <ClaimForm maker={maker} />)}
      {!user && (
        <p className="page-aside">
          Claimed a listing before? <Link to={`/sign-in?next=${encodeURIComponent(`/makers/${maker.slug}`)}`}>Sign in</Link>
        </p>
      )}
    </section>
  );
}
