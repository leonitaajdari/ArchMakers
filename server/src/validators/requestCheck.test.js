// Tests for the fixed checks (rule 16). Run with: npm test (in server/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runFixedChecks, fileExtension, cleanArchieReview } from './requestCheck.js';

// Thursday 10 December 2026 → earliest deadline Tuesday 15 December
// (Fri 11, Mon 14, Tue 15 are the 3 working days).
const TODAY = '2026-12-10';

const completeFields = {
  category: '3d_printing',
  scale: 200,
  deadline: '2026-12-18',
  budget_range: '250_500',
  material_colour: 'white resin',
  approximate_size: '40 x 40 cm',
  delivery_method: 'pickup',
  notes: 'Competition model for the Leipzig jury. Pickup in Leipzig.',
};
const stlFile = { name: 'wettbewerb-leipzig-lageplan.stl', size: 4_200_000 };

const codes = (result) => result.problems.map((p) => `${p.field}:${p.code}`);

test('a complete request passes with no problems', () => {
  const result = runFixedChecks({ fields: completeFields, file: stlFile, today: TODAY });
  assert.equal(result.ok, true);
  assert.deepEqual(result.problems, []);
});

test('no file uploaded is a problem', () => {
  const result = runFixedChecks({ fields: completeFields, file: null, today: TODAY });
  assert.equal(result.ok, false);
  assert.deepEqual(codes(result), ['file:file_missing']);
});

test('only STL, OBJ and 3MF are accepted, in any letter case', () => {
  for (const name of ['site.stl', 'SITE.STL', 'site.obj', 'site.3mf']) {
    const result = runFixedChecks({ fields: completeFields, file: { name, size: 10 }, today: TODAY });
    assert.equal(result.ok, true, name);
  }
  for (const name of ['site.dwg', 'site.stl.zip', 'site', 'site.pdf']) {
    const result = runFixedChecks({ fields: completeFields, file: { name, size: 10 }, today: TODAY });
    assert.deepEqual(codes(result), ['file:file_type'], name);
  }
});

test('an empty file (0 bytes) is a problem', () => {
  const result = runFixedChecks({ fields: completeFields, file: { name: 'site.stl', size: 0 }, today: TODAY });
  assert.deepEqual(codes(result), ['file:file_empty']);
});

test('every missing required field is listed', () => {
  const result = runFixedChecks({ fields: {}, file: stlFile, today: TODAY });
  assert.deepEqual(codes(result), [
    'category:required_missing',
    'scale:required_missing',
    'deadline:required_missing',
    'budget_range:required_missing',
  ]);
});

test('invalid values count as missing', () => {
  const fields = { ...completeFields, category: 'cnc_milling', scale: -200, budget_range: 'cheap' };
  const result = runFixedChecks({ fields, file: stlFile, today: TODAY });
  assert.deepEqual(codes(result), [
    'category:required_missing',
    'scale:required_missing',
    'budget_range:required_missing',
  ]);
});

test('the earliest allowed deadline passes, the day before does not', () => {
  const onTime = runFixedChecks({ fields: { ...completeFields, deadline: '2026-12-15' }, file: stlFile, today: TODAY });
  assert.equal(onTime.ok, true);

  const tooEarly = runFixedChecks({ fields: { ...completeFields, deadline: '2026-12-14' }, file: stlFile, today: TODAY });
  assert.deepEqual(codes(tooEarly), ['deadline:deadline_too_early']); // only one deadline problem, not also "missing"
  assert.match(tooEarly.problems[0].message, /Tuesday, 15 December 2026/);
});

test('public holidays are not working days (Christmas)', () => {
  // Tuesday 22 December 2026: Wed 23, Thu 24, then 25–27 are a holiday and a weekend → Mon 28.
  const result = runFixedChecks({ fields: { ...completeFields, deadline: '2026-12-25' }, file: stlFile, today: '2026-12-22' });
  assert.deepEqual(codes(result), ['deadline:deadline_too_early']);
  assert.match(result.problems[0].message, /Monday, 28 December 2026/);
});

test('a date that does not exist counts as missing', () => {
  const result = runFixedChecks({ fields: { ...completeFields, deadline: '2027-02-30' }, file: stlFile, today: TODAY });
  assert.deepEqual(codes(result), ['deadline:required_missing']);
});

test('several problems are reported together, file first', () => {
  const result = runFixedChecks({ fields: { ...completeFields, scale: null, deadline: '2026-12-11' }, file: null, today: TODAY });
  assert.deepEqual(codes(result), ['file:file_missing', 'scale:required_missing', 'deadline:deadline_too_early']);
});

test('long German file names are kept as they are in the message', () => {
  const name = 'Modellbau-Krasniqi-Dervishaj-GmbH_Wettbewerb-Hafencity-Hamburg_Lageplan_1-500_final_v3.dwg';
  const result = runFixedChecks({ fields: completeFields, file: { name, size: 10 }, today: TODAY });
  assert.match(result.problems[0].message, new RegExp(name.replace(/[.]/g, '\\.')));
});

test('fileExtension', () => {
  assert.equal(fileExtension('a.STL'), 'stl');
  assert.equal(fileExtension('a.stl.zip'), 'zip');
  assert.equal(fileExtension('noextension'), '');
});

// ---- cleanArchieReview: never trust the model's reply as it is ----

test('Archie says ok → no problems', () => {
  assert.deepEqual(cleanArchieReview({ status: 'ok', problems: [] }), []);
  // "ok" wins even if Archie listed something by mistake
  assert.deepEqual(cleanArchieReview({ status: 'ok', problems: [{ field: 'scale', message: 'x' }] }), []);
});

test('Archie problems are kept, trimmed and limited to known fields', () => {
  const review = {
    status: 'needs_changes',
    problems: [
      { field: 'scale', message: '  A city block at 1:50 would be about 6 m wide. Did you mean 1:500?  ' },
      { field: 'price', message: 'This will cost about €400.' }, // not a form field
      { field: 'notes', message: '' }, // empty message
    ],
  };
  assert.deepEqual(cleanArchieReview(review), [
    { field: 'scale', message: 'A city block at 1:50 would be about 6 m wide. Did you mean 1:500?' },
  ]);
});

test('Archie: at most 5 problems, one per field, long messages cut', () => {
  const fields = ['file', 'category', 'scale', 'scale', 'material_colour', 'approximate_size', 'delivery_method', 'notes'];
  const review = { status: 'needs_changes', problems: fields.map((field) => ({ field, message: 'x'.repeat(1000) })) };
  const problems = cleanArchieReview(review);
  assert.deepEqual(problems.map((p) => p.field), ['file', 'category', 'scale', 'material_colour', 'approximate_size']);
  assert.equal(problems[0].message.length, 300);
});

test('an unusable Archie reply gives null', () => {
  assert.equal(cleanArchieReview(null), null);
  assert.equal(cleanArchieReview({ status: 'maybe', problems: [] }), null);
  assert.equal(cleanArchieReview({ status: 'needs_changes' }), null);
});
