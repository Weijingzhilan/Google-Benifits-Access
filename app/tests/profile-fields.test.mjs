import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const P = require('../shared/profile-fields.js');
const official = require('../../data/benefits.json');

test('子档选项由正式数据的 variants 推导，并为每个套餐按容量顺序排列', () => {
  assert.deepEqual(P.variantsForPlan(official.benefits, 'plus'), ['400gb', '2tb']);
  assert.deepEqual(P.variantsForPlan(official.benefits, 'pro'), ['5tb', '10tb']);
  assert.deepEqual(P.variantsForPlan(official.benefits, 'ultra'), ['5x', '20x']);
  assert.deepEqual(P.variantsForPlan(official.benefits, null), []);
});

test('子档显示名友好，不再直接展示 5tb 这类约定值', () => {
  assert.equal(P.subTierLabel('400gb'), '400 GB');
  assert.equal(P.subTierLabel('2tb'), '2 TB');
  assert.equal(P.subTierLabel('5tb'), '5 TB');
  assert.equal(P.subTierLabel('10tb'), '10 TB');
  assert.equal(P.subTierLabel('5x'), '5x');
  assert.equal(P.subTierLabel('20x'), '20x');
  assert.equal(P.subTierLabel(null), '');
});

test('规范旧值可保留，错档与未知值归一为不确定', () => {
  const plus = P.variantsForPlan(official.benefits, 'plus');
  const pro = P.variantsForPlan(official.benefits, 'pro');
  assert.equal(P.normalizeSubTier('400gb', plus), '400gb');
  assert.equal(P.normalizeSubTier(' 5tb ', pro), '5tb');
  assert.equal(P.normalizeSubTier('5tb', plus), null);
  assert.equal(P.normalizeSubTier('400gb', pro), null);
  assert.equal(P.normalizeSubTier('unlimited', pro), null);
  assert.equal(P.normalizeSubTier('', pro), null);
  assert.equal(P.normalizeSubTier(null, pro), null);
});
