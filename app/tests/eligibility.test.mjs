import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const L = require('../shared/eligibility.js');

const TODAY = '2026-12-08';
const PROFILE = { plan: 'pro', region: null, billing: null, role: null, subTier: null };

function offer(overrides = {}) {
  return Object.assign({
    plan: 'pro',
    verifyStatus: 'confirmed',
    sourceIndexes: [0],
    limitText: null
  }, overrides);
}

function benefit(offers, options = {}) {
  return {
    id: 'test-benefit',
    name: '测试权益',
    oneLiner: '一句话',
    description: '描述',
    firstStep: '第一步',
    category: '聊天与模型',
    keywords: [],
    entryUrl: 'https://gemini.google.com/app',
    entryType: 'open',
    sources: [
      {
        url: 'https://support.google.com/x',
        label: '来源',
        verifiedAt: options.verifiedAt || '2026-12-01'
      }
    ],
    offers
  };
}

function stateOf(offers, profile = PROFILE, options = {}) {
  return L.evaluateBenefit(benefit(offers, options), profile, TODAY);
}

test('已核实、信息完整、来源新鲜：匹配', () => {
  const result = stateOf([offer()]);
  assert.equal(result.state, 'match');
  assert.equal(result.matched.length, 1);
  assert.equal(result.confirm.length, 0);
});

test('套餐不同：不出现在我的权益', () => {
  const result = stateOf([offer({ plan: 'ultra' })]);
  assert.equal(result.state, 'hidden');
});

test('未填写地区而规则限地区：进入需确认，并说明原因', () => {
  const result = stateOf([offer({ regions: ['US', 'CA'] })]);
  assert.equal(result.state, 'confirm');
  assert.match(result.confirm[0].reasons.join(' '), /地区/);
});

test('地区明确冲突：不显示', () => {
  const profile = Object.assign({}, PROFILE, { region: 'CN' });
  const result = stateOf([offer({ regions: ['US', 'CA'] })], profile);
  assert.equal(result.state, 'hidden');
});

test('地区明确满足：匹配', () => {
  const profile = Object.assign({}, PROFILE, { region: 'US' });
  assert.equal(stateOf([offer({ regions: ['US', 'CA'] })], profile).state, 'match');
});

test('试用用户遇到仅限付费的规则：不适用，不显示', () => {
  const profile = Object.assign({}, PROFILE, { billing: 'trial' });
  assert.equal(stateOf([offer({ billing: ['paid'] })], profile).state, 'hidden');
});

test('付费用户遇到仅限试用的规则：不适用；试用用户匹配', () => {
  const paid = Object.assign({}, PROFILE, { billing: 'paid' });
  assert.equal(stateOf([offer({ billing: ['trial'] })], paid).state, 'hidden');
  const trial = Object.assign({}, PROFILE, { billing: 'trial' });
  assert.equal(stateOf([offer({ billing: ['trial'] })], trial).state, 'match');
});

test('付费方式未填写：进入需确认，不推断资格', () => {
  const result = stateOf([offer({ billing: ['paid'] })]);
  assert.equal(result.state, 'confirm');
  assert.match(result.confirm[0].reasons.join(' '), /付费方式/);
});

test('家庭成员遇到仅限主账号的规则：不显示；主账号匹配', () => {
  const family = Object.assign({}, PROFILE, { role: 'family' });
  assert.equal(stateOf([offer({ roles: ['owner'] })], family).state, 'hidden');
  const owner = Object.assign({}, PROFILE, { role: 'owner' });
  assert.equal(stateOf([offer({ roles: ['owner'] })], owner).state, 'match');
});

test('家庭成员遇到允许家庭的规则：匹配', () => {
  const family = Object.assign({}, PROFILE, { role: 'family' });
  assert.equal(stateOf([offer({ roles: ['owner', 'family'] })], family).state, 'match');
});

test('子档未填写：进入需确认；子档不符：不显示；子档相符：匹配', () => {
  const unknown = stateOf([offer({ variants: ['pro'] })]);
  assert.equal(unknown.state, 'confirm');
  assert.match(unknown.confirm[0].reasons.join(' '), /子档/);

  const mismatch = Object.assign({}, PROFILE, { subTier: 'pro-student' });
  assert.equal(stateOf([offer({ variants: ['pro'] })], mismatch).state, 'hidden');

  const match = Object.assign({}, PROFILE, { subTier: 'pro' });
  assert.equal(stateOf([offer({ variants: ['pro'] })], match).state, 'match');
});

