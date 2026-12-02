const test = require('node:test');
const assert = require('node:assert/strict');
const { stitchCount, validatePattern, generateSpherePattern, STATUS } = require('../src/modules/tejido-verificable');

test('counts increases and decreases with crochet output semantics', () => {
  assert.equal(stitchCount([{ stitch: 'sc', count: 3 }, { stitch: 'inc', count: 2 }]), 7);
  assert.equal(stitchCount([{ stitch: 'sc', count: 4 }, { stitch: 'dec', count: 2 }]), 6);
});

test('does not count turning chains unless explicitly marked', () => {
  assert.equal(stitchCount([{ stitch: 'ch', count: 1 }, { stitch: 'dc', count: 5 }]), 5);
  assert.equal(stitchCount([{ stitch: 'ch', count: 1, countsAsStitch: true }, { stitch: 'dc', count: 5 }]), 6);
});

test('rejects incorrect declared stitch totals', () => {
  const result = validatePattern({
    title: 'Prueba',
    rows: [{ label: 'Vuelta 1', instructions: [{ stitch: 'sc', count: 6 }], expectedStitches: 7 }]
  });
  assert.equal(result.status, STATUS.INVALID);
  assert.match(result.errors[0], /calculated total 6/);
});

test('generates a sphere with arithmetically consistent totals but flags physical review', () => {
  const result = generateSpherePattern({ increaseRounds: 6 });
  assert.equal(result.validation.status, STATUS.NEEDS_REVIEW);
  assert.equal(result.validation.errors.length, 0);
  assert.ok(result.validation.checks.every(check => check.passed));
  assert.equal(result.validation.verification.physicalTested, false);
});

test('rejects unsupported stitch codes instead of guessing', () => {
  assert.throws(() => stitchCount([{ stitch: 'magic', count: 3 }]), /Unsupported stitch/);
});
