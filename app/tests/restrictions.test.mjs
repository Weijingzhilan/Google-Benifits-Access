import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const R = require('../shared/restrictions.js');

function offer(overrides = {}) {
  return Object.assign({ plan: 'pro', verifyStatus: 'confirmed', sourceIndexes: [0] }, overrides);
}

function texts(offers) {
  return R.describeRestrictions(offers).map((tag) => tag.text);
}

test('全部规则都限定同一短地区名单时给出仅限标签', () => {
  assert.deepEqual(texts([offer({ regions: ['US'] }), offer({ plan: 'ultra', regions: ['US'] })]), ['仅限美国']);
});

test('多国短名单压缩为数量，完整名单留在悬停说明', () => {
  const tags = R.describeRestrictions([offer({ regions: ['US', 'CA', 'GB', 'DE', 'AU'] })]);
  assert.equal(tags[0].text, '限 5 个地区');
  assert.match(tags[0].title, /美国/);
});

test('只有部分规则限定地区时不写仅限', () => {
  assert.deepEqual(texts([offer({ regions: ['US'] }), offer({})]), []);
});

test('仅付费、仅本人订阅分别给出标签', () => {
  assert.deepEqual(texts([offer({ billing: ['paid'] })]), ['仅付费订阅']);
  assert.deepEqual(texts([offer({ roles: ['owner'] })]), ['仅本人订阅']);
});

test('试用与付费都可时不算限制', () => {
  assert.deepEqual(texts([offer({ billing: ['trial', 'paid'] })]), []);
});

test('单一套餐的子档限制写出套餐与子档', () => {
  const tags = texts([offer({ plan: 'plus' }), offer({ plan: 'ultra', variants: ['5x', '20x'] })]);
  assert.deepEqual(tags, ['Ultra 需子档 5x / 20x']);
});

test('多套餐子档限制用概括文字', () => {
  assert.deepEqual(texts([
    offer({ plan: 'plus', variants: ['2tb'] }),
    offer({ plan: 'pro', variants: ['5tb'] })
  ]), ['需对应子档']);
});

test('附加条件有专用标签并保留原文说明', () => {
  const tags = R.describeRestrictions([offer({ extraRequirements: ['18 岁以上', '仅英语'] })]);
  assert.equal(tags.length, 1);
  assert.equal(tags[0].text, '有附加条件');
  assert.match(tags[0].title, /18 岁以上/);
});

test('限制标签最多三个，按地区、付费、身份优先', () => {
  const tags = texts([offer({
    regions: ['US'],
    billing: ['paid'],
    roles: ['owner'],
    extraRequirements: '需登录'
  })]);
  assert.deepEqual(tags, ['仅限美国', '仅付费订阅', '仅本人订阅']);
});

test('没有任何明确限制时不生成标签', () => {
  assert.deepEqual(texts([offer({})]), []);
  assert.deepEqual(texts([]), []);
});
