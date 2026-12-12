// The request's details, shown to the architect and to the makers it was sent to.
import { BUDGET_LABELS, CATEGORY_LABELS, DELIVERY_LABELS, formatDate, inDays, scaleLabel } from '../../utils/format.js';

export default function RequestSummary({ request }) {
  return (
    <div className="card">
      <dl className="details">
        <div>
          <dt>Type</dt>
          <dd>{CATEGORY_LABELS[request.category]}</dd>
        </div>
        <div>
          <dt>Scale</dt>
          <dd>{scaleLabel(request.scale)}</dd>
        </div>
        <div>
          <dt>Needed by</dt>
          <dd>
            {formatDate(request.deadline)} <span className="muted">({inDays(request.deadline)})</span>
          </dd>
        </div>
        <div>
          <dt>Budget</dt>
          <dd>{BUDGET_LABELS[request.budgetRange]}</dd>
        </div>
        <div>
          <dt>Delivery</dt>
          <dd>{DELIVERY_LABELS[request.deliveryMethod]}</dd>
        </div>
        <div>
          <dt>Material and colour</dt>
          <dd>{request.materialColour ?? <span className="muted">Not given</span>}</dd>
        </div>
        <div>
          <dt>Approximate size</dt>
          <dd>{request.approximateSize ?? <span className="muted">Not given</span>}</dd>
        </div>
        <div className="details-wide">
          <dt>Notes</dt>
          <dd className="pre-wrap">{request.notes ?? <span className="muted">None</span>}</dd>
        </div>
        <div className="details-wide">
          <dt>3D file</dt>
          <dd>
            {request.fileAvailable ? (
              <a className="wrap-anywhere" href={`/api/requests/${request.id}/file`} download>
                Download {request.fileName}
              </a>
            ) : (
              <span className="muted">The file was deleted (files are kept for 60 days).</span>
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}
