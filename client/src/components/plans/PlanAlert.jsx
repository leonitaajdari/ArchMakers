// One line in the inbox when the maker should look at the plan (docs/flow-3.md, steps 2 and 6).
import { Link } from 'react-router';
import { useApiData } from '../../hooks/useApiData.js';
import { formatMoment } from '../../utils/format.js';
import { Notice } from '../ui/States.jsx';

export default function PlanAlert() {
  const { data } = useApiData('/api/maker/plan');
  const plan = data?.plan;
  // If the plan can't load, the inbox still works. My plan shows the error.
  if (plan?.paymentProblem) {
    return (
      <Notice kind="error">
        Your payment on {formatMoment(plan.paymentProblem.failedAt)} failed. Pay by {formatMoment(plan.paymentProblem.payBy)} to keep Pro.{' '}
        <Link className="notice-link" to="/maker/plan">Pay now</Link>
      </Notice>
    );
  }
  if (plan?.trialEnding) {
    return (
      <Notice>
        Your free Pro months end on {formatMoment(plan.current.endsAt)}. <Link className="notice-link" to="/maker/plan">Keep Pro</Link>
      </Notice>
    );
  }
  return null;
}
