/* 场景分类的图标与配色键，供卡片与详情统一使用。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BenefitsCategoryVisuals = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var CATEGORY_META = {
    '聊天与模型': { key: 'chat', path: 'M4 5h16v10.5H9L4 19V5Zm4 5h8M8 12h5' },
    '办公与写作': { key: 'office', path: 'M5 4h10l4 4v12H5V4Zm10 0v4h4M8 12h8M8 16h8' },
    '笔记与研究': { key: 'notes', path: 'M6 3h12v18H6V3Zm3 5h6M9 12h6M9 16h4' },
    '图像与视频创作': { key: 'create', path: 'M4 5h16v14H4V5Zm0 11 4.5-4.5L12 15l3-2.5L20 16M8 9.5h.01' },
    '存储与相册': { key: 'storage', path: 'M12 3c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3ZM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3' },
    '会议与日程': { key: 'meeting', path: 'M4 6h16v14H4V6Zm4-3v4m8-4v4M4 10.5h16M8 14h3' },
    '开发与 AI 工具': { key: 'dev', path: 'M9 8 5 12l4 4m6-8 4 4-4 4M13 5l-2 14' },
    '附赠与生态': { key: 'ecosystem', path: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Zm6.5 11.5.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1Z' }
  };

  function meta(category) {
    return CATEGORY_META[category] || { key: 'other', path: 'M12 4l1.6 4.4L18 10l-4.4 1.6L12 16l-1.6-4.4L6 10l4.4-1.6L12 4Z' };
  }

  function iconHtml(category, className) {
    var item = meta(category);
    return '<svg class="' + className + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<path d="' + item.path + '"></path></svg>';
  }

  return {
    CATEGORY_META: CATEGORY_META,
    meta: meta,
    iconHtml: iconHtml
  };
});
