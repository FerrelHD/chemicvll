import assert from 'node:assert';
import {
  createDefaultPrepChecklist,
  getPrepProgress,
  isMissingColumnError,
  isPrepDataEmpty,
  normalizePrepData,
} from '../career-prep';

console.log('Testing Career Interview Prep Helpers...');

// Test 1: Default checklist & normalization
const defaults = createDefaultPrepChecklist();
assert.strictEqual(defaults.length, 4);
assert.ok(defaults.every((item) => !item.done && item.label.length > 0));

const normalizedEmpty = normalizePrepData(null);
assert.strictEqual(normalizedEmpty.company_research, '');
assert.deepStrictEqual(normalizedEmpty.questions_to_ask, []);
assert.deepStrictEqual(normalizedEmpty.checklist, []);
assert.strictEqual(isPrepDataEmpty(normalizedEmpty), true);
console.log('Test 1 Passed: Default checklist and null normalization work');

// Test 2: Progress calculation & filtering blank items
const sample = normalizePrepData({
  company_research: 'Fintech series B fokus QRIS',
  questions_to_ask: ['  Apa ekspektasi 90 hari pertama?  ', ''],
  checklist: [
    { id: 'c1', label: 'Review JD', done: true },
    { id: 'c2', label: 'Latihan System Design', done: false },
    { id: '', label: '   ', done: false },
  ],
});
assert.strictEqual(sample.questions_to_ask.length, 1);
assert.strictEqual(sample.questions_to_ask[0], 'Apa ekspektasi 90 hari pertama?');
assert.strictEqual(sample.checklist.length, 2);
assert.strictEqual(isPrepDataEmpty(sample), false);

const progress = getPrepProgress(sample);
assert.deepStrictEqual(progress, { completed: 1, total: 2, hasContent: true });
console.log('Test 2 Passed: Prep normalization & progress tracking work');

// Test 3: Missing column detection for Postgres 42703 & PostgREST PGRST204
assert.strictEqual(
  isMissingColumnError(
    { code: 'PGRST204', message: "Could not find the 'prep_data' column of 'career_pipelines' in the schema cache" },
    'prep_data'
  ),
  true
);
assert.strictEqual(
  isMissingColumnError(
    { code: '42703', message: 'column career_pipelines.prep_data does not exist' },
    'prep_data'
  ),
  true
);
assert.strictEqual(
  isMissingColumnError({ code: '23505', message: 'duplicate key value' }, 'prep_data'),
  false
);
assert.strictEqual(isMissingColumnError(null, 'prep_data'), false);
console.log('Test 3 Passed: isMissingColumnError detects schema lag cleanly');

console.log('All Career Interview Prep tests passed successfully!');
