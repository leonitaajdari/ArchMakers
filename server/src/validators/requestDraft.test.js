// The number check behind "Draft with AI": measurements and units must survive.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkDraft, findNumbers, removeContacts } from './requestDraft.js';

const pairs = (text) => findNumbers(text).map(({ value, unit }) => [value, unit]);

test('finds numbers with their units, in English and German', () => {
  assert.deepEqual(pairs('40 x 60 cm'), [[40, 'cm'], [60, 'cm']]);
  assert.deepEqual(pairs('Wandstärke 1,5mm, zwei Stück'), [[1.5, 'mm'], [2, null]]);
  assert.deepEqual(pairs('3D printing at 1:200'), [[1, null], [200, null]]);
  assert.deepEqual(pairs('40 x 60'), [[40, null], [60, null]]);
  assert.deepEqual(pairs('12 in white, 4 models'), [[12, null], [4, null]]); // not inches, not metres
  assert.deepEqual(pairs('often weight, achtung'), []); // no number words inside words
});

const check = (notes, description, specifications = {}) =>
  checkDraft({ description, details_to_confirm: [] }, { notes, specifications, contactRemoved: false });

test('the same measurement written slightly differently is fine', () => {
  assert.ok(check('40x60cm, 1,5 mm walls, two copies', 'Size 40 × 60 cm. Walls 1.5 mm. 2 copies.').draft);
  assert.ok(check('white model', 'White model at 1:200.', { scale: '1:200' }).draft);
});

test('an added unit is not', () => {
  assert.ok(check('size 40 x 60', 'Size 40 x 60 cm.').problem);
});

test('contact details go, measurements and dates stay', () => {
  for (const text of ['0.5 mm walls, 40 x 60 x 120 mm', '01.02.2027', '2027-01-15', '1:1000, 100 x 200 x 300 mm', '3 parts, 0,8 mm']) {
    assert.equal(removeContacts(text), text);
  }
  for (const text of ['+49 (0)30 1234567', '0171-2345678', '(030) 123 4567', '0049 30 1234567', 'a.b@c.de', 'www.example.com/x']) {
    assert.equal(removeContacts(text), '[contact removed]', text);
  }
});
