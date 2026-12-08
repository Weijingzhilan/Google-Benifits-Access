/* 续费提醒的日期计算与触发判断（不依赖 Electron/DOM，便于用可控日期测试）。
 *
 * 规则（策划书 v1.2 第 5 节）：
 * - 支持一次性到期日或每月扣费日，二选一；
 * - 只在本地日期提前 3 天、1 天提醒，每个周期每个触发点最多一次；
 * - 同日启动可补发；错过触发日不补发；
 * - 每月没有对应扣费日时按当月最后一天；
 * - 应用退出后不承诺后台提醒。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./eligibility.js'));
  } else {
    root.BenefitsRenewal = factory(root.BenefitsLogic);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (L) {
  'use strict';

  var TRIGGER_DAYS = [3, 1];
  var NOTIFIED_RETENTION_DAYS = 120;
  var MAX_NOTIFIED_KEYS = 240;

  function isDate(value) {
    return L.parseISODate(value) !== null;
  }

  function pad2(value) {
    return String(value).padStart(2, '0');
  }

  function addDaysISO(iso, delta) {
    var ms = L.parseISODate(iso);
    if (ms === null) return null;
    return new Date(ms + delta * 86400000).toISOString().slice(0, 10);
  }

  function daysInMonth(year, month) {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
  }

  function monthlyDueDate(year, month, billingDay) {
    var day = Math.min(billingDay, daysInMonth(year, month));
    return year + '-' + pad2(month) + '-' + pad2(day);
  }

  function normalizeSettings(raw) {
    var source = raw && typeof raw === 'object' ? raw : {};
    var billingDay = Number(source.billingDay);
    return {
      enabled: source.enabled === true,
      mode: source.mode === 'monthly' ? 'monthly' : 'single',
      expiryDate: isDate(source.expiryDate) ? source.expiryDate : null,
      billingDay: Number.isInteger(billingDay) && billingDay >= 1 && billingDay <= 31
        ? billingDay
        : null,
      plan: L.PLANS.indexOf(source.plan) === -1 ? null : source.plan
    };
  }

  function planPrefix(plan) {
    return L.PLAN_LABELS[plan] ? L.PLAN_LABELS[plan] + ' 套餐' : '';
  }

  function validateSettings(raw, todayISO) {
    var settings = normalizeSettings(raw);
    var errors = [];
    if (settings.enabled) {
      if (settings.mode === 'single') {
        if (!settings.expiryDate) {
          errors.push('请填写有效的到期日');
        } else if (todayISO && settings.expiryDate < todayISO) {
          errors.push('到期日已过，请填写今天或之后的日期');
        }
      } else if (!settings.billingDay) {
        errors.push('请选择每月扣费日（1–31 日）');
      }
    }
    return { ok: errors.length === 0, settings: settings, errors: errors };
  }

  function describeTrigger(days) {
    return days === 1 ? '明天' : days + ' 天后';
  }

  function makeCandidate(mode, dueDate, triggerDays, plan) {
    var when = describeTrigger(triggerDays);
    var dateText = dueDate;
    var planText = planPrefix(plan);
    var title = planText ? planText + '续费提醒' : 'Pro 权益续费提醒';
    var subject = planText ? '你的' + planText : '你填写的订阅';
    var body;
    if (mode === 'single') {
      body = when + '（' + dateText + '）是' + subject + '到期日。请按官方渠道确认续费状态；本提醒不代表已开通或已扣费。';
    } else {
      body = '按你填写的每月扣费日，' + when + '（' + dateText + '）将到期扣费。' +
        (planText ? '当前套餐为' + planText + '。' : '') + '请按官方渠道确认订阅状态；本提醒不代表已扣费。';
    }
    return {
      key: mode + ':' + dueDate + ':d' + triggerDays,
      mode: mode,
      dueDate: dueDate,
      triggerDays: triggerDays,
      title: title,
      body: body
    };
  }

  function matchTrigger(mode, dueDate, todayISO, notified, out, plan) {
    TRIGGER_DAYS.forEach(function (days) {
      if (addDaysISO(dueDate, -days) !== todayISO) return;
      var key = mode + ':' + dueDate + ':d' + days;
      if (notified && notified[key]) return;
      out.push(makeCandidate(mode, dueDate, days, plan));
    });
  }

  function evaluateReminders(rawSettings, todayISO, notified) {
    var settings = normalizeSettings(rawSettings);
    if (!settings.enabled || !isDate(todayISO)) return [];
    var seen = notified && typeof notified === 'object' ? notified : {};
    var out = [];

    if (settings.mode === 'single') {
      if (!settings.expiryDate || settings.expiryDate < todayISO) return [];
      matchTrigger('single', settings.expiryDate, todayISO, seen, out, settings.plan);
      return out;
    }

    if (!settings.billingDay) return [];
    var parts = todayISO.split('-').map(Number);
    for (var offset = 0; offset <= 1; offset += 1) {
      var date = new Date(Date.UTC(parts[0], parts[1] - 1 + offset, 1));
      var due = monthlyDueDate(date.getUTCFullYear(), date.getUTCMonth() + 1, settings.billingDay);
      if (due < todayISO) continue;
      matchTrigger('monthly', due, todayISO, seen, out, settings.plan);
    }
    return out;
  }

  function pruneNotified(notified, todayISO) {
    var today = L.parseISODate(todayISO);
    var entries = Object.keys(notified || {}).map(function (key) {
      var value = notified[key];
      var ms = typeof value === 'string' ? L.parseISODate(value) : null;
      return { key: key, ms: ms, value: value };
    }).filter(function (entry) {
      return entry.ms !== null &&
        today !== null &&
        (today - entry.ms) <= NOTIFIED_RETENTION_DAYS * 86400000;
    });
    entries.sort(function (a, b) { return b.ms - a.ms; });
    var out = {};
    entries.slice(0, MAX_NOTIFIED_KEYS).forEach(function (entry) {
      out[entry.key] = entry.value;
    });
    return out;
  }

  function markNotified(notified, keys, todayISO) {
    var next = Object.assign({}, notified || {});
    (keys || []).forEach(function (key) { next[key] = todayISO; });
    return pruneNotified(next, todayISO);
  }

  function previewNotification(rawSettings, todayISO) {
    var settings = normalizeSettings(rawSettings);
    var today = isDate(todayISO) ? todayISO : L.todayISOFrom(new Date());
    var due = settings.expiryDate;
    if (settings.mode === 'monthly' && settings.billingDay) {
      var parts = today.split('-').map(Number);
      for (var offset = 0; offset <= 2; offset += 1) {
        var date = new Date(Date.UTC(parts[0], parts[1] - 1 + offset, 1));
        var candidate = monthlyDueDate(date.getUTCFullYear(), date.getUTCMonth() + 1, settings.billingDay);
        if (candidate >= today) { due = candidate; break; }
      }
    }
    if (!due || due < today) due = today;
    var message = makeCandidate(settings.mode, due, 1, settings.plan);
    return {
      title: '【测试】' + message.title,
      body: '这是一条测试通知，不会影响正式提醒计划和去重记录。' + message.body
    };
  }

  function nextUpcoming(rawSettings, todayISO) {
    var settings = normalizeSettings(rawSettings);
    if (!settings.enabled || !isDate(todayISO)) return null;
    if (settings.mode === 'single') {
      if (!settings.expiryDate || settings.expiryDate < todayISO) return null;
      var singleTrigger = addDaysISO(settings.expiryDate, -3);
      if (singleTrigger < todayISO) singleTrigger = addDaysISO(settings.expiryDate, -1);
      if (singleTrigger < todayISO) singleTrigger = settings.expiryDate;
      return { dueDate: settings.expiryDate, triggerDate: singleTrigger };
    }
    if (!settings.billingDay) return null;
    var parts = todayISO.split('-').map(Number);
    for (var offset = 0; offset <= 3; offset += 1) {
      var date = new Date(Date.UTC(parts[0], parts[1] - 1 + offset, 1));
      var due = monthlyDueDate(date.getUTCFullYear(), date.getUTCMonth() + 1, settings.billingDay);
      for (var i = 0; i < TRIGGER_DAYS.length; i += 1) {
        var trigger = addDaysISO(due, -TRIGGER_DAYS[i]);
        if (trigger >= todayISO) return { dueDate: due, triggerDate: trigger };
      }
    }
    return null;
  }

  return {
    TRIGGER_DAYS: TRIGGER_DAYS,
    normalizeSettings: normalizeSettings,
    validateSettings: validateSettings,
    evaluateReminders: evaluateReminders,
    previewNotification: previewNotification,
    markNotified: markNotified,
    pruneNotified: pruneNotified,
    nextUpcoming: nextUpcoming,
    addDaysISO: addDaysISO,
    monthlyDueDate: monthlyDueDate
  };
});
