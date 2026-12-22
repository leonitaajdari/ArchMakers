// The Verified criteria with "Met" or "Not yet" in words, never by colour alone.
import { CRITERIA_LABELS } from '../../utils/criteria.js';

export default function CriteriaList({ criteria }) {
  return (
    <ul className="criteria">
      {Object.entries(CRITERIA_LABELS).map(([key, label]) => (
        <li key={key}>
          <span>{label}</span>
          <span className={criteria[key] ? 'badge badge-strong' : 'badge'}>{criteria[key] ? 'Met' : 'Not yet'}</span>
        </li>
      ))}
    </ul>
  );
}
