// Steps 3, 4 and 6 of Flow 1: the maker opens a request, downloads the file,
// and sends one quote. The maker sees only their own quote, never the others.
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../../api/client.js';
import { useApiData } from '../../hooks/useApiData.js';
import Field from '../../components/ui/Field.jsx';
import RequestSummary from '../../components/quotes/RequestSummary.jsx';
import { ErrorState, Notice } from '../../components/ui/States.jsx';
import { RequestPageSkeleton } from '../../components/ui/Skeleton.jsx';
import { CATEGORY_LABELS, DECLINE_LABELS, formatDate, formatEuro, inDays, OUTCOME_LABELS, replyByText, scaleLabel, todayInBerlin } from '../../utils/format.js';

const MAX_TEXT = 500;

function QuoteForm({ request, onSent }) {
  const [values, setValues] = useState({ price_eur: '', delivery_date: '', message: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [sending, setSending] = useState(false);
  const change = (name) => (event) => setValues({ ...values, [name]: event.target.value });

  async function submit(event) {
    event.preventDefault();
    const found = {};
    const price = values.price_eur.trim();
    if (!/^\d+$/.test(price) || Number(price) < 1) found.price_eur = 'Enter the price in whole euros, e.g. 340.';
    if (!values.delivery_date) found.delivery_date = 'Choose a delivery date.';
    else if (values.delivery_date <= todayInBerlin()) found.delivery_date = 'The delivery date must be after today.';
    else if (values.delivery_date > request.deadline) {
      found.delivery_date = `The architect needs the model by ${formatDate(request.deadline)}. Choose that date or earlier.`;
    }
    if (values.message.length > MAX_TEXT) found.message = `Use at most ${MAX_TEXT} characters.`;
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length) return;

    setSending(true);
    try {
      const { request: updated } = await api(`/api/maker/requests/${request.id}/quote`, { method: 'POST', json: values });
      onSent(updated);
    } catch (error) {
      setErrors(error.fields ?? {});
      setFormError(error.message);
      setSending(false);
      if (error.status === 409) onSent(null, error.message); // closed or already sent: reload the real state
    }
  }

  return (
    <form className="form card" onSubmit={submit} noValidate>
      <h2 className="card-title">Send your quote</h2>
      {formError && <Notice kind="error">{formError}</Notice>}
      <div className="form-row">
        <Field label="Price (€)" hint="Whole euros, e.g. 340." error={errors.price_eur}>
          {(props) => <input {...props} type="text" inputMode="numeric" placeholder="340" value={values.price_eur} onChange={change('price_eur')} />}
        </Field>
        <Field label="Delivery date" hint={`By ${formatDate(request.deadline)} at the latest.`} error={errors.delivery_date}>
          {(props) => (
            <input {...props} type="date" min={todayInBerlin()} max={request.deadline} value={values.delivery_date} onChange={change('delivery_date')} />
          )}
        </Field>
      </div>
      <Field label="Message to the architect" optional error={errors.message}>
        {(props) => (
          <textarea {...props} rows={3} maxLength={MAX_TEXT} placeholder="Material, number of parts, what's included" value={values.message} onChange={change('message')} />
        )}
      </Field>
      <button className="button button-primary" type="submit" disabled={sending}>
        {sending ? 'Sending…' : 'Send quote'}
      </button>
    </form>
  );
}

// Saying no (docs/flow-2.md, step 6). A maker answers once, and the architect sees the reason.
function DeclineForm({ request, onSent }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const [sending, setSending] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (!reason) return setError('Choose a reason.');
    setError(null);
    setSending(true);
    try {
      const { request: updated } = await api(`/api/maker/requests/${request.id}/decline`, { method: 'POST', json: { reason } });
      onSent(updated);
    } catch (err) {
      setSending(false);
      if (err.status === 409) onSent(null, err.message); // closed or already answered: reload the real state
      else setError(err.fields?.reason ?? err.message);
    }
  }

  return (
    <form className="form card" onSubmit={submit} noValidate>
      <h2 className="card-title">Decline this request</h2>
      <fieldset className={`field${error ? ' field-has-error' : ''}`} aria-describedby={error ? 'decline-error' : undefined}>
        <legend className="field-label">Reason</legend>
        <p className="field-hint">The architect sees it. You can't send a quote after declining.</p>
        <div className="choice-row">
          {Object.entries(DECLINE_LABELS).map(([value, label]) => (
            <label key={value} className="choice">
              <input type="radio" name="reason" value={value} checked={reason === value} onChange={() => setReason(value)} />
              {label}
            </label>
          ))}
        </div>
        {error && <p className="field-error" id="decline-error" role="alert">{error}</p>}
      </fieldset>
      <button className="button button-secondary" type="submit" disabled={sending}>
        {sending ? 'Declining…' : 'Decline request'}
      </button>
    </form>
  );
}

