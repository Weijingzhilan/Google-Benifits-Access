/* 卡面限制标签：只描述数据里明确写出的条件，不推断、不说「已开通」。
 * 传入的 offers 可以是全部规则，也可以是资格判断命中的规则子集。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./eligibility.js'));
  } else {
    root.BenefitsRestrictions = factory(root.BenefitsLogic);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (L) {
  'use strict';

  var MAX_TAGS = 3;

  function unique(list) {
    var seen = {};
    return list.filter(function (item) {
      if (seen[item]) return false;
      seen[item] = true;
      return true;
    });
  }

  function nonEmptySets(offers, field) {
    return (offers || []).map(function (offer) {
      return Array.isArray(offer[field]) ? offer[field] : [];
    });
  }

  function regionTag(offers) {
    var sets = nonEmptySets(offers, 'regions');
    if (!sets.length || sets.some(function (set) { return set.length === 0; })) return null;
    var union = unique(sets.reduce(function (acc, set) { return acc.concat(set); }, []));
    if (!union.length) return null;
    var names = union.map(function (code) { return L.regionLabel(code); });
    return {
      text: union.length <= 3 ? '仅限' + names.join('、') : '限 ' + union.length + ' 个地区',
      title: '允许地区：' + names.join('、')
    };
  }

  function billingTag(offers) {
    var sets = nonEmptySets(offers, 'billing');
    if (!sets.length || sets.some(function (set) { return set.length === 0; })) return null;
    var union = unique(sets.reduce(function (acc, set) { return acc.concat(set); }, []));
    if (union.length !== 1) return null;
    if (union[0] === 'paid') return { text: '仅付费订阅', title: '试用不符合该权益的规则' };
    if (union[0] === 'trial') return { text: '仅试用', title: '付费订阅不符合该权益的规则' };
    return null;
  }

  function roleTag(offers) {
    var sets = nonEmptySets(offers, 'roles');
    if (!sets.length || sets.some(function (set) { return set.length === 0; })) return null;
    var union = unique(sets.reduce(function (acc, set) { return acc.concat(set); }, []));
    if (union.length !== 1) return null;
    if (union[0] === 'owner') return { text: '仅本人订阅', title: '家庭成员身份需另行确认是否符合' };
    if (union[0] === 'family') return { text: '仅家庭成员', title: '本人订阅身份需另行确认是否符合' };
    return null;
  }

  function variantTag(offers) {
    var byPlan = {};
    var any = false;
    (offers || []).forEach(function (offer) {
      var variants = Array.isArray(offer.variants) ? offer.variants : [];
      if (!variants.length) return;
      any = true;
      byPlan[offer.plan] = unique((byPlan[offer.plan] || []).concat(variants));
    });
    if (!any) return null;
    var plans = Object.keys(byPlan);
    var details = plans.map(function (plan) {
      return (L.PLAN_LABELS[plan] || plan) + '：' + byPlan[plan].join(' / ');
    }).join('；');
    if (plans.length === 1 && byPlan[plans[0]].length <= 3) {
      return {
        text: (L.PLAN_LABELS[plans[0]] || plans[0]) + ' 需子档 ' + byPlan[plans[0]].join(' / '),
        title: '子档限制：' + details
      };
    }
    return { text: '需对应子档', title: '子档限制：' + details };
  }

  function extraTag(offers) {
    var extras = [];
    (offers || []).forEach(function (offer) {
      var value = offer.extraRequirements;
      if (!value) return;
      (Array.isArray(value) ? value : [String(value)]).forEach(function (item) {
        if (item) extras.push(item);
      });
    });
    extras = unique(extras);
    if (!extras.length) return null;
    return {
      text: '有附加条件',
      title: '附加条件：' + extras.slice(0, 3).join('；') + (extras.length > 3 ? '…' : '')
    };
  }

  function describeRestrictions(offers) {
    var tags = [
      regionTag(offers),
      billingTag(offers),
      roleTag(offers),
      variantTag(offers),
      extraTag(offers)
    ].filter(Boolean);
    return tags.slice(0, MAX_TAGS);
  }

  return {
    describeRestrictions: describeRestrictions
  };
});
