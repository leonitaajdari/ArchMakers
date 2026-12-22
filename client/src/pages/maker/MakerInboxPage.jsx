// Steps 3 and 6 of Flow 1: the requests sent to this maker, and their outcome.
import { Link } from 'react-router';
import { useAuth } from '../../context/AuthContext.jsx';
import { useApiData } from '../../hooks/useApiData.js';
import PlanAlert from '../../components/plans/PlanAlert.jsx';
import { EmptyState, ErrorState } from '../../components/ui/States.jsx';
import { ListShape, Loading } from '../../components/ui/Skeleton.jsx';
import { CATEGORY_LABELS, formatDate, OUTCOME_LABELS, replyByText, scaleLabel } from '../../utils/format.js';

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

      <PlanAlert />
      {loading && !data && <Loading label="Loading your requests…"><ListShape /></Loading>}
      {error && <ErrorState error={error} title="Your inbox could not load" onRetry={reload} />}
      {data && data.requests.length === 0 && (
        <EmptyState title="Your inbox is empty">New quote requests from architects appear here. Replying within 48 hours keeps your response rate high.</EmptyState>
      )}
      {data && data.requests.length > 0 && (
        <ul className="list appear">
          {data.requests.map((request) => (
            <li key={request.id} className="card list-item">
              <div className="list-main">
                <Link className="list-title" to={`/maker/requests/${request.id}`}>
                  {CATEGORY_LABELS[request.category]} · {scaleLabel(request.scale)}
                </Link>
                <p className="list-meta">
                  From {request.architectName} · needed by {formatDate(request.deadline)}
                </p>
                {request.outcome === 'new' && <p className="list-meta">{replyByText(request)}</p>}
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
