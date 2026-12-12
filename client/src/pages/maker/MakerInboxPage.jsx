// Steps 3 and 6 of Flow 1: the requests sent to this maker, and their outcome.
import { Link } from 'react-router';
import { useAuth } from '../../context/AuthContext.jsx';
import { useApiData } from '../../hooks/useApiData.js';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { CATEGORY_LABELS, formatDate, scaleLabel } from '../../utils/format.js';

export const OUTCOME_LABELS = {
  new: 'New: send your quote',
  waiting: 'Quote sent',
  accepted: 'Accepted',
  not_selected: 'Not selected',
};

export default function MakerInboxPage() {
  const { user } = useAuth();
  const { loading, error, data, reload } = useApiData('/api/maker/requests');

  return (
    <section className="page container">
      <div className="page-head">
        <div>
          <h1 className="page-title">Inbox</h1>
          {user?.maker && <p className="page-intro wrap-anywhere">{user.maker.name}</p>}
        </div>
      </div>

      {loading && !data && <LoadingState label="Loading your requests…" />}
      {error && <ErrorState error={error} title="Your inbox could not load" onRetry={reload} />}
      {data && data.requests.length === 0 && (
        <EmptyState title="Your inbox is empty">New quote requests from architects appear here. Replying within 48 hours keeps your response rate high.</EmptyState>
      )}
      {data && data.requests.length > 0 && (
        <ul className="list">
          {data.requests.map((request) => (
            <li key={request.id} className="card list-item">
              <div className="list-main">
                <Link className="list-title" to={`/maker/requests/${request.id}`}>
                  {CATEGORY_LABELS[request.category]} · {scaleLabel(request.scale)}
                </Link>
                <p className="list-meta">
                  From {request.architectName} · needed by {formatDate(request.deadline)}
                </p>
              </div>
              <span className={`badge${request.outcome === 'new' || request.outcome === 'accepted' ? ' badge-strong' : ''}`}>
                {OUTCOME_LABELS[request.outcome]}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
