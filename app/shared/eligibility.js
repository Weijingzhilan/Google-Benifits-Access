/* 数据契约校验 + 资格判断（v1.2 第 7 节）。
 * 不依赖 DOM，渲染进程与 Node 测试共用。
 * 判断结果只有三种状态：
 *   match   —— 存在已核实、未过期且所有必要条件均满足的规则
 *   confirm —— 仍有候选规则，但信息不足 / 规则待核实 / 需人工确认 / 来源待复核
 *   hidden  —— 没有候选规则，不出现在「我的权益」
 * 任何情况下都不输出「已开通」这类结论。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./condition-splits.js'));
  } else {
    root.BenefitsLogic = factory(root.BenefitsConditionSplits);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (ConditionSplits) {
  'use strict';

  var CATEGORIES = [
    '聊天与模型',
    '办公与写作',
    '笔记与研究',
    '图像与视频创作',
    '存储与相册',
    '会议与日程',
    '开发与 AI 工具',
    '附赠与生态'
  ];
  var PLANS = ['plus', 'pro', 'ultra'];
  var PLAN_LABELS = { plus: 'Plus', pro: 'Pro', ultra: 'Ultra' };
  var ENTRY_TYPES = ['open', 'claim', 'confirm'];
  var ENTRY_LABELS = { open: '打开功能', claim: '前往领取', confirm: '查看资格' };
  var VERIFY_LABELS = { confirmed: '已核实', unknown: '待核实' };
  var REGION_LABELS = {
    CN: '中国大陆', US: '美国', JP: '日本', GB: '英国', CA: '加拿大',
    IN: '印度', BR: '巴西', DE: '德国', FR: '法国', AU: '澳大利亚'
  };
  var LIMIT_LABEL = '额度/限制：';
  var BILLING_LABELS = { paid: '付费订阅', trial: '试用' };
  var ROLE_LABELS = { owner: '本人订阅', family: '家庭成员' };
  var STALE_AFTER_DAYS = 30;

  var regionDisplayNames = null;
  try {
    regionDisplayNames = new Intl.DisplayNames(['zh-Hans', 'zh'], { type: 'region' });
  } catch (err) {
    regionDisplayNames = null;
  }

  function regionLabel(code) {
    if (REGION_LABELS[code]) return REGION_LABELS[code];
    if (regionDisplayNames) {
      try {
        var name = regionDisplayNames.of(code);
        if (name && name !== code) return name;
      } catch (err) {
        /* 非法地区码回退为原始代码 */
      }
    }
    return code;
  }

  function todayISOFrom(date) {
    var d = date || new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function parseISODate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    var parts = value.split('-').map(Number);
    var ms = Date.UTC(parts[0], parts[1] - 1, parts[2]);
    var d = new Date(ms);
    if (d.getUTCFullYear() !== parts[0] || d.getUTCMonth() !== parts[1] - 1 || d.getUTCDate() !== parts[2]) {
      return null;
    }
    return ms;
  }

  function isSourceStale(verifiedAt, todayISO, maxDays) {
    var v = parseISODate(verifiedAt);
    var t = parseISODate(todayISO);
    if (v === null || t === null) return true;
    var days = Math.floor((t - v) / 86400000);
    return days > (maxDays || STALE_AFTER_DAYS);
  }

  function offerSources(benefit, offer) {
    var out = [];
    if (!offer || !Array.isArray(offer.sourceIndexes)) return out;
    offer.sourceIndexes.forEach(function (idx) {
      if (benefit.sources[idx]) out.push(benefit.sources[idx]);
    });
    return out;
  }

  /* 规则关联的来源若全部超过 30 天未复核，则该规则不能作为「匹配」依据。 */
  function isOfferStale(benefit, offer, todayISO) {
    var sources = offerSources(benefit, offer);
    if (!sources.length) return true;
    return sources.every(function (s) {
      return isSourceStale(s.verifiedAt, todayISO);
    });
  }

  function checkDimension(profileValue, allowed, labelText, labels, codeBase) {
    if (!Array.isArray(allowed) || allowed.length === 0) return null;
    function display(value) {
      if (typeof labels === 'function') return labels(value);
      return (labels && labels[value]) || PLAN_LABELS[value] || value;
    }
    if (profileValue === null || profileValue === undefined || profileValue === '') {
      return {
        kind: 'unknown',
        code: codeBase + '_unknown',
        reason: '你的' + labelText + '未填写，无法确认限制（' +
          allowed.map(display).join('、') + '）'
      };
    }
    if (allowed.indexOf(profileValue) === -1) {
      return {
        kind: 'conflict',
        code: codeBase + '_mismatch',
        reason: '该规则仅适用于' + labelText + '：' +
          allowed.map(display).join('、')
      };
    }
    return { kind: 'ok' };
  }

  function normalizeExtra(extra) {
    if (!extra) return [];
    if (Array.isArray(extra)) return extra.filter(Boolean);
    return [String(extra)];
  }

  function evaluateOffer(offer, benefit, profile, todayISO) {
    var stale = isOfferStale(benefit, offer, todayISO);
    if (!profile || !profile.plan) {
      return {
        status: 'unknown',
        reasons: ['尚未设置订阅套餐'],
        codes: ['plan_unknown'],
        stale: stale
      };
    }
    if (offer.plan !== profile.plan) {
      return {
        status: 'conflict',
        reasons: ['该规则仅适用于 ' + (PLAN_LABELS[offer.plan] || offer.plan) + ' 套餐'],
        codes: ['plan_mismatch'],
        stale: stale
      };
    }

    var dims = {
      region: checkDimension(profile.region, offer.regions, '地区', regionLabel, 'region'),
      billing: checkDimension(profile.billing, offer.billing, '付费方式', BILLING_LABELS, 'billing'),
      role: checkDimension(profile.role, offer.roles, '订阅身份', ROLE_LABELS, 'role'),
      variant: checkDimension(profile.subTier, offer.variants, '子档', null, 'variant')
    };
    var dimKeys = ['region', 'billing', 'role', 'variant'];
    var conflicts = dimKeys
      .map(function (key) { return dims[key]; })
      .filter(function (d) { return d && d.kind === 'conflict'; });
    if (conflicts.length) {
      return {
        status: 'conflict',
        reasons: conflicts.map(function (d) { return d.reason; }),
        codes: unique(conflicts.map(function (d) { return d.code; })),
        stale: stale
      };
    }

    var reasons = [];
    var codes = [];
    dimKeys.forEach(function (key) {
      var d = dims[key];
      if (d && d.kind === 'unknown') {
        reasons.push(d.reason);
        codes.push(d.code);
      }
    });
    if (offer.verifyStatus !== 'confirmed') {
      reasons.push('该套餐归属仍待 Google 官方核实');
      codes.push('verify_unknown');
    }
    normalizeExtra(offer.extraRequirements).forEach(function (extra) {
      ConditionSplits.split(benefit && benefit.id, extra, dims).forEach(function (part) {
        reasons.push('需人工确认：' + part);
        codes.push('extra_requirements');
      });
    });
    if (stale) {
      reasons.push('关联来源超过 ' + STALE_AFTER_DAYS + ' 天未复核（待复核）');
      codes.push('source_stale');
    }
    if (reasons.length > 0) {
      return { status: 'unknown', reasons: unique(reasons), codes: unique(codes), stale: stale };
    }
    return { status: 'satisfied', reasons: [], codes: ['all_conditions_match'], stale: false };
  }

  function evaluateBenefit(benefit, profile, todayISO) {
    // 未设置套餐时不参与「我的权益」；界面会引导先设置订阅。
    if (!profile || !profile.plan) {
      return { state: 'hidden', matched: [], confirm: [], codes: ['plan_unknown'] };
    }
    var matched = [];
    var confirm = [];
    var conflictCodes = [];
    (benefit.offers || []).forEach(function (offer) {
      var result = evaluateOffer(offer, benefit, profile, todayISO);
      if (result.status === 'satisfied') {
        matched.push({ offer: offer, reasons: [], codes: result.codes, stale: false });
      } else if (result.status === 'unknown') {
        confirm.push({ offer: offer, reasons: result.reasons, codes: result.codes, stale: result.stale });
      } else {
        conflictCodes = conflictCodes.concat(result.codes);
      }
    });
    var state = matched.length ? 'match' : (confirm.length ? 'confirm' : 'hidden');
    var codes;
    if (state === 'match') {
      codes = ['all_conditions_match'];
    } else if (state === 'confirm') {
      codes = unique(confirm.reduce(function (acc, item) { return acc.concat(item.codes); }, []));
    } else {
      codes = unique(conflictCodes);
      if (!codes.length) codes = ['no_candidate'];
    }
    return { state: state, matched: matched, confirm: confirm, codes: codes };
  }

  function unique(list) {
    var seen = {};
    return list.filter(function (item) {
      if (seen[item]) return false;
      seen[item] = true;
      return true;
    });
  }

  function isNonEmptyString(v) {
    return typeof v === 'string' && v.trim() !== '';
  }

  function validateBenefitData(data, options) {
    var opts = options || {};
    var validateUrl = typeof opts.validateUrl === 'function' ? opts.validateUrl : null;
    var errors = [];

    function err(path, message) {
      errors.push(path + '：' + message);
    }

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { ok: false, errors: ['顶层必须是 JSON 对象'] };
    }
    if (data.schemaVersion !== 1) err('schemaVersion', '首版必须为整数 1');
    if (!isNonEmptyString(data.dataVersion)) err('dataVersion', '必须是非空字符串');
    if (!Array.isArray(data.benefits) || data.benefits.length === 0) {
      err('benefits', '必须是非空数组');
      return { ok: false, errors: errors };
    }
    if (data.sample !== undefined && typeof data.sample !== 'boolean') {
      err('sample', '如存在必须是布尔值');
    }

    var ids = {};
    data.benefits.forEach(function (b, i) {
      var p = 'benefits[' + i + ']';
      if (!b || typeof b !== 'object') { err(p, '必须是对象'); return; }
      if (!isNonEmptyString(b.id)) err(p + '.id', '必须是非空字符串');
      else if (ids[b.id]) err(p + '.id', 'ID 重复：' + b.id);
      else ids[b.id] = true;
      ['name', 'oneLiner', 'description'].forEach(function (field) {
        if (!isNonEmptyString(b[field])) err(p + '.' + field, '必须是非空字符串');
      });
      if (b.usageHint !== undefined && !isNonEmptyString(b.usageHint)) {
        err(p + '.usageHint', '如存在必须是非空字符串');
      }
      if (CATEGORIES.indexOf(b.category) === -1) err(p + '.category', '必须是第 5 节的场景分类名');
      if (!Array.isArray(b.keywords) || b.keywords.some(function (k) { return typeof k !== 'string'; })) {
        err(p + '.keywords', '必须是字符串数组');
      }
      if (ENTRY_TYPES.indexOf(b.entryType) === -1) err(p + '.entryType', '必须是 open / claim / confirm');
      var entryCheck = validateUrl ? validateUrl(b.entryUrl) : null;
      if (!isNonEmptyString(b.entryUrl)) err(p + '.entryUrl', '必须是非空字符串');
      else if (entryCheck && !entryCheck.ok) err(p + '.entryUrl', entryCheck.reason);

      if (!Array.isArray(b.sources) || b.sources.length === 0) {
        err(p + '.sources', '至少需要一条来源');
      } else {
        b.sources.forEach(function (s, si) {
          var sp = p + '.sources[' + si + ']';
          if (!s || typeof s !== 'object') { err(sp, '必须是对象'); return; }
          if (!isNonEmptyString(s.label)) err(sp + '.label', '必须是非空字符串');
          if (parseISODate(s.verifiedAt) === null) err(sp + '.verifiedAt', '必须是有效的 YYYY-MM-DD 日期');
          var srcCheck = validateUrl ? validateUrl(s.url) : null;
          if (!isNonEmptyString(s.url)) err(sp + '.url', '必须是非空字符串');
          else if (srcCheck && !srcCheck.ok) err(sp + '.url', srcCheck.reason);
        });
      }

      if (!Array.isArray(b.offers) || b.offers.length === 0) {
        err(p + '.offers', '至少需要一条资格规则');
      } else {
        b.offers.forEach(function (o, oi) {
          var op = p + '.offers[' + oi + ']';
          if (!o || typeof o !== 'object') { err(op, '必须是对象'); return; }
          if (PLANS.indexOf(o.plan) === -1) err(op + '.plan', '必须是 plus / pro / ultra');
          if (o.verifyStatus !== 'confirmed' && o.verifyStatus !== 'unknown') {
            err(op + '.verifyStatus', '必须是 confirmed / unknown');
          }
          if (!Array.isArray(o.sourceIndexes) || o.sourceIndexes.length === 0) {
            err(op + '.sourceIndexes', '必须是非空下标数组');
          } else {
            o.sourceIndexes.forEach(function (idx) {
              if (!Number.isInteger(idx) || idx < 0 || !Array.isArray(b.sources) || idx >= b.sources.length) {
                err(op + '.sourceIndexes', '下标越界：' + idx);
              }
            });
          }
          if (o.limitText !== undefined && o.limitText !== null && typeof o.limitText !== 'string') {
            err(op + '.limitText', '必须是字符串或 null');
          }
          ['regions', 'billing', 'roles', 'variants'].forEach(function (field) {
            if (o[field] === undefined) return;
            if (!Array.isArray(o[field]) || o[field].some(function (v) { return typeof v !== 'string'; })) {
              err(op + '.' + field, '必须是字符串数组');
            }
          });
          if (o.billing !== undefined && Array.isArray(o.billing)) {
            o.billing.forEach(function (v) {
              if (v !== 'trial' && v !== 'paid') err(op + '.billing', '只允许 trial / paid：' + v);
            });
          }
          if (o.roles !== undefined && Array.isArray(o.roles)) {
            o.roles.forEach(function (v) {
              if (v !== 'owner' && v !== 'family') err(op + '.roles', '只允许 owner / family：' + v);
            });
          }
          if (o.regions !== undefined && Array.isArray(o.regions)) {
            o.regions.forEach(function (v) {
              if (!/^[A-Z]{2}$/.test(v)) err(op + '.regions', '必须是两位大写地区代码：' + v);
            });
          }
          if (o.extraRequirements !== undefined &&
              typeof o.extraRequirements !== 'string' &&
              !Array.isArray(o.extraRequirements)) {
            err(op + '.extraRequirements', '必须是字符串或字符串数组');
          }
        });
      }
    });

    return { ok: errors.length === 0, errors: errors };
  }

  function planSummary(offers) {
    var seen = {};
    (offers || []).forEach(function (o) { seen[o.plan] = true; });
    return PLANS.filter(function (p) { return seen[p]; });
  }

  function maxVerifiedAt(data) {
    var max = null;
    (data.benefits || []).forEach(function (b) {
      (b.sources || []).forEach(function (s) {
        if (!max || s.verifiedAt > max) max = s.verifiedAt;
      });
    });
    return max;
  }

  return {
    CATEGORIES: CATEGORIES,
    PLANS: PLANS,
    PLAN_LABELS: PLAN_LABELS,
    ENTRY_TYPES: ENTRY_TYPES,
    ENTRY_LABELS: ENTRY_LABELS,
    LIMIT_LABEL: LIMIT_LABEL,
    VERIFY_LABELS: VERIFY_LABELS,
    REGION_LABELS: REGION_LABELS,
    BILLING_LABELS: BILLING_LABELS,
    ROLE_LABELS: ROLE_LABELS,
    STALE_AFTER_DAYS: STALE_AFTER_DAYS,
    regionLabel: regionLabel,
    todayISOFrom: todayISOFrom,
    parseISODate: parseISODate,
    isSourceStale: isSourceStale,
    isOfferStale: isOfferStale,
    offerSources: offerSources,
    evaluateOffer: evaluateOffer,
    evaluateBenefit: evaluateBenefit,
    planSummary: planSummary,
    maxVerifiedAt: maxVerifiedAt,
    validateBenefitData: validateBenefitData
  };
});
