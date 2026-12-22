import { Link } from 'react-router';
import { useApiData } from '../../hooks/useApiData.js';
import { EmptyState, ErrorState } from '../../components/ui/States.jsx';
import { ListShape, Loading } from '../../components/ui/Skeleton.jsx';
import { CATEGORY_LABELS, formatDate, scaleLabel } from '../../utils/format.js';

function statusText(request) {
  if (request.status === 'accepted') return `Accepted: ${request.acceptedMakerName}`;
  if (request.quoteCount === 0) return `Waiting for quotes (0 of ${request.makerCount})`;
  return `${request.quoteCount} of ${request.makerCount} quotes in`;
}

// Step 5 of Flow 1 starts here: the architect's own requests.
export default function MyRequestsPage() {
  const { loading, error, data, reload } = useApiData('/api/requests');

  return (
    <section className="page container">
      <div className="page-head">
        <h1 className="page-title">My requests</h1>
        <Link className="button button-primary" to="/requests/new">
          New request
        </Link>
      </div>

      {loading && !data && <Loading label="Loading your requests…"><ListShape /></Loading>}
      {error && <ErrorState error={error} title="Your requests could not load" onRetry={reload} />}
      {data && data.requests.length === 0 && (
        <EmptyState
          title="No requests yet"
          action={
            <Link className="button button-primary" to="/requests/new">
              Send your first request
            </Link>
          }
        >
          Upload your model once and get quotes from up to 5 makers. Most reply within 48 hours.
        </EmptyState>
      )}
      {data && data.requests.length > 0 && (
        <ul className="list appear">
          {data.requests.map((request) => (
            <li key={request.id} className="card list-item">
              <div className="list-main">
                <Link className="list-title" to={`/requests/${request.id}`}>
                  {CATEGORY_LABELS[request.category]} · {scaleLabel(request.scale)}
                </Link>
                <p className="list-meta">
                  <span className="wrap-anywhere">{request.fileName}</span> · needed by {formatDate(request.deadline)}
                </p>
              </div>
              <span className={`badge${request.status === 'accepted' ? ' badge-strong' : ''}`}>{statusText(request)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
