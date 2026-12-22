// Step 5 of Flow 1: the architect compares quotes and accepts one.
// Accepting asks for confirmation first, because it can't be undone (rule 18).
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { api } from '../../api/client.js';
import { useApiData } from '../../hooks/useApiData.js';
import RequestSummary from '../../components/quotes/RequestSummary.jsx';
import { EmptyState, ErrorState, Notice } from '../../components/ui/States.jsx';
import { RequestPageSkeleton } from '../../components/ui/Skeleton.jsx';
import { CATEGORY_LABELS, DECLINE_LABELS, formatDate, formatEuro, inDays, scaleLabel } from '../../utils/format.js';

function quoteStatus(quote) {
  if (quote.acceptedAt) return 'Accepted';
  if (quote.status === 'replied') return 'Quote received';
  if (quote.status === 'declined') return `Declined: ${DECLINE_LABELS[quote.declineReason].toLowerCase()}`;
  return 'Waiting for quote';
}

export default function RequestDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const { error, data, reload } = useApiData(`/api/requests/${id}`);
  const [request, setRequest] = useState(null);
  const [choice, setChoice] = useState(null); // the quote waiting for confirmation
  const [accepting, setAccepting] = useState(false);
  const [dialogError, setDialogError] = useState(null);
  const [pageNotice, setPageNotice] = useState(null);
  const dialogRef = useRef(null);

  useEffect(() => {
    if (data) setRequest(data.request);
  }, [data]);

  // <dialog> with showModal(): keeps keyboard focus inside and closes on Escape
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (choice && !dialog.open) dialog.showModal();
    if (!choice && dialog.open) dialog.close();
  }, [choice]);

  if (error && !request) {
    if (error.status === 404) {
      return (
        <section className="page container page-narrow">
          <ErrorState error={{ message: "It doesn't exist, or it isn't one of your requests." }} title="Request not found" level={1} />
          <p className="page-aside">
            <Link to="/requests">Back to my requests</Link>
          </p>
        </section>
      );
    }
    return (
      <section className="page container">
        <ErrorState error={error} title="This request could not load" onRetry={reload} level={1} />
      </section>
    );
  }
  if (!request) return <RequestPageSkeleton label="Loading your request…" />;

  const open = request.status === 'open';
  const received = request.quotes.filter((quote) => quote.status === 'replied');
  const accepted = request.quotes.find((quote) => quote.acceptedAt);
  const allDeclined = request.quotes.every((quote) => quote.status === 'declined');

  async function confirmAccept() {
    setAccepting(true);
    setDialogError(null);
    try {
      const { request: updated } = await api(`/api/requests/${request.id}/quotes/${choice.makerId}/accept`, { method: 'POST' });
      setRequest(updated);
      setChoice(null);
      setPageNotice(null);
    } catch (err) {
      if (err.status === 409 || err.status === 404) {
        // Someone (or another tab) was first, or the quote is gone: show it and load the real state
        setChoice(null);
        setPageNotice(err.message);
        reload();
      } else {
        setDialogError(err.message);
      }
    } finally {
      setAccepting(false);
    }
  }

  return (
    <section className="page container appear">
      <p className="breadcrumb">
        <Link to="/requests">My requests</Link> / Request #{request.id}
      </p>
      <h1 className="page-title">
        {CATEGORY_LABELS[request.category]} · {scaleLabel(request.scale)}
      </h1>

      {location.state?.sentTo && open && received.length === 0 && (
        <Notice>
          Your request went to {location.state.sentTo} maker{location.state.sentTo > 1 ? 's' : ''}. Most reply within 48 hours.
        </Notice>
      )}
      {pageNotice && <Notice kind="error">{pageNotice}</Notice>}

      {accepted && (
        <div className="card card-accent" role="status">
          <h2 className="card-title">You accepted the quote from {accepted.makerName}</h2>
          <p>
            {formatEuro(accepted.priceCents)}, delivery {formatDate(accepted.deliveryDate)}. Contact {accepted.makerName} directly to
            arrange payment and delivery. ArchMakers is not part of that agreement.
          </p>
          {(accepted.makerEmail || accepted.makerWebsite) && (
            <p className="list-meta">
              {accepted.makerEmail && <a href={`mailto:${accepted.makerEmail}`}>{accepted.makerEmail}</a>}
              {accepted.makerEmail && accepted.makerWebsite && ' · '}
              {accepted.makerWebsite && <a href={accepted.makerWebsite}>{accepted.makerWebsite}</a>}
            </p>
          )}
        </div>
      )}

      <h2 className="section-heading">
        Quotes <span className="muted">({received.length} of {request.quotes.length} makers replied)</span>
      </h2>
      {allDeclined && (
        <EmptyState title="No maker can take this request" action={<Link className="button button-primary" to="/requests/new">New request</Link>}>
          Everyone you asked declined. The reasons are below. You can send a new request to other makers.
        </EmptyState>
      )}
      {received.length === 0 && !allDeclined && (
        <EmptyState title="No quotes yet">Most makers reply within 48 hours. This page shows each quote as it arrives.</EmptyState>
      )}
      <ul className="list">
        {request.quotes.map((quote) => (
          <li key={quote.makerId} className={`card quote${quote.acceptedAt ? ' quote-accepted' : ''}`}>
            <div className="quote-head">
              <div>
                <p className="maker-name">{quote.makerName}</p>
                <p className="list-meta">{quote.makerCity}</p>
              </div>
              <span className={`badge${quote.acceptedAt ? ' badge-strong' : ''}`}>{quoteStatus(quote)}</span>
            </div>
            {quote.status === 'replied' && (
              <>
                <p className="quote-price">{formatEuro(quote.priceCents)}</p>
                <p>
                  Delivery {formatDate(quote.deliveryDate)} <span className="muted">({inDays(quote.deliveryDate)})</span>
                </p>
                {quote.message && <p className="quote-message pre-wrap">{quote.message}</p>}
                {open && (
                  <button type="button" className="button button-primary" onClick={() => { setDialogError(null); setChoice(quote); }}>
                    Accept this quote
                  </button>
                )}
              </>
            )}
          </li>
        ))}
      </ul>

      <h2 className="section-heading">Your request</h2>
      <RequestSummary request={request} />

      <dialog ref={dialogRef} className="dialog" aria-labelledby="accept-title" onClose={() => setChoice(null)}>
        {choice && (
          <div className="dialog-body">
            <h2 id="accept-title" className="card-title">Accept this quote?</h2>
            <p>
              <strong>{choice.makerName}</strong>: {formatEuro(choice.priceCents)}, delivery {formatDate(choice.deliveryDate)}.
            </p>
            <p className="muted">
              You can accept only one quote per request, and you can't change it later. The other makers will see "Not selected".
            </p>
            {dialogError && <Notice kind="error">{dialogError}</Notice>}
            <div className="dialog-actions">
              <button type="button" className="button button-secondary" onClick={() => setChoice(null)} disabled={accepting}>
                Cancel
              </button>
              <button type="button" className="button button-primary" onClick={confirmAccept} disabled={accepting}>
                {accepting ? 'Accepting…' : 'Accept quote'}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}
