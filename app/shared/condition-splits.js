/* 人工识别的重复条件拆分（v1.4 第 7 节）。
 * 只处理与结构化规则等价、经人工确认属于同一条件的自由文本；
 * 不修改 data/benefits.json，不做关键词全局删除，不消除独立条件。
 * 映射按稳定权益 ID + 原文精确匹配，未映射的说明原样保留。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BenefitsConditionSplits = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAPPINGS = {
    'gmail-ai-overview': [
      {
        original: 'Gmail Live 仅美国 iOS/Android；需启用相关智能功能',
        clauses: [
          { text: 'Gmail Live 仅美国', dimension: 'region' },
          { text: 'Gmail Live 仅支持 iOS/Android 手机' },
          { text: '需启用相关智能功能' }
        ]
      }
    ]
  };

  var DIMENSIONS = ['region', 'billing', 'role', 'variant'];

  /* dims 是 evaluateOffer 的结构化判定结果。映射片段若对应某个结构化维度：
   * - 维度已满足：不再重复提示；
   * - 维度未知：结构化原因已经提示“未填写”，同样不重复；
   * - 维度冲突：整条规则已隐藏，不会走到这里。
   * 因此只要该维度参与了判定，自由文本中的等价片段就无需再次出现；
   * 设备、语言、年龄等无法结构化的独立条件始终保留。 */
  function split(benefitId, extraText, dims) {
    var original = String(extraText === null || extraText === undefined ? '' : extraText);
    if (!original) return [];
    var entries = MAPPINGS[benefitId] || [];
    var entry = null;
    for (var i = 0; i < entries.length; i += 1) {
      if (entries[i].original === original) {
        entry = entries[i];
        break;
      }
    }
    if (!entry) return [original];
    var result = [];
    entry.clauses.forEach(function (clause) {
      if (clause.dimension && dims && dims[clause.dimension]) return;
      result.push(clause.text);
    });
    return result;
  }

  function validateMappings(benefits) {
    var errors = [];
    var byId = {};
    (benefits || []).forEach(function (benefit) { byId[benefit.id] = benefit; });
    Object.keys(MAPPINGS).forEach(function (id) {
      var benefit = byId[id];
      if (!benefit) {
        errors.push(id + '：映射的权益不存在');
        return;
      }
      var extras = {};
      (benefit.offers || []).forEach(function (offer) {
        var list = Array.isArray(offer.extraRequirements)
          ? offer.extraRequirements
          : [offer.extraRequirements];
        list.forEach(function (item) { if (item) extras[item] = true; });
      });
      MAPPINGS[id].forEach(function (entry) {
        if (!extras[entry.original]) errors.push(id + '：未找到原文“' + entry.original + '”');
        if (!Array.isArray(entry.clauses) || entry.clauses.length === 0) {
          errors.push(id + '：拆分片段不能为空');
          return;
        }
        entry.clauses.forEach(function (clause) {
          if (!clause.text || typeof clause.text !== 'string') errors.push(id + '：片段说明必须是非空字符串');
          if (clause.dimension && DIMENSIONS.indexOf(clause.dimension) === -1) {
            errors.push(id + '：未知维度 ' + clause.dimension);
          }
        });
      });
    });
    return { ok: errors.length === 0, errors: errors };
  }

  return {
    MAPPINGS: MAPPINGS,
    split: split,
    validateMappings: validateMappings
  };
});
