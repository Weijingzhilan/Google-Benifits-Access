import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Reg = require('../shared/regions.js');

const CODES = ['CN', 'HK', 'TW', 'SG', 'MY', 'US', 'CA', 'GB', 'AU', 'JP', 'KR', 'IN', 'BR', 'DE', 'FR'];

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
