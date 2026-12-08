import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const L = require('../shared/eligibility.js');
const urlPolicy = require('../shared/url-policy.js');

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dataPath = path.join(repoRoot, 'data', 'benefits.json');
const fixturePath = path.join(repoRoot, 'tests', 'fixtures', 'eligibility.json');
const available = fs.existsSync(dataPath) && fs.existsSync(fixturePath);

const GROUP_MAP = { match: 'matched', confirm: 'needsConfirmation', hidden: 'hidden' };

test('正式目录 data/benefits.json 符合 v1.2 契约与外链白名单', { skip: !fs.existsSync(dataPath) }, () => {
  const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  const result = L.validateBenefitData(data, { validateUrl: urlPolicy.validate });
  assert.deepEqual(result.errors, []);
  assert.ok(data.benefits.length >= 1);
  assert.notEqual(data.sample, true, '正式目录不应标记 sample');
});

test('DeepSeek 资格回归用例与当前实现一致', { skip: !available }, () => {
  const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  const fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
  const failures = [];
  for (const testCase of fixture.cases) {
    const benefit = data.benefits.find((b) => b.id === testCase.benefitId);
    const asOf = testCase.asOf || fixture.asOfDefault;
    if (!benefit) {
      failures.push(testCase.id + '：正式目录缺少权益 ' + testCase.benefitId);
      continue;
    }
    const evaluation = L.evaluateBenefit(benefit, testCase.profile, asOf);
    if (GROUP_MAP[evaluation.state] !== testCase.expectedGroup) {
      failures.push(testCase.id + '：分组 ' + GROUP_MAP[evaluation.state] +
        ' / 期望 ' + testCase.expectedGroup + '（' + testCase.note + '）');
      continue;
    }
    if (evaluation.codes.indexOf(testCase.expectedReasonCode) === -1) {
      failures.push(testCase.id + '：reason ' + evaluation.codes.join(',') +
        ' / 期望 ' + testCase.expectedReasonCode);
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(testCase, 'expectedLimitText')) {
      const actualLimit = evaluation.matched.length ? evaluation.matched[0].offer.limitText : null;
      if (actualLimit !== testCase.expectedLimitText) {
        failures.push(testCase.id + '：额度 ' + actualLimit + ' / 期望 ' + testCase.expectedLimitText);
      }
    }
  }
  assert.deepEqual(failures, []);
});
