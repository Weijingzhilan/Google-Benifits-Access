import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const L = require('../shared/eligibility.js');
const C = require('../shared/condition-splits.js');
const official = require('../../data/benefits.json');

const TODAY = '2026-12-08';
const GMAIL = official.benefits.find((benefit) => benefit.id === 'gmail-ai-overview');

function profile(region) {
  return { plan: 'pro', region: region, billing: null, role: 'owner', subTier: null };
}

function reasonsFor(region) {
  const evaluation = L.evaluateBenefit(GMAIL, profile(region), TODAY);
  return {
    evaluation,
    reasons: evaluation.confirm.reduce((acc, item) => acc.concat(item.reasons), []),
    codes: evaluation.codes
  };
}

test('拆分映射与正式数据一致：按稳定权益 ID 与原文精确匹配', () => {
  const result = C.validateMappings(official.benefits);
  assert.equal(result.ok, true, result.errors.join('\n'));
  assert.ok(GMAIL.offers.every((offer) =>
    offer.extraRequirements === 'Gmail Live 仅美国 iOS/Android；需启用相关智能功能'));
});

test('地区已填美国：需确认只提示设备与智能功能，不重复地区', () => {
  const result = reasonsFor('US');
  assert.equal(result.evaluation.state, 'confirm');
  const text = result.reasons.join('\n');
  assert.ok(text.includes('iOS/Android'));
  assert.ok(text.includes('智能功能'));
  assert.equal(text.includes('仅美国'), false);
  assert.equal(text.includes('地区'), false);
  assert.deepEqual(result.codes.sort(), ['extra_requirements']);
});

test('地区未填写：仍需提示地区，并保留设备与智能功能', () => {
  const result = reasonsFor(null);
  assert.equal(result.evaluation.state, 'confirm');
  const text = result.reasons.join('\n');
  assert.ok(text.includes('地区'));
  assert.ok(text.includes('美国'));
  assert.ok(text.includes('iOS/Android'));
  assert.ok(text.includes('智能功能'));
});

test('地区冲突：整条规则不显示，设备条件也不会单独出现', () => {
  const result = reasonsFor('JP');
  assert.equal(result.evaluation.state, 'hidden');
  assert.equal(result.reasons.length, 0);
});

test('未映射的附加说明保持原文，不做关键词删除', () => {
  const tasks = official.benefits.find((benefit) => benefit.id === 'gemini-tasks');
  const evaluation = L.evaluateBenefit(tasks, profile(null), TODAY);
  const text = evaluation.confirm
    .reduce((acc, item) => acc.concat(item.reasons), [])
    .join('\n');
  assert.ok(text.includes('Tasks 在 EEA、尼日利亚、瑞士和英国不可用'));
  assert.ok(text.includes('需开启 History'));
});

test('只有原文精确匹配时才拆分，其他文本原样返回', () => {
  const dims = { region: { kind: 'ok' } };
  assert.deepEqual(
    C.split('gmail-ai-overview', 'Gmail Live 仅美国 iOS/Android；需启用相关智能功能', dims),
    ['Gmail Live 仅支持 iOS/Android 手机', '需启用相关智能功能']
  );
  const other = '未来新增的独立条件';
  assert.deepEqual(C.split('gmail-ai-overview', other, dims), [other]);
  assert.deepEqual(C.split('unknown-benefit', other, dims), [other]);
});
