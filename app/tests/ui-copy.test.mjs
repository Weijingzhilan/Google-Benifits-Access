import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const L = require('../shared/eligibility.js');
const CV = require('../shared/category-visuals.js');
const official = require('../../data/benefits.json');

const appSource = fs.readFileSync(
  fileURLToPath(new URL('../renderer/app.js', import.meta.url)),
  'utf8'
);

test('卡片与详情的额度标签统一为「额度/限制：」', () => {
  assert.equal(L.LIMIT_LABEL, '额度/限制：');
  assert.match(appSource, /L\.LIMIT_LABEL/);
  assert.doesNotMatch(appSource, /['"]额度：/);
});

test('entryType=confirm 的按钮文案始终是「查看资格」，不写成打开功能', () => {
  assert.equal(L.ENTRY_LABELS.confirm, '查看资格');
  assert.doesNotMatch(L.ENTRY_LABELS.confirm, /打开|前往/);
  const confirms = official.benefits.filter((benefit) => benefit.entryType === 'confirm');
  assert.ok(confirms.length > 0, '正式数据应包含 confirm 类条目');
  confirms.forEach((benefit) => {
    assert.equal(L.ENTRY_LABELS[benefit.entryType], '查看资格', benefit.id);
  });
});

test('正式数据的 8 个分类都有图标与配色键', () => {
  L.CATEGORIES.forEach((category) => {
    const meta = CV.meta(category);
    assert.notEqual(meta.key, 'other', category);
    assert.ok(meta.path.length > 10, category);
  });
  const dataCategories = new Set(official.benefits.map((benefit) => benefit.category));
  dataCategories.forEach((category) => {
    assert.notEqual(CV.meta(category).key, 'other', category);
  });
});
