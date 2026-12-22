// The admin checks claims by hand (docs/flow-2.md, step 3).
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api/client.js';
import { useApiData } from '../../hooks/useApiData.js';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import { EmptyState, ErrorState, Notice } from '../../components/ui/States.jsx';
import { ClaimsShape, Loading } from '../../components/ui/Skeleton.jsx';
import { formatMoment } from '../../utils/format.js';

export default function ClaimsPage() {
  const { loading, error, data, reload } = useApiData('/api/admin/claims');
  const [choice, setChoice] = useState(null); // { claim, action: 'approve' | 'reject' }
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState(null);
  const [notice, setNotice] = useState(null); // { kind, text }

  const ask = (claim, action) => {
    setDialogError(null);
    setNotice(null);
    setChoice({ claim, action });
  };

  async function confirm() {
    const { claim, action } = choice;
    setBusy(true);
    try {
      await api(`/api/admin/claims/${claim.id}/${action}`, { method: 'POST' });
      setNotice({ kind: 'info', text: `${action === 'approve' ? 'Approved' : 'Rejected'}: ${claim.claimant.name} for ${claim.maker.name}.` });
      setChoice(null);
      reload();
    } catch (err) {
      if (err.status === 409 || err.status === 404) {
        setChoice(null); // decided in another tab: say so and load the real list
        setNotice({ kind: 'error', text: err.message });
        reload();
      } else setDialogError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="page container">
      <h1 className="page-title">Claims</h1>
      <p className="page-intro">Contact the company on its public phone number or email before you approve.</p>
      {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}
      {loading && !data && <Loading label="Loading claims…"><ClaimsShape /></Loading>}
      {error && <ErrorState error={error} title="The claims could not load" onRetry={reload} />}
      {data?.claims.length === 0 && <EmptyState title="No claims waiting">New claims from company pages appear here.</EmptyState>}
      {data?.claims.length > 0 && (
        <ul className="list appear">
          {data.claims.map((claim) => (
            <li key={claim.id} className="card">
              <h2 className="card-title">
                <Link to={`/makers/${claim.maker.slug}`}>{claim.maker.name}</Link>
              </h2>
              <dl className="details">
                <div><dt>City</dt><dd>{claim.maker.city}</dd></div>
                <div><dt>Public phone</dt><dd>{claim.maker.phone ?? '–'}</dd></div>
                <div><dt>Public email</dt><dd>{claim.maker.publicEmail ?? '–'}</dd></div>
                <div><dt>Website</dt><dd>{claim.maker.website ?? '–'}</dd></div>
                <div><dt>Claimed by</dt><dd>{claim.claimant.name}</dd></div>
                <div><dt>Their email</dt><dd>{claim.claimant.email}</dd></div>
                <div><dt>Sent</dt><dd>{formatMoment(claim.createdAt)}</dd></div>
                <div>
                  <dt>Email and website domain</dt>
                  <dd>{claim.emailMatchesWebsite ? 'Same domain (a hint, not proof)' : 'Different domains'}</dd>
                </div>
              </dl>
              <div className="card-actions">
                <button type="button" className="button button-primary" onClick={() => ask(claim, 'approve')}>
                  Approve<span className="visually-hidden"> {claim.claimant.name} for {claim.maker.name}</span>
                </button>
                <button type="button" className="button button-secondary" onClick={() => ask(claim, 'reject')}>
                  Reject<span className="visually-hidden"> {claim.claimant.name} for {claim.maker.name}</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={choice !== null}
        title={choice?.action === 'approve' ? 'Approve this claim?' : 'Reject this claim?'}
        confirmLabel={choice?.action === 'approve' ? 'Approve claim' : 'Reject claim'}
        busyLabel="Saving…"
        busy={busy}
        error={dialogError}
        onConfirm={confirm}
        onCancel={() => setChoice(null)}
      >
        {choice && (
          <p>
            <strong>{choice.claim.claimant.name}</strong> ({choice.claim.claimant.email}) for <strong>{choice.claim.maker.name}</strong>.{' '}
            {choice.action === 'approve'
              ? 'They get the listing and 3 months of Pro. Other claims for it are rejected. You can\'t undo this.'
              : 'The listing stays unclaimed, and they can claim again.'}
          </p>
        )}
      </ConfirmDialog>
    </section>
  );
}
