import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Renewal = require('../shared/renewal.js');

function single(expiryDate) {
  return { enabled: true, mode: 'single', expiryDate, billingDay: null };
}

function monthly(billingDay) {
  return { enabled: true, mode: 'monthly', expiryDate: null, billingDay };
}

test('一次性到期日：提前 3 天与 1 天各触发一次', () => {
  assert.deepEqual(
    Renewal.evaluateReminders(single('2026-12-20'), '2026-12-17').map((r) => r.triggerDays),
    [3]
  );
  assert.deepEqual(
    Renewal.evaluateReminders(single('2026-12-20'), '2026-12-19').map((r) => r.triggerDays),
    [1]
  );
});

test('错过触发日不补发，到期当天也不再提醒', () => {
  assert.deepEqual(Renewal.evaluateReminders(single('2026-12-20'), '2026-12-18'), []);
  assert.deepEqual(Renewal.evaluateReminders(single('2026-12-20'), '2026-12-20'), []);
  assert.deepEqual(Renewal.evaluateReminders(single('2026-12-20'), '2026-12-21'), []);
});

test('同一天多次判断结果相同，可用已提醒记录去重', () => {
  const settings = single('2026-12-20');
  const today = '2026-12-17';
  const first = Renewal.evaluateReminders(settings, today, {});
  assert.equal(first.length, 1);
  const notified = Renewal.markNotified({}, [first[0].key], today);
  assert.deepEqual(Renewal.evaluateReminders(settings, today, notified), []);
});

test('每个周期的两个触发点分别去重，互不影响', () => {
  const settings = single('2026-12-20');
  const d3 = Renewal.evaluateReminders(settings, '2026-12-17', {});
  const notified = Renewal.markNotified({}, [d3[0].key], '2026-12-17');
  const d1 = Renewal.evaluateReminders(settings, '2026-12-19', notified);
  assert.equal(d1.length, 1);
  assert.equal(d1[0].triggerDays, 1);
});

test('每月扣费日按当月日期计算 3 天与 1 天提醒', () => {
  assert.deepEqual(
    Renewal.evaluateReminders(monthly(15), '2026-12-12').map((r) => [r.dueDate, r.triggerDays]),
    [['2026-12-15', 3]]
  );
  assert.deepEqual(
    Renewal.evaluateReminders(monthly(15), '2026-12-14').map((r) => [r.dueDate, r.triggerDays]),
    [['2026-12-15', 1]]
  );
  assert.deepEqual(Renewal.evaluateReminders(monthly(15), '2026-12-13'), []);
});

test('每月没有对应扣费日时按当月最后一天', () => {
  assert.deepEqual(
    Renewal.evaluateReminders(monthly(31), '2027-04-27').map((r) => [r.dueDate, r.triggerDays]),
    [['2027-04-30', 3]]
  );
  assert.deepEqual(
    Renewal.evaluateReminders(monthly(31), '2027-02-25').map((r) => [r.dueDate, r.triggerDays]),
    [['2027-02-28', 3]]
  );
  assert.deepEqual(
    Renewal.evaluateReminders(monthly(31), '2028-02-26').map((r) => [r.dueDate, r.triggerDays]),
    [['2028-02-29', 3]]
  );
});

test('提前 3 天的提醒可以跨月', () => {
  assert.deepEqual(
    Renewal.evaluateReminders(monthly(2), '2026-01-30').map((r) => [r.dueDate, r.triggerDays]),
    [['2026-02-02', 3]]
  );
});

test('每月提醒按周期去重，下个周期重新提醒', () => {
  const settings = monthly(15);
  const dec = Renewal.evaluateReminders(settings, '2026-12-12', {});
  const notified = Renewal.markNotified({}, [dec[0].key], '2026-12-12');
  assert.deepEqual(Renewal.evaluateReminders(settings, '2026-12-12', notified), []);
  const jan = Renewal.evaluateReminders(settings, '2027-01-12', notified);
  assert.equal(jan.length, 1);
  assert.equal(jan[0].dueDate, '2027-01-15');
});

