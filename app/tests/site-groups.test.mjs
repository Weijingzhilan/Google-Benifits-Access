import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const G = require('../shared/site-groups.js');
const M = require('../shared/site-map.js');
const U = require('../shared/url-policy.js');
const official = require('../../data/benefits.json');
const sample = require('../fixtures/ui/benefits.json');

const PROFILE = { plan: 'pro', region: null, billing: null, role: 'owner', subTier: null };
const TODAY = '2026-12-08';

function all(options = {}) {
  return G.buildGroups(official.benefits, Object.assign({ view: 'all', todayISO: TODAY }, options));
}

test('站点映射覆盖正式与样例数据，且外链合规', () => {
  const officialCheck = M.validate(M.SITES, official.benefits, U.validate);
  const sampleCheck = M.validate(M.SITES, sample.benefits, U.validate);
  assert.equal(officialCheck.ok, true, officialCheck.errors.join('\n'));
  assert.equal(sampleCheck.ok, true, sampleCheck.errors.join('\n'));
});

test('全部权益按网站唯一分组：权益不重复、不遗漏', () => {
  const result = all();
  assert.equal(result.benefitCount, official.benefits.length);
  const seen = new Set();
  result.groups.forEach((group) => {
    group.items.forEach((item) => {
      assert.equal(seen.has(item.benefit.id), false, item.benefit.id + ' 重复出现');
      seen.add(item.benefit.id);
    });
  });
  assert.equal(seen.size, official.benefits.length);
});

test('Gemini 只出现一张卡，长上下文与新功能优先体验同组', () => {
  const result = all();
  const gemini = result.groups.filter((group) => group.id === 'gemini');
  assert.equal(gemini.length, 1);
  const ids = gemini[0].items.map((item) => item.benefit.id);
  assert.ok(ids.includes('gemini-context-1m'));
  assert.ok(ids.includes('gemini-priority'));
  assert.equal(gemini[0].openUrl, 'https://gemini.google.com/app');
});

test('搜索长上下文命中 Gemini 组与命中项', () => {
  const result = all({ query: '长上下文' });
  assert.equal(result.siteCount, 1);
  assert.equal(result.benefitCount, 1);
  assert.equal(result.groups[0].id, 'gemini');
  assert.equal(result.groups[0].items[0].benefit.id, 'gemini-context-1m');
});

test('搜索网站名时保留该组全部可见权益', () => {
  const result = all({ query: 'Gemini' });
  const gemini = result.groups.find((group) => group.id === 'gemini');
  assert.ok(gemini);
  assert.equal(gemini.items.length, 6);
});

test('搜索可组合网站名与权益关键词', () => {
  const result = all({ query: 'Gemini 长上下文' });
  assert.equal(result.siteCount, 1);
  assert.equal(result.groups[0].items.length, 1);
  assert.equal(result.groups[0].items[0].benefit.id, 'gemini-context-1m');
});

test('分类与临时套餐过滤只作用于组内权益', () => {
  const result = all({ category: '聊天与模型', planFilter: 'ultra' });
  result.groups.forEach((group) => {
    group.items.forEach((item) => {
      assert.equal(item.benefit.category, '聊天与模型');
      assert.ok(item.benefit.offers.some((offer) => offer.plan === 'ultra'));
    });
  });
  const gemini = result.groups.find((group) => group.id === 'gemini');
  assert.ok(gemini.items.some((item) => item.benefit.id === 'gemini-context-1m'));
  assert.ok(gemini.items.some((item) => item.benefit.id === 'gemini-priority'));
});

test('我的权益先独立判断资格，再按网站分组，匹配与需确认同组', () => {
  const result = G.buildGroups(official.benefits, {
    view: 'mine', profile: PROFILE, todayISO: TODAY
  });
  const gemini = result.groups.find((group) => group.id === 'gemini');
  assert.ok(gemini.matchedCount > 0);
  assert.ok(gemini.confirmCount > 0);
  assert.equal(gemini.items.length, gemini.matchedCount + gemini.confirmCount);
  const hidden = result.groups.flatMap((group) => group.items)
    .filter((item) => item.evaluation.state === 'hidden');
  assert.equal(hidden.length, 0);
});

test('筛选后不丢失组内匹配/需确认关系', () => {
  const result = G.buildGroups(official.benefits, {
    view: 'mine', profile: PROFILE, todayISO: TODAY, category: '聊天与模型'
  });
  const gemini = result.groups.find((group) => group.id === 'gemini');
  assert.ok(gemini.items.length > 0);
  gemini.items.forEach((item) => {
    assert.equal(item.benefit.category, '聊天与模型');
    assert.notEqual(item.evaluation.state, 'hidden');
  });
  assert.equal(gemini.items.length, gemini.matchedCount + gemini.confirmCount);
});

test('明确不匹配的权益不因收藏而出现', () => {
  const result = G.buildGroups(official.benefits, {
    view: 'mine',
    profile: { plan: 'plus', region: null, billing: null, role: 'owner', subTier: null },
    todayISO: TODAY,
    favorites: ['project-genie']
  });
  const ids = result.groups.flatMap((group) => group.items.map((item) => item.benefit.id));
  assert.equal(ids.includes('project-genie'), false);
});

test('公共帮助与订阅管理域名不把不同产品合并', () => {
  const result = all();
  const flow = result.groups.find((group) => group.id === 'flow');
  const tv = result.groups.find((group) => group.id === 'tv-create-hub');
  const one = result.groups.find((group) => group.id === 'google-one');
  assert.ok(flow.items.some((item) => item.benefit.id === 'flow-music'));
  assert.ok(tv.items.some((item) => item.benefit.id === 'tv-create-hub'));
  assert.ok(one.items.some((item) => item.benefit.id === 'family-sharing'));
  assert.notEqual(flow.id, tv.id);
});

test('同一官方首页只保留一个组打开地址', () => {
  assert.equal(G.sameSiteHome('https://mail.google.com/mail/u/0/', 'https://mail.google.com'), true);
  assert.equal(G.sameSiteHome('https://gemini.google.com/app', 'https://gemini.google.com/app'), true);
  assert.equal(G.sameSiteHome('https://docs.google.com/pics', 'https://docs.google.com'), false);
  assert.equal(G.sameSiteHome('https://support.google.com/googleone/answer/16882689', 'https://one.google.com/ai/credits'), false);
});

test('收藏网站优先，组内收藏权益优先', () => {
  const result = all({ favorites: ['gemini-app', 'search-ai-mode'] });
  assert.equal(result.groups[0].id, 'gemini');
  const gemini = result.groups[0];
  assert.equal(gemini.items[0].benefit.id, 'gemini-app');
  assert.ok(result.groups.findIndex((group) => group.id === 'search') < 5);
});

test('未映射权益回退为独立站点且不提供组打开地址', () => {
  const unknown = Object.assign({}, official.benefits[0], {
    id: 'future-benefit', name: '未来权益', entryUrl: 'https://support.google.com/googleone/answer/999999'
  });
  const result = G.buildGroups([unknown], { view: 'all', todayISO: TODAY });
  assert.equal(result.siteCount, 1);
  assert.equal(result.groups[0].fallback, true);
  assert.equal(result.groups[0].openUrl, null);
});
