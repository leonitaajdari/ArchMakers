// The maker's plan (docs/flow-3.md, steps 1–6): what they have, what it brought, pay, cancel.
import { useEffect, useRef, useState } from 'react';
import { api } from '../../api/client.js';
import { useApiData } from '../../hooks/useApiData.js';
import CriteriaList from '../../components/makers/CriteriaList.jsx';
import BuyPro from '../../components/plans/BuyPro.jsx';
import { ErrorState, Notice } from '../../components/ui/States.jsx';
import { Loading, PlanPageSkeleton, TextCardShape } from '../../components/ui/Skeleton.jsx';
import { formatEuro, formatMoment } from '../../utils/format.js';

const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const received = (totals) => `${count(totals.requests, 'request')} and ${count(totals.views, 'page view')}`;
const PERIOD = { trial: 'free trial', monthly: 'monthly', yearly: 'yearly' };

// The last period decides whether Pro was cancelled: a cancelled one can be followed by a new one
const isCancelled = (plan) => Boolean((plan.next ?? plan.current)?.cancelled);

function Status({ plan, onCancel, cancelling }) {
  const { current, next } = plan;
  if (plan.level === 'free') {
    return (
      <div className="card">
        <h2 className="card-title">Free</h2>
        <p>Your listing is online. You receive the first {plan.requests.freeLimit} requests of each month.</p>
        <p className="list-meta">This month: {plan.requests.received} of {plan.requests.freeLimit} received.</p>
      </div>
    );
  }
  const trial = current.billingPeriod === 'trial';
  return (
    <div className="card">
      <h2 className="card-title">
        {trial ? `Pro, free until ${formatMoment(current.endsAt)}` : `Pro, ${PERIOD[current.billingPeriod]}`}
      </h2>
      {trial && !next && <p>After that your listing stays online and becomes Free, unless you keep Pro. The trial ends by itself and costs nothing.</p>}
      {next && !next.cancelled && (
        <p>Then Pro {PERIOD[next.billingPeriod]}, {formatEuro(next.priceCents)}, from {formatMoment(next.startsAt)} to {formatMoment(next.endsAt)}.</p>
      )}
      {!trial && !next && !current.cancelled && !plan.paymentProblem && (
        <p>{formatEuro(current.priceCents)}, from {formatMoment(current.startsAt)} to {formatMoment(current.endsAt)}.</p>
      )}
      {isCancelled(plan) && <p>Pro is cancelled. You keep it until {formatMoment(plan.proUntil)}, then your listing becomes Free.</p>}
      {plan.canCancel && (
        <>
          <p className="list-meta">If you cancel, you keep Pro until {formatMoment(plan.proUntil)}. There is no refund for a partly used period.</p>
          <div className="card-actions">
            <button type="button" className="button button-secondary" onClick={onCancel} disabled={cancelling}>
              {cancelling ? 'Cancelling…' : 'Cancel Pro'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

// Loads on its own, so the plan still works when the numbers can't load
function Stats() {
  const { loading, error, data, reload } = useApiData('/api/maker/stats');
  return (
    <section aria-labelledby="stats-title">
      <h2 id="stats-title" className="section-heading">What Pro brought you</h2>
      {loading && !data && <Loading label="Loading your numbers…"><TextCardShape /></Loading>}
      {error && <ErrorState error={error} title="Your numbers could not load" onRetry={reload} />}
      {data && (
        <div className="card">
          {data.stats.trial && <p>Since your trial started on {formatMoment(data.stats.trial.since)}, you received {received(data.stats.trial)}.</p>}
          <p>This month you received {received(data.stats.month)}.</p>
          <p className="list-meta">Your own visits don't count. We save only the number, nothing about the visitor.</p>
        </div>
      )}
    </section>
  );
}

function Comparison({ plan }) {
  const rows = [
    ['Quote requests', `First ${plan.requests.freeLimit} each month`, 'Unlimited'],
    ['Photos', `${plan.freePhotos}`, 'Unlimited'],
    ["Place in the architect's list", 'After Pro', 'First'],
    ['Monthly stats', 'No', 'Yes'],
    ['Verified badge', 'No', 'With approval'],
  ];
  return (
    <section aria-labelledby="compare-title">
      <h2 id="compare-title" className="section-heading">Free and Pro</h2>
      <div className="card">
        <table className="compare">
          <thead>
            <tr><td /><th scope="col">Free</th><th scope="col">Pro</th></tr>
          </thead>
          <tbody>
            {rows.map(([label, free, pro]) => (
              <tr key={label}><th scope="row">{label}</th><td>{free}</td><td>{pro}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function verifiedText({ verified, approved, criteria }) {
  if (verified) return 'Your listing shows the Verified badge.';
  if (approved) return 'We approved your listing. The badge comes back when all four are met again.';
  if (Object.values(criteria).every(Boolean)) return 'All four are met. We now check that your photos show real architecture work.';
  return 'When all four are met, we check that your photos show real architecture work.';
}

export default function PlanPage() {
  const { error, data, reload } = useApiData('/api/maker/plan');
  const [plan, setPlan] = useState(null);
  const [notice, setNotice] = useState(null); // { kind, text }
  const [cancelling, setCancelling] = useState(false);
  const top = useRef(null);
  useEffect(() => {
    if (data) setPlan(data.plan);
  }, [data]);
  // The button that was clicked is gone after paying or cancelling: move focus to the answer
  useEffect(() => {
    if (notice) top.current?.focus();
  }, [notice]);

  if (error && !plan) {
    return (
      <section className="page container page-medium">
        <ErrorState error={error} title="Your plan could not load" onRetry={reload} level={1} />
      </section>
    );
  }
  if (!plan) return <PlanPageSkeleton />;

  const conflict = (text) => {
    setNotice({ kind: 'error', text });
    reload(); // the plan changed in another tab: show the real one
  };
  const paid = (saved) => {
    setPlan(saved);
    setNotice({ kind: 'info', text: `Pro is active until ${formatMoment(saved.proUntil)}.` });
  };
  async function cancel() {
    setCancelling(true);
    try {
      const saved = await api('/api/maker/subscription/cancel', { method: 'POST' });
      setPlan(saved.plan);
      setNotice({ kind: 'info', text: 'Pro is cancelled.' });
    } catch (err) {
      if (err.status === 409) conflict(err.message);
      else setNotice({ kind: 'error', text: err.message });
    } finally {
      setCancelling(false);
    }
  }

  const problem = plan.paymentProblem;
  const free = plan.level === 'free';
  const buy = plan.canBuy && (
    <BuyPro
      plan={plan}
      title={problem ? 'Pay now' : free ? 'Upgrade to Pro' : 'Keep Pro'}
      buttonLabel={problem ? 'Pay now' : free ? 'Pay and upgrade to Pro' : 'Pay and keep Pro'}
      onPaid={paid}
      onConflict={conflict}
    />
  );
  const buyFirst = problem || plan.trialEnding;

  return (
    <section className="page container page-medium appear">
      <h1 className="page-title plan-title" ref={top} tabIndex={-1}>My plan</h1>
      {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}
      {problem && (
        <Notice kind="error">
          Your payment on {formatMoment(problem.failedAt)} failed. Pay by {formatMoment(problem.payBy)} to keep Pro.
        </Notice>
      )}
      {free && plan.requests.missed > 0 && (
        <Notice>You missed {count(plan.requests.missed, 'request')} this month. Upgrade to Pro to receive every request.</Notice>
      )}
      <Status plan={plan} onCancel={cancel} cancelling={cancelling} />
      {buyFirst && buy}
      {!free && <Stats />}
      {!buyFirst && buy}
      <Comparison plan={plan} />
      <section aria-labelledby="verified-title">
        <h2 id="verified-title" className="section-heading">Verified badge</h2>
        <div className="card">
          <p>{verifiedText(plan.verification)}</p>
          <CriteriaList criteria={plan.verification.criteria} />
        </div>
      </section>
    </section>
  );
}