test('规则仍待官方核实：进入需确认', () => {
  const result = stateOf([offer({ verifyStatus: 'unknown' })]);
  assert.equal(result.state, 'confirm');
  assert.match(result.confirm[0].reasons.join(' '), /待 Google 官方核实/);
});

test('存在无法自动判断的额外条件：进入需确认', () => {
  const result = stateOf([offer({ extraRequirements: '需绑定 Google Cloud 项目' })]);
  assert.equal(result.state, 'confirm');
  assert.match(result.confirm[0].reasons.join(' '), /需人工确认/);
});

test('额外条件支持数组', () => {
  const result = stateOf([offer({ extraRequirements: ['条件一', '条件二'] })]);
  assert.equal(result.state, 'confirm');
  assert.equal(result.confirm[0].reasons.length, 2);
});

test('来源超过 30 天：待复核，不进入匹配', () => {
  const stale = stateOf([offer()], PROFILE, { verifiedAt: '2026-10-01' });
  assert.equal(stale.state, 'confirm');
  assert.match(stale.confirm[0].reasons.join(' '), /待复核/);

  const exactly30 = stateOf([offer()], PROFILE, { verifiedAt: '2026-11-08' });
  assert.equal(exactly30.state, 'match');

  const day31 = stateOf([offer()], PROFILE, { verifiedAt: '2026-11-07' });
  assert.equal(day31.state, 'confirm');
});

test('规则关联来源中只要有一条新鲜，就不算待复核', () => {
  const b = benefit([offer({ sourceIndexes: [0, 1] })]);
  b.sources = [
    { url: 'https://support.google.com/x', label: '旧来源', verifiedAt: '2026-09-01' },
    { url: 'https://support.google.com/y', label: '新来源', verifiedAt: '2026-12-01' }
  ];
  const result = L.evaluateBenefit(b, PROFILE, TODAY);
  assert.equal(result.state, 'match');
});

test('同一权益不同套餐额度：按资料命中对应规则', () => {
  const b = benefit([
    offer({ plan: 'plus', limitText: '200 GB' }),
    offer({ plan: 'pro', limitText: '2 TB' }),
    offer({ plan: 'ultra', limitText: '30 TB' })
  ]);
  const result = L.evaluateBenefit(b, PROFILE, TODAY);
  assert.equal(result.state, 'match');
  assert.equal(result.matched.length, 1);
  assert.equal(result.matched[0].offer.limitText, '2 TB');
  assert.equal(result.matched[0].offer.plan, 'pro');
});

test('未知额度保持 null，不解释成不限', () => {
  const result = stateOf([offer({ limitText: null })]);
  assert.equal(result.matched[0].offer.limitText, null);
});

test('未写某维度表示没有已知额外限制', () => {
  const result = stateOf([offer()], Object.assign({}, PROFILE, { region: null, billing: null, role: null }));
  assert.equal(result.state, 'match');
});

test('同一权益同时有匹配与需确认规则：归入匹配，仅展示满足的规则', () => {
  const result = stateOf([
    offer({ plan: 'pro' }),
    offer({ plan: 'ultra', regions: ['US'] })
  ]);
  assert.equal(result.state, 'match');
  assert.equal(result.matched.length, 1);
  assert.equal(result.confirm.length, 0);
});

test('全部规则冲突：不显示', () => {
  const result = stateOf([offer({ plan: 'plus' }), offer({ plan: 'ultra' })]);
  assert.equal(result.state, 'hidden');
  assert.equal(result.matched.length + result.confirm.length, 0);
});

test('未设置套餐：不参与我的权益', () => {
  const result = L.evaluateBenefit(benefit([offer()]), null, TODAY);
  assert.equal(result.state, 'hidden');
});

test('来源日期边界与未来日期处理', () => {
  assert.equal(L.isSourceStale('2026-11-08', '2026-12-08'), false);
  assert.equal(L.isSourceStale('2026-11-07', '2026-12-08'), true);
  assert.equal(L.isSourceStale('bad-date', '2026-12-08'), true);
  assert.equal(L.isSourceStale('2027-01-01', '2026-12-08'), false);
});

test('planSummary 按 Plus / Pro / Ultra 顺序输出', () => {
  assert.deepEqual(
    L.planSummary([offer({ plan: 'ultra' }), offer({ plan: 'plus' })]),
    ['plus', 'ultra']
  );
});
