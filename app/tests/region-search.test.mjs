import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Reg = require('../shared/regions.js');
const L = require('../shared/eligibility.js');
const official = require('../../data/benefits.json');
const fixture = require('../../tests/fixtures/eligibility.json');

const CODES = ['CN', 'HK', 'TW', 'SG', 'MY', 'US', 'CA', 'GB', 'AU', 'JP', 'KR', 'IN', 'BR', 'DE', 'FR'];

function dataRegionCodes() {
  const codes = new Set();
  for (const benefit of official.benefits) {
    for (const offer of benefit.offers || []) {
      for (const code of offer.regions || []) codes.add(code);
    }
  }
  return Array.from(codes).sort();
}

function firstCode(query) {
  const hits = Reg.search(CODES, query);
  return hits.length ? hits[0].code : null;
}

test('日本可用中文名、英文名和两位代码找到同一地区', () => {
  ['日本', 'Japan', 'japan', 'JAPAN', 'JP', 'jp', ' 日本 ', 'Japan JP'].forEach((query) => {
    assert.equal(firstCode(query), 'JP', query);
  });
  assert.equal(Reg.zhName('JP'), '日本');
  assert.equal(Reg.enName('JP'), 'Japan');
});

test('常用别名与代码大小写不敏感', () => {
  ['美国', 'USA', 'America', 'United States', 'US', 'us'].forEach((query) => {
    assert.equal(firstCode(query), 'US', query);
  });
  ['英国', 'UK', 'Great Britain', 'GB'].forEach((query) => {
    assert.equal(firstCode(query), 'GB', query);
  });
  ['香港', 'Hong Kong', 'HK'].forEach((query) => {
    assert.equal(firstCode(query), 'HK', query);
  });
  ['韩国', 'South Korea', 'Korea', 'KR'].forEach((query) => {
    assert.equal(firstCode(query), 'KR', query);
  });
});

test('空查询返回全部候选，无匹配时返回空数组', () => {
  const all = Reg.search(CODES, '');
  assert.equal(all.length, CODES.length);
  assert.deepEqual(Reg.search(CODES, '不存在的地区'), []);
  assert.deepEqual(Reg.search(CODES, '   ').length, CODES.length);
});

test('候选带中文名、英文名和代码，便于列表展示', () => {
  const [jp] = Reg.search(CODES, '日本');
  assert.equal(jp.code, 'JP');
  assert.equal(jp.zh, '日本');
  assert.equal(jp.en, 'Japan');
  assert.equal(jp.label, '日本（JP）');
});

test('非法地区代码不进入候选，搜索不联网也不猜系统地区', () => {
  const items = Reg.describe(['JP', 'jp', 'XYZ', 'U']);
  assert.deepEqual(items.map((item) => item.code), ['JP']);
});

test('正式数据出现的全部 112 个地区都能被搜索选中', () => {
  const codes = dataRegionCodes();
  assert.equal(codes.length, 112);
  assert.ok(codes.includes('DE'));
  for (const code of codes) {
    const hits = Reg.search(codes, code);
    assert.equal(hits[0] && hits[0].code, code, code);
    assert.ok(hits[0].zh && hits[0].zh !== code, code + ' 应有中文名');
  }
});

test('DE 资格回归与夹具一致：Pro 10 TB 存储匹配，德国排除仍归需确认', () => {
  const pro10 = fixture.cases.find((item) => item.id === 'pro-10tb-storage-matched');
  assert.ok(pro10);
  const storage = official.benefits.find((benefit) => benefit.id === 'storage');
  const evaluation = L.evaluateBenefit(storage, pro10.profile, fixture.asOfDefault);
  assert.equal(evaluation.state, 'match');
  assert.ok(evaluation.codes.includes('all_conditions_match'));
  assert.equal(evaluation.matched[0].offer.limitText, '10 TB');

  const pics = official.benefits.find((benefit) => benefit.id === 'google-pics');
  const deProfile = { plan: 'pro', subTier: '5tb', region: 'DE', billing: 'paid', role: 'owner' };
  const picsEvaluation = L.evaluateBenefit(pics, deProfile, fixture.asOfDefault);
  assert.equal(picsEvaluation.state, 'confirm');
  assert.ok(picsEvaluation.codes.includes('extra_requirements'));
});
