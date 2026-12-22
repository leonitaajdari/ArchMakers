// Shared steps for the Flow 2 and 3 tests: seed, sign in, send a request, make pictures.
import assert from 'node:assert/strict';
import { startTestServer } from './testServer.js';
import { earliestDeadline, todayInBerlin } from '../validators/quoteRequest.js';

export const PASSWORD = 'archmakers-dev'; // dev seed password
const plusDays = (iso, days) => new Date(Date.parse(iso) + days * 864e5).toISOString().slice(0, 10);
const earliest = earliestDeadline(todayInBerlin()); // relative to today, so tests never go stale
export const deadline = plusDays(earliest, 14);
export const deliveryDate = plusDays(earliest, 7);

export async function startSeededServer() {
  const t = await startTestServer();
  const { seedDevData } = await import('../db/seed.js');
  await seedDevData(t.db);

  const signedIn = async (email) => {
    const client = t.client();
    assert.equal((await client.signIn(email, PASSWORD)).status, 200);
    return client;
  };
  // Without the "close" status check: tests also want to see refusals
  const sendRequest = (architect, makerIds, overrides = {}) => {
    const form = new FormData();
    const fields = { category: '3d_printing', scale: '200', deadline, budget_range: '250_500', makerIds: makerIds.join(','), ...overrides };
    for (const [name, value] of Object.entries(fields)) form.append(name, value);
    form.append('file', new Blob(['solid test']), 'wettbewerb-leipzig.stl');
    return architect.post('/api/requests', form);
  };
  const makerId = (slug) => t.db.prepare('SELECT id FROM makers WHERE slug = ?').get(slug).id;
  return { ...t, signedIn, sendRequest, makerId };
}

// The smallest thing our check accepts as a PNG: the real first bytes
export const pngBlob = () => new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13])]);
export function photoForm(blob = pngBlob(), name = 'model.png', caption) {
  const form = new FormData();
  form.append('photo', blob, name);
  if (caption) form.append('caption', caption);
  return form;
}