test('关闭提醒、无效设置与过去日期不触发', () => {
  assert.deepEqual(
    Renewal.evaluateReminders({ enabled: false, mode: 'single', expiryDate: '2026-12-20' }, '2026-12-17'),
    []
  );
  assert.deepEqual(Renewal.evaluateReminders(monthly(0), '2026-12-12'), []);
  assert.deepEqual(Renewal.evaluateReminders(single('2026-12-01'), '2026-12-17'), []);
  assert.deepEqual(Renewal.evaluateReminders(single('not-a-date'), '2026-12-17'), []);
});

test('保存校验：启用时必填对应日期，过去日期拒绝', () => {
  const settings = single('2026-12-20');
  assert.equal(Renewal.validateSettings(settings, '2026-12-08').ok, true);
  assert.equal(Renewal.validateSettings({ enabled: true, mode: 'single' }, '2026-12-08').ok, false);
  assert.equal(Renewal.validateSettings(single('2026-12-01'), '2026-12-08').ok, false);
  assert.equal(Renewal.validateSettings(monthly(31), '2026-12-08').ok, true);
  assert.equal(Renewal.validateSettings(monthly(32), '2026-12-08').ok, false);
  assert.equal(Renewal.validateSettings({ enabled: false, mode: 'single' }, '2026-12-08').ok, true);
});

test('下一次提醒日期用于界面提示', () => {
  assert.deepEqual(Renewal.nextUpcoming(single('2026-12-20'), '2026-12-08'), {
    dueDate: '2026-12-20',
    triggerDate: '2026-12-17'
  });
  assert.deepEqual(Renewal.nextUpcoming(monthly(31), '2027-04-27'), {
    dueDate: '2027-04-30',
    triggerDate: '2027-04-27'
  });
  assert.equal(Renewal.nextUpcoming({ enabled: false }, '2026-12-08'), null);
});

test('提醒文案包含套餐名与日期，未指定套餐时使用通用文案', () => {
  const withPlan = Renewal.evaluateReminders(
    { enabled: true, mode: 'single', expiryDate: '2026-12-20', billingDay: null, plan: 'pro' },
    '2026-12-17'
  )[0];
  assert.match(withPlan.title, /Pro/);
  assert.match(withPlan.body, /2026-12-20/);
  assert.match(withPlan.body, /Pro 套餐/);

  const withoutPlan = Renewal.evaluateReminders(
    { enabled: true, mode: 'single', expiryDate: '2026-12-20', billingDay: null },
    '2026-12-17'
  )[0];
  assert.equal(withoutPlan.title, 'Pro 权益续费提醒');
});

test('立即测试提醒只生成预览文案，不修改去重记录', () => {
  const notified = { 'single:2026-12-20:d3': '2026-12-17' };
  const before = JSON.stringify(notified);
  const preview = Renewal.previewNotification(
    { enabled: true, mode: 'single', expiryDate: '2026-12-20', plan: 'ultra' },
    '2026-12-17'
  );
  assert.match(preview.title, /测试/);
  assert.match(preview.title, /Ultra/);
  assert.match(preview.body, /2026-12-20/);
  assert.equal(JSON.stringify(notified), before);
  assert.deepEqual(Renewal.evaluateReminders(
    { enabled: true, mode: 'single', expiryDate: '2026-12-20', plan: 'ultra' },
    '2026-12-17',
    notified
  ), []);
});

test('去重记录会清理过期项', () => {
  const old = Renewal.pruneNotified({ 'single:2020-01-10:d3': '2020-01-07' }, '2026-12-08');
  assert.deepEqual(old, {});
  const fresh = Renewal.markNotified({}, ['single:2026-12-20:d3'], '2026-12-17');
  assert.equal(fresh['single:2026-12-20:d3'], '2026-12-17');
});
