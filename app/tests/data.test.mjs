import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const logic = require('../shared/eligibility.js');
const urlPolicy = require('../shared/url-policy.js');

const dataUrl = new URL('../fixtures/ui/benefits.json', import.meta.url);
const data = JSON.parse(fs.readFileSync(dataUrl, 'utf8'));

test('样例数据符合 v1.2 契约，且全部外链通过安全白名单', () => {
  const result = logic.validateBenefitData(data, { validateUrl: urlPolicy.validate });
  assert.deepEqual(result.errors, []);
  assert.equal(result.ok, true);
});

test('样例与正式数据隔离，并显式标记为非真实权益', () => {
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.sample, true);
  assert.match(data.dataVersion, /sample/i);
});

test('条目 ID 唯一，覆盖全部 8 个场景分类', () => {
  const ids = data.benefits.map((b) => b.id);
  assert.equal(new Set(ids).size, ids.length);
  const categories = new Set(data.benefits.map((b) => b.category));
  for (const category of logic.CATEGORIES) {
    assert.ok(categories.has(category), '缺少分类：' + category);
  }
});

test('每个来源与入口都是 HTTPS 的 google.com 或其子域名', () => {
  for (const benefit of data.benefits) {
    assert.equal(urlPolicy.validate(benefit.entryUrl).ok, true, benefit.id + ' entryUrl');
    for (const source of benefit.sources) {
      assert.equal(urlPolicy.validate(source.url).ok, true, benefit.id + ' source');
      assert.match(source.verifiedAt, /^\d{4}-\d{2}-\d{2}$/);
    }
  }
});

test('未知额度保持 null，不写成无限', () => {
  const gmail = data.benefits.find((b) => b.id === 'gmail-help-me-write');
  assert.ok(gmail.offers.every((o) => o.limitText === null));
});

function makeValidData() {
  return {
    schemaVersion: 1,
    dataVersion: 'test',
    benefits: [
      {
        id: 'a',
        name: 'A',
        oneLiner: '一句话',
        description: '描述',
        firstStep: '第一步',
        category: '聊天与模型',
        keywords: ['k'],
        entryUrl: 'https://gemini.google.com/app',
        entryType: 'open',
        sources: [
          { url: 'https://support.google.com/x', label: '来源', verifiedAt: '2026-12-01' }
        ],
        offers: [
          { plan: 'pro', verifyStatus: 'confirmed', sourceIndexes: [0], limitText: null }
        ]
      }
    ]
  };
}

test('数据校验拒绝常见错误', () => {
  const cases = [
    ['schemaVersion 不是 1', (d) => { d.schemaVersion = 2; }],
    ['缺少名称', (d) => { d.benefits[0].name = ''; }],
    ['分类不在清单内', (d) => { d.benefits[0].category = '其他'; }],
    ['入口不是 google.com', (d) => { d.benefits[0].entryUrl = 'https://evil.example/'; }],
    ['入口为 HTTP', (d) => { d.benefits[0].entryUrl = 'http://gemini.google.com/'; }],
    ['来源日期非法', (d) => { d.benefits[0].sources[0].verifiedAt = '2026-13-01'; }],
    ['套餐非法', (d) => { d.benefits[0].offers[0].plan = 'enterprise'; }],
    ['核实状态非法', (d) => { d.benefits[0].offers[0].verifyStatus = 'maybe'; }],
    ['来源下标越界', (d) => { d.benefits[0].offers[0].sourceIndexes = [3]; }],
    ['没有来源', (d) => { d.benefits[0].sources = []; }],
    ['没有规则', (d) => { d.benefits[0].offers = []; }]
  ];
  for (const [label, mutate] of cases) {
    const copy = JSON.parse(JSON.stringify(makeValidData()));
    mutate(copy);
    const result = logic.validateBenefitData(copy, { validateUrl: urlPolicy.validate });
    assert.equal(result.ok, false, label + ' 应当失败');
    assert.ok(result.errors.length > 0, label + ' 应有错误说明');
  }

  const duplicate = makeValidData();
  duplicate.benefits.push(JSON.parse(JSON.stringify(duplicate.benefits[0])));
  assert.equal(logic.validateBenefitData(duplicate).ok, false);

  assert.equal(logic.validateBenefitData(makeValidData(), { validateUrl: urlPolicy.validate }).ok, true);
});

test('使用入口提示可省略，填写时必须是非空字符串', () => {
  const data = makeValidData();
  const benefit = data.benefits[0];
  delete benefit.firstStep;
  assert.equal(logic.validateBenefitData(data).ok, true);
  benefit.usageHint = '在侧边栏点 Gemini 图标。';
  assert.equal(logic.validateBenefitData(data).ok, true);
  for (const invalidHint of ['  ', null, 1]) {
    benefit.usageHint = invalidHint;
    const result = logic.validateBenefitData(data);
    assert.equal(result.ok, false);
    assert.match(result.errors.join(' '), /usageHint/);
  }
});

test('样例数据在 Pro 资料下产生预期的匹配 / 需确认 / 隐藏分组', () => {
  const profile = { plan: 'pro', region: null, billing: null, role: 'owner', subTier: null };
  const groups = { match: [], confirm: [], hidden: [] };
  for (const benefit of data.benefits) {
    groups[logic.evaluateBenefit(benefit, profile, '2026-12-08').state].push(benefit.id);
  }
  assert.deepEqual(groups.match.sort(), [
    'docs-gemini',
    'drive-storage',
    'gemini-app',
    'gemini-deep-research',
    'gmail-help-me-write',
    'google-one-benefits',
    'google-one-family',
    'notebooklm'
  ]);
  assert.deepEqual(groups.confirm.sort(), [
    'ai-credits',
    'flow',
    'gemini-student-offer',
    'meet-gemini',
    'photos-ai'
  ]);
  assert.deepEqual(groups.hidden, ['code-assist']);
});
