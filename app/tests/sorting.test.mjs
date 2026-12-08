import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const G = require('../shared/site-groups.js');
const M = require('../shared/site-map.js');
const X = require('../shared/recommend.js');
const official = require('../../data/benefits.json');

const TODAY = '2026-12-08';
const PROFILE = { plan: 'pro', region: null, billing: null, role: 'owner', subTier: null };

function all(options = {}) {
  return G.buildGroups(official.benefits, Object.assign({ view: 'all', todayISO: TODAY }, options));
}

function groupIds(result) {
  return result.groups.map((group) => group.id);
}

function itemsOf(result, id) {
  const group = result.groups.find((item) => item.id === id);
  return group ? group.items.map((item) => item.benefit.id) : [];
}

test('用途标签与未知值处理：旧设置缺失时自然回退', () => {
  assert.deepEqual(X.PURPOSES, ['general', 'office', 'study', 'create', 'dev']);
  assert.equal(X.PURPOSE_LABELS.office, '办公写作');
  assert.equal(X.normalizePurpose('dev'), 'dev');
  assert.equal(X.normalizePurpose('unknown'), null);
  assert.equal(X.normalizePurpose(null), null);
  assert.equal(X.purposeLabel(null), '');
});

test('旧版纯数字打开次数按次数保留并补成记录结构', () => {
  const migrated = X.normalizeOpenMap({ 'gemini-app': 3, keep: { count: '2', lastAt: '2026-12-01T10:00:00Z' } });
  assert.deepEqual(migrated['gemini-app'], { count: 3, lastAt: null });
  assert.deepEqual(migrated.keep, { count: 2, lastAt: '2026-12-01T10:00:00Z' });
  const map = { 'gemini-app': 3 };
  X.recordOpen(map, 'gemini-app', '2026-12-08T09:00:00Z');
  assert.deepEqual(map['gemini-app'], { count: 4, lastAt: '2026-12-08T09:00:00Z' });
});

test('无历史、无收藏、未设用途：按人工维护的网站目录顺序', () => {
  const result = all();
  const assigned = new Set(official.benefits.map((benefit) => benefit.id));
  const expected = M.SITES
    .filter((site) => site.benefitIds.some((id) => assigned.has(id)))
    .map((site) => site.id);
  assert.deepEqual(groupIds(result), expected);
  assert.deepEqual(itemsOf(result, 'gemini'), [
    'gemini-app', 'gemini-context-1m', 'gemini-media', 'gemini-priority', 'gemini-tasks', 'ai-credits'
  ]);
});

test('切换用途改变网站与组内排序，不改变条目集合', () => {
  const base = all();
  const dev = all({ purpose: 'dev' });
  assert.equal(groupIds(dev)[0], 'antigravity');
  assert.deepEqual(groupIds(dev).slice(0, 5), [
    'antigravity', 'ai-studio', 'colab', 'android-studio', 'developer-program'
  ]);
  assert.equal(groupIds(base)[0], 'gemini');
  assert.equal(dev.benefitCount, base.benefitCount);
  assert.equal(dev.siteCount, base.siteCount);
  const purposeSet = new Set(dev.groups.flatMap((group) => group.items.map((item) => item.benefit.id)));
  base.groups.forEach((group) => {
    group.items.forEach((item) => purposeSet.delete(item.benefit.id));
  });
  assert.equal(purposeSet.size, 0);
});

test('收藏优先于用途与打开记录', () => {
  const result = all({
    purpose: 'dev',
    favorites: ['gemini-app'],
    siteOpens: { store: { count: 9, lastAt: '2026-12-08T10:00:00Z' } }
  });
  assert.equal(groupIds(result)[0], 'gemini');
  assert.deepEqual(itemsOf(result, 'gemini')[0], 'gemini-app');
});

test('本机网站打开次数与最近使用参与网站排序', () => {
  const frequent = all({ siteOpens: { store: { count: 4, lastAt: '2026-12-01T10:00:00Z' } } });
  assert.equal(groupIds(frequent)[0], 'store');

  const recent = all({
    siteOpens: {
      store: { count: 1, lastAt: '2026-12-01T10:00:00Z' },
      playground: { count: 1, lastAt: '2026-12-05T10:00:00Z' }
    }
  });
  assert.deepEqual(groupIds(recent).slice(0, 2), ['playground', 'store']);
});

test('权益打开次数只作用于权益，网站打开次数不复制到组内权益', () => {
  const byBenefit = all({ opens: { 'gemini-priority': { count: 2, lastAt: '2026-12-08T10:00:00Z' } } });
  assert.equal(itemsOf(byBenefit, 'gemini')[0], 'gemini-priority');

  const baseline = itemsOf(all(), 'gemini');
  const bySite = all({ siteOpens: { gemini: { count: 9, lastAt: '2026-12-08T10:00:00Z' } } });
  assert.deepEqual(itemsOf(bySite, 'gemini'), baseline);
});

test('搜索时先呈现相关结果，字母顺序不作主要规则', () => {
  const result = all({ query: '搜索' });
  assert.equal(groupIds(result)[0], 'search');
  const again = all({ query: '搜索' });
  assert.deepEqual(groupIds(result), groupIds(again));
});

test('并列使用目录顺序稳定，不依赖运行时顺序变化', () => {
  const first = all({ purpose: 'dev' });
  const second = all({ purpose: 'dev' });
  assert.deepEqual(groupIds(first), groupIds(second));
  assert.deepEqual(
    first.groups.map((group) => group.items.map((item) => item.benefit.id)),
    second.groups.map((group) => group.items.map((item) => item.benefit.id))
  );
});

test('排序不改变我的权益的筛选与资格统计', () => {
  const base = G.buildGroups(official.benefits, {
    view: 'mine', profile: PROFILE, todayISO: TODAY
  });
  const dev = G.buildGroups(official.benefits, {
    view: 'mine', profile: PROFILE, todayISO: TODAY, purpose: 'dev'
  });
  assert.equal(dev.siteCount, base.siteCount);
  assert.equal(dev.benefitCount, base.benefitCount);
  assert.equal(dev.matchedCount, base.matchedCount);
  assert.equal(dev.confirmCount, base.confirmCount);
  const signature = (result) => result.groups.map((group) => ({
    site: group.id,
    items: group.items
      .map((item) => ({ id: item.benefit.id, state: item.evaluation.state }))
      .sort((a, b) => a.id.localeCompare(b.id))
  })).sort((a, b) => a.site.localeCompare(b.site));
  assert.deepEqual(signature(dev), signature(base));
});
