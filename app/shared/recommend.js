/* 浏览目的与本机打开记录（v1.4 第 5 节）。
 * 只用场景分类与调用方传入的本机记录评分；不联网、不读外部使用历史。
 * 打开记录旧格式（纯数字）按次数保留，升级时补为 {count,lastAt}。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BenefitsRecommend = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var PURPOSES = ['general', 'office', 'study', 'create', 'dev'];
  var PURPOSE_LABELS = {
    general: '通用',
    office: '办公写作',
    study: '学习研究',
    create: '创作',
    dev: '开发'
  };

  var CATEGORY_SCORES = {
    office: { '办公与写作': 3, '会议与日程': 2, '笔记与研究': 1, '聊天与模型': 1 },
    study: { '笔记与研究': 3, '聊天与模型': 2, '办公与写作': 1, '会议与日程': 1 },
    create: { '图像与视频创作': 3, '聊天与模型': 1, '附赠与生态': 1 },
    dev: { '开发与 AI 工具': 3, '聊天与模型': 1, '笔记与研究': 1 }
  };

  function normalizePurpose(value) {
    return PURPOSES.indexOf(value) === -1 ? null : value;
  }

  function purposeLabel(value) {
    var purpose = normalizePurpose(value);
    return purpose ? PURPOSE_LABELS[purpose] : '';
  }

  /* 未设置或「通用」不加分，回退到人工维护的目录顺序。 */
  function purposeScore(benefit, purpose) {
    var key = normalizePurpose(purpose);
    if (!key || key === 'general') return 0;
    var table = CATEGORY_SCORES[key] || {};
    return table[benefit && benefit.category] || 0;
  }

  function normalizeRecord(value) {
    if (typeof value === 'number' && isFinite(value) && value > 0) {
      return { count: Math.floor(value), lastAt: null };
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      var count = Number(value.count);
      return {
        count: isFinite(count) && count > 0 ? Math.floor(count) : 0,
        lastAt: typeof value.lastAt === 'string' && value.lastAt ? value.lastAt : null
      };
    }
    return { count: 0, lastAt: null };
  }

  function normalizeOpenMap(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).forEach(function (key) {
      var record = normalizeRecord(raw[key]);
      if (record.count > 0 || record.lastAt) out[key] = record;
    });
    return out;
  }

  function recordOpen(map, key, atISO) {
    var target = map && typeof map === 'object' ? map : {};
    var record = normalizeRecord(target[key]);
    target[key] = {
      count: record.count + 1,
      lastAt: atISO || new Date().toISOString()
    };
    return target;
  }

  function countOf(value) {
    return normalizeRecord(value).count;
  }

  function lastAtOf(value) {
    var record = normalizeRecord(value);
    return record.lastAt || '';
  }

  return {
    PURPOSES: PURPOSES,
    PURPOSE_LABELS: PURPOSE_LABELS,
    CATEGORY_SCORES: CATEGORY_SCORES,
    normalizePurpose: normalizePurpose,
    purposeLabel: purposeLabel,
    purposeScore: purposeScore,
    normalizeRecord: normalizeRecord,
    normalizeOpenMap: normalizeOpenMap,
    recordOpen: recordOpen,
    countOf: countOf,
    lastAtOf: lastAtOf
  };
});
