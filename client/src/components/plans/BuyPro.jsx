// Choose monthly or yearly, then pay (docs/flow-3.md, steps 3 and 4a).
// Prices and dates come from the API. There are no card fields: a real payment
// provider will use its own page.
import { useState } from 'react';
import { api } from '../../api/client.js';
import { formatEuro, formatMoment } from '../../utils/format.js';
import { Notice } from '../ui/States.jsx';

const PERIOD_LABELS = { monthly: 'Monthly', yearly: 'Yearly' };
const each = { monthly: 'a month', yearly: 'a year, two months free' };

export default function BuyPro({ plan, title, buttonLabel, onPaid, onConflict }) {
  // After a failed payment the plan they already had is chosen
  const [period, setPeriod] = useState(plan.paymentProblem ? plan.current.billingPeriod : null);
  const [outcome, setOutcome] = useState('success');
  const [error, setError] = useState(null); // nothing chosen
  const [refused, setRefused] = useState(null);
  const [paying, setPaying] = useState(false);
  const offer = plan.offers.find((o) => o.billingPeriod === period);

  async function pay(event) {
    event.preventDefault();
    setRefused(null);
    if (!period) return setError('Choose monthly or yearly.');
    setPaying(true);
    try {
      const json = { billing_period: period, ...(plan.payment.test && { test_outcome: outcome }) };
      const saved = await api('/api/maker/subscription', { method: 'POST', json });
      onPaid(saved.plan);
    } catch (err) {
      setPaying(false);
      if (err.status === 409) return onConflict(err.message); // paid in another tab
      setError(err.fields?.billing_period ?? null);
      setRefused(err.fields?.billing_period ? null : err.message);
    }
  }

  return (
    <section aria-labelledby="buy-title">
      <h2 id="buy-title" className="section-heading">{title}</h2>
      {!plan.payment.available ? (
        <Notice>Payment isn't available yet.</Notice>
      ) : (
        <form className="form card" onSubmit={pay} noValidate>
          <fieldset className="field" aria-describedby={error ? 'period-error' : undefined}>
            <legend className="field-label">How do you want to pay?</legend>
            <ul className="maker-choices">
              {plan.offers.map((o) => (
                <li key={o.billingPeriod}>
                  <label className={`maker-choice${period === o.billingPeriod ? ' is-checked' : ''}`}>
                    <input
                      type="radio"
                      name="billing_period"
                      checked={period === o.billingPeriod}
                      onChange={() => {
                        setPeriod(o.billingPeriod);
                        setError(null);
                      }}
                    />
                    <span>
                      <span className="maker-name">{PERIOD_LABELS[o.billingPeriod]}</span>
                      <span className="list-meta">{formatEuro(o.priceCents)} {each[o.billingPeriod]}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            {error && <p className="field-error" id="period-error" role="alert">{error}</p>}
          </fieldset>

          {offer && (
            <dl className="details">
              <div><dt>Price</dt><dd>{formatEuro(offer.priceCents)}</dd></div>
              <div><dt>First day</dt><dd>{formatMoment(offer.startsAt)}</dd></div>
              <div><dt>Last day</dt><dd>{formatMoment(offer.endsAt)}</dd></div>
            </dl>
          )}

          {plan.payment.test && (
            <fieldset className="field test-payment">
              <legend className="field-label">Test payment. No money moves.</legend>
              <div className="choice-row">
                {[['success', 'Succeeds'], ['fail', 'Fails']].map(([value, label]) => (
                  <label key={value} className="choice">
                    <input type="radio" name="test_outcome" checked={outcome === value} onChange={() => setOutcome(value)} />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {refused && <Notice kind="error">{refused}</Notice>}
          <button className="button button-primary" type="submit" disabled={paying}>{paying ? 'Paying…' : buttonLabel}</button>
        </form>
      )}
    </section>
  );
}
