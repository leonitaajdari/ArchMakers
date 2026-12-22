// A request the server can't read is the caller's fault: 4xx with a message, never a 500.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startSeededServer } from '../testing/flowHelpers.js';

let t;
before(async () => {
  t = await startSeededServer();
});
after(() => t.close());

test('a photo upload that breaks off is refused under its field, and nothing is saved', async () => {
  const login = await fetch(`${t.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'druckwerk@archmakers.test', password: 'archmakers-dev' }),
  });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const cutOff = '--x\r\nContent-Disposition: form-data; name="photo"; filename="a.png"\r\nContent-Type: image/png\r\n\r\nhalf a pict';
  for (const [type, body] of [['multipart/form-data; boundary=x', cutOff], ['multipart/form-data', 'no boundary']]) {
    const response = await fetch(`${t.baseUrl}/api/maker/listing/photos`, { method: 'POST', headers: { Cookie: cookie, 'Content-Type': type }, body });
    assert.equal(response.status, 400, type);
    assert.match((await response.json()).fields.photo, /didn't arrive complete/);
  }
  assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM maker_photos').get().n, 0);
  const photoDir = path.join(process.env.UPLOAD_DIR, 'photos');
  assert.equal(fs.existsSync(photoDir) ? fs.readdirSync(photoDir).length : 0, 0);
});

test('a broken address gives 400, and too much JSON 413', async () => {
  const visitor = t.client();
  assert.equal((await visitor.get('/api/makers/%E0%A4%A')).status, 400);
  assert.equal((await visitor.post('/api/auth/register-maker', { name: 'x'.repeat(200_000) })).status, 413);
});
