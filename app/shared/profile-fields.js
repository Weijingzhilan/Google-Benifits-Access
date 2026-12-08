/* 订阅子档的显示名与套餐联动选项。
 * 选项优先从正式权益数据的 offer.variants 推导，避免界面与数据约定脱节。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BenefitsProfileFields = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var SUBTIER_LABELS = {
    '400gb': '400 GB',
    '2tb': '2 TB',
    '5tb': '5 TB',
    '10tb': '10 TB',
    '5x': '5x',
    '20x': '20x'
  };
  var SUBTIER_ORDER = ['400gb', '2tb', '5tb', '10tb', '5x', '20x'];

  function subTierLabel(value) {
    if (!value) return '';
    return SUBTIER_LABELS[value] || String(value);
  }

  function orderOf(value) {
    var index = SUBTIER_ORDER.indexOf(value);
    return index === -1 ? SUBTIER_ORDER.length : index;
  }

  function variantsForPlan(benefits, plan) {
    var seen = {};
    if (plan && Array.isArray(benefits)) {
      benefits.forEach(function (benefit) {
        (benefit.offers || []).forEach(function (offer) {
          if (offer.plan !== plan) return;
          (offer.variants || []).forEach(function (value) {
            if (SUBTIER_ORDER.indexOf(value) !== -1) seen[value] = true;
          });
        });
      });
    }
    return Object.keys(seen).sort(function (a, b) {
      var delta = orderOf(a) - orderOf(b);
      return delta || a.localeCompare(b);
    });
  }

  function normalizeSubTier(value, allowed) {
    if (typeof value !== 'string') return null;
    var trimmed = value.trim();
    if (!trimmed) return null;
    if (!Array.isArray(allowed)) return trimmed;
    return allowed.indexOf(trimmed) === -1 ? null : trimmed;
  }

  return {
    SUBTIER_LABELS: SUBTIER_LABELS,
    SUBTIER_ORDER: SUBTIER_ORDER,
    subTierLabel: subTierLabel,
    variantsForPlan: variantsForPlan,
    normalizeSubTier: normalizeSubTier
  };
});
