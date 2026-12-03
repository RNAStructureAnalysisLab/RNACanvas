const assert = require('node:assert/strict');
const test = require('node:test');
const {
  Vec3,
  Motif,
  findRMSDSlidingWindow,
  kabschSlidingWindow,
  parseAtomCoordinateData,
} = require('../dist/index.js');

const points = (values) => values.map((x) => new Vec3(x, 0, 0));

test('reports the winning RMSD range when the second input is longer', () => {
  const result = findRMSDSlidingWindow(points([0, 1]), points([9, 0, 1]));
  assert.equal(result.rmsd, 0);
  assert.deepEqual(result.coordinates1Range, { start: 0, length: 2 });
  assert.deepEqual(result.coordinates2Range, { start: 1, length: 2 });
});

test('keeps the earliest range when equal windows tie', () => {
  const result = findRMSDSlidingWindow(points([0]), points([0, 0]));
  assert.deepEqual(result.coordinates2Range, { start: 0, length: 1 });
});

test('returns empty ranges for empty coordinate input', () => {
  const result = findRMSDSlidingWindow([], points([1]));
  assert.equal(result.rmsd, 1000);
  assert.deepEqual(result.coordinates1Range, { start: 0, length: 0 });
  assert.deepEqual(result.coordinates2Range, { start: 0, length: 0 });
});

test('restricts the sliding window to allowed coordinate indices', () => {
  const longer = points([9, 9, 0, 1, 2, 9, 9]);
  const shorter = points([0, 1, 2]);
  const result = findRMSDSlidingWindow(
    shorter,
    longer,
    [0, 1, 2],
    [2, 3, 4],
  );
  assert.equal(result.rmsd, 0);
  assert.deepEqual(result.coordinates1Indices, [0, 1, 2]);
  assert.deepEqual(result.coordinates2Indices, [2, 3, 4]);
});

test('retains coordinate-to-residue mapping and Kabsch window ranges', async () => {
  const atoms = await parseAtomCoordinateData({
    first: [{ '"C1\'"': ['0', '0', '0'] }],
    skipped: [{}],
    third: [{ '"C1\'"': ['1', '0', '0'] }],
  });
  assert.deepEqual(atoms.residueIndices, [0, 2]);

  const first = new Motif('first');
  first.userData.atomInfo = points([0, 1]);
  const second = new Motif('second');
  second.userData.atomInfo = points([9, 0, 1]);
  const result = kabschSlidingWindow(first, second);
  assert.deepEqual(result.coordinates1Range, { start: 0, length: 2 });
  assert.deepEqual(result.coordinates2Range, { start: 1, length: 2 });
});

test('centers translated coordinates before Kabsch scoring', () => {
  const first = new Motif('first');
  first.userData.atomInfo = points([0, 1, 2]);
  const second = new Motif('second');
  second.userData.atomInfo = points([10000, 10001, 10002]);
  const result = kabschSlidingWindow(first, second);
  assert.equal(result.matrix.length, 3);
  assert.ok(result.rmsd < 0.0001);
});

test('Kabsch scoring ignores padded coordinates outside allowed indices', () => {
  const first = new Motif('first');
  first.userData.atomInfo = points([999, 0, 1, 2, 999]);
  const second = new Motif('second');
  second.userData.atomInfo = points([-999, 100, 101, 102, -999]);
  const result = kabschSlidingWindow(first, second, [1, 2, 3], [1, 2, 3]);
  assert.ok(result.rmsd < 0.0001);
  assert.deepEqual(result.coordinates1Indices, [1, 2, 3]);
  assert.deepEqual(result.coordinates2Indices, [1, 2, 3]);
});