export default function MakerRequestPage() {
  const { id } = useParams();
  const { error, data, reload } = useApiData(`/api/maker/requests/${id}`);
  const [request, setRequest] = useState(null);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    if (data) setRequest(data.request);
  }, [data]);

  if (error && !request) {
    return (
      <section className="page container page-narrow">
        <ErrorState error={error.status === 404 ? { message: "It doesn't exist, or it isn't one of the requests sent to you." } : error} title={error.status === 404 ? 'Request not found' : 'This request could not load'} onRetry={error.status === 404 ? undefined : reload} level={1} />
        <p className="page-aside">
          <Link to="/maker/requests">Back to inbox</Link>
        </p>
      </section>
    );
  }
  if (!request) return <RequestPageSkeleton />;

  const onSent = (updated, message) => {
    if (updated) setRequest(updated);
    if (message) {
      setNotice(message);
      reload();
    }
  };

  return (
    <section className="page container appear">
      <p className="breadcrumb">
        <Link to="/maker/requests">Inbox</Link> / Request #{request.id}
      </p>
      <div className="page-head">
        <h1 className="page-title">
          {CATEGORY_LABELS[request.category]} · {scaleLabel(request.scale)}
        </h1>
        <span className={`badge${request.outcome === 'accepted' ? ' badge-strong' : ''}`}>{OUTCOME_LABELS[request.outcome]}</span>
      </div>
      <p className="page-intro">
        From {request.architectName}
        {request.outcome === 'new' && ` · ${replyByText(request)}`}
      </p>

      {notice && <Notice kind="error">{notice}</Notice>}

      {request.outcome === 'new' && request.status === 'open' && (
        <>
          <QuoteForm request={request} onSent={onSent} />
          <DeclineForm request={request} onSent={onSent} />
        </>
      )}

      {request.myDecline && (
        <Notice>You declined this request. Reason: {DECLINE_LABELS[request.myDecline.reason]}.</Notice>
      )}

      {request.myQuote && (
        <div className={`card${request.outcome === 'accepted' ? ' card-accent' : ''}`}>
          <h2 className="card-title">
            {request.outcome === 'accepted' && 'The architect accepted your quote'}
            {request.outcome === 'not_selected' && 'The architect chose another quote'}
            {request.outcome === 'waiting' && 'Your quote was sent'}
          </h2>
          <p className="quote-price">{formatEuro(request.myQuote.priceCents)}</p>
          <p>
            Delivery {formatDate(request.myQuote.deliveryDate)} <span className="muted">({inDays(request.myQuote.deliveryDate)})</span>
          </p>
          {request.myQuote.message && <p className="quote-message pre-wrap">{request.myQuote.message}</p>}
          {request.outcome === 'accepted' && <p className="list-meta">The architect will contact you directly to arrange payment and delivery.</p>}
          {request.outcome === 'waiting' && <p className="list-meta">You'll see here when the architect decides.</p>}
        </div>
      )}

      {!request.myQuote && !request.myDecline && request.status !== 'open' && (
        <Notice>This request is closed: the architect accepted another quote.</Notice>
      )}

      <h2 className="section-heading">Request</h2>
      <RequestSummary request={request} />
    </section>
  );
}
