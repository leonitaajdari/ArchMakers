// What happens with my claim (docs/flow-2.md, steps 2 and 3).
import { useEffect } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../context/AuthContext.jsx';
import { useApiData } from '../../hooks/useApiData.js';
import { EmptyState, ErrorState } from '../../components/ui/States.jsx';
import { AccountPageSkeleton } from '../../components/ui/Skeleton.jsx';
import { formatMoment } from '../../utils/format.js';

export default function ClaimStatusPage() {
  const { user, reloadUser } = useAuth();
  const { loading, error, data, reload } = useApiData('/api/claims/mine');
  const claim = data?.claim;
  const approved = claim?.status === 'approved';

  // Approved since this page was opened: ask again who I am, so the header shows my listing's links
  useEffect(() => {
    if (approved && !user.maker) reloadUser();
  }, [approved, user.maker, reloadUser]);

  if (loading && !data) return <AccountPageSkeleton label="Loading your claim…" />;
  if (error) {
    return (
      <section className="page container page-narrow">
        <ErrorState error={error} title="Your claim could not load" onRetry={reload} level={1} />
      </section>
    );
  }

  return (
    <section className="page container page-medium appear">
      <h1 className="page-title">My claim</h1>
      {!claim && !user.maker && (
        <EmptyState title="No claim yet">Open your company's page on ArchMakers and choose "Claim this listing".</EmptyState>
      )}
      {user.maker && (
        <div className="state">
          <h2 className="state-title">Approved</h2>
          <p className="state-text wrap-anywhere">{user.maker.name} is yours. Fill in what you offer, so matching requests reach you.</p>
          <Link className="button button-primary" to="/maker/listing">Go to My listing</Link>
        </div>
      )}
      {!user.maker && claim?.status === 'pending' && (
        <div className="state" role="status">
          <h2 className="state-title wrap-anywhere">We're checking your claim for {claim.maker.name}</h2>
          <p className="state-text">
            Sent on {formatMoment(claim.createdAt)}. We contact the company on its public phone number or email to confirm it's you. You'll
            see the answer on this page.
          </p>
          <button type="button" className="button button-secondary" onClick={reload} disabled={loading}>
            {loading ? 'Checking…' : 'Check again'}
          </button>
        </div>
      )}
      {!user.maker && claim?.status === 'rejected' && (
        <div className="state">
          <h2 className="state-title wrap-anywhere">We couldn't confirm this claim for {claim.maker.name}</h2>
          <p className="state-text">
            Decided on {formatMoment(claim.decidedAt)}. If this is your company, open its page and claim it again, or open the page of
            another company you own.
          </p>
          <Link className="button button-secondary" to={`/makers/${claim.maker.slug}`}>Open the company page</Link>
        </div>
      )}
    </section>
  );
}
