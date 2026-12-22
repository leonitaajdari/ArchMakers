// Rule 6: which requests count for the response rate.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startSeededServer } from '../../testing/flowHelpers.js';

const NOW = '2026-12-01 12:00:00';
let t;
let getResponseRate;
before(async () => {
  t = await startSeededServer();
  ({ getResponseRate } = await import('./responseRate.js'));
});
after(() => t.close());

// Hours before NOW it was sent; hours after sending it was answered / the architect closed it
function add({ sent, answered = null, closed = null }) {
  const time = (hoursAfter) => (hoursAfter === null ? null : new Date(Date.parse(`${NOW.replace(' ', 'T')}Z`) + (hoursAfter - sent) * 36e5).toISOString().slice(0, 19).replace('T', ' '));
  const id = t.db
    .prepare(
      `INSERT INTO quote_requests (architect_id, category, file_path, file_name, scale, deadline, budget_range, status, accepted_at)
       VALUES (1, '3d_printing', 'x', 'x.stl', 200, '2027-01-01', 'over_500', ?, ?) RETURNING id`,
    )
    .get(closed === null ? 'open' : 'accepted', time(closed)).id;
  t.db
    .prepare('INSERT INTO quote_request_recipients (quote_request_id, maker_id, status, sent_at, responded_at) VALUES (?, 1, ?, ?, ?)')
    .run(id, answered === null ? 'sent' : 'declined', time(0), time(answered));
}

test('counts answers within 48 hours, and leaves out what the maker could not answer', () => {
  assert.equal(getResponseRate(1, NOW), null); // no requests at all

  add({ sent: 10 }); // still inside its 48 hours
  add({ sent: 200, closed: 20 }); // closed before the maker's 48 hours were over
  add({ sent: 24 * 91, answered: 1 }); // older than 90 days
  assert.equal(getResponseRate(1, NOW), null);

  add({ sent: 200, answered: 47 });
  assert.deepEqual(getResponseRate(1, NOW), { percent: 100, answered: 1, total: 1 });
  add({ sent: 200, answered: 49 }); // too late
  add({ sent: 200 }); // never answered
  add({ sent: 200, closed: 60 }); // closed only after the 48 hours
  assert.deepEqual(getResponseRate(1, NOW), { percent: 25, answered: 1, total: 4 });
  add({ sent: 5, answered: 1 }); // a quick answer counts at once
  assert.deepEqual(getResponseRate(1, NOW), { percent: 40, answered: 2, total: 5 });
});
