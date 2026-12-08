/* 离线地区搜索索引（v1.4 第 4 节）。
 * 只使用本机 Intl.DisplayNames 与内置别名，不联网、不读取系统地区。
 * 支持中文名、英文名、两位代码和常用别名（日本 / Japan / JP）。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BenefitsRegions = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var ZH_NAMES = {
    CN: '中国大陆', HK: '中国香港', TW: '中国台湾', MO: '中国澳门',
    US: '美国', GB: '英国', CA: '加拿大', AU: '澳大利亚', NZ: '新西兰',
    JP: '日本', KR: '韩国', SG: '新加坡', MY: '马来西亚', ID: '印度尼西亚',
    PH: '菲律宾', TH: '泰国', VN: '越南', IN: '印度', PK: '巴基斯坦',
    BD: '孟加拉国', LK: '斯里兰卡', NP: '尼泊尔',
    DE: '德国', FR: '法国', IT: '意大利', ES: '西班牙', PT: '葡萄牙',
    NL: '荷兰', BE: '比利时', LU: '卢森堡', CH: '瑞士', AT: '奥地利',
    IE: '爱尔兰', SE: '瑞典', NO: '挪威', DK: '丹麦', FI: '芬兰',
    IS: '冰岛', LI: '列支敦士登', PL: '波兰', CZ: '捷克', SK: '斯洛伐克',
    HU: '匈牙利', RO: '罗马尼亚', BG: '保加利亚', GR: '希腊', HR: '克罗地亚',
    SI: '斯洛文尼亚', RS: '塞尔维亚', EE: '爱沙尼亚', LV: '拉脱维亚',
    LT: '立陶宛', UA: '乌克兰', CY: '塞浦路斯', MT: '马耳他',
    BR: '巴西', MX: '墨西哥', AR: '阿根廷', CL: '智利', CO: '哥伦比亚',
    PE: '秘鲁', VE: '委内瑞拉', BO: '玻利维亚', EC: '厄瓜多尔',
    DO: '多米尼加', CR: '哥斯达黎加', GT: '危地马拉', HN: '洪都拉斯',
    NI: '尼加拉瓜', SV: '萨尔瓦多', PA: '巴拿马', PY: '巴拉圭', UY: '乌拉圭',
    ZA: '南非', NG: '尼日利亚', KE: '肯尼亚', EG: '埃及', MA: '摩洛哥',
    TZ: '坦桑尼亚', GH: '加纳', SN: '塞内加尔', TN: '突尼斯', ZW: '津巴布韦',
    SA: '沙特阿拉伯', AE: '阿联酋', QA: '卡塔尔', KW: '科威特', BH: '巴林',
    OM: '阿曼', JO: '约旦', LB: '黎巴嫩', IL: '以色列', TR: '土耳其',
    KZ: '哈萨克斯坦', GE: '格鲁吉亚', AZ: '阿塞拜疆'
  };

  var ALIASES = {
    CN: ['中国', 'china', 'mainland china'],
    HK: ['香港', 'hong kong', 'hongkong'],
    TW: ['台湾', '台灣', 'taiwan'],
    MO: ['澳门', '澳門', 'macau', 'macao'],
    US: ['usa', 'america', 'united states', 'u.s.', 'u.s.a.'],
    GB: ['uk', 'united kingdom', 'great britain', 'britain', 'england'],
    KR: ['south korea', 'korea', '南韩', '南韓'],
    JP: ['japan'],
    SG: ['singapore'],
    MY: ['malaysia'],
    ID: ['indonesia', '印尼'],
    PH: ['philippines'],
    TH: ['thailand'],
    VN: ['vietnam', 'viet nam', '越南'],
    IN: ['india'],
    AU: ['australia', '澳洲'],
    NZ: ['new zealand'],
    CA: ['canada'],
    DE: ['germany', 'deutschland'],
    FR: ['france'],
    ES: ['spain'],
    IT: ['italy'],
    BR: ['brazil', 'brasil'],
    MX: ['mexico'],
    AR: ['argentina'],
    SA: ['saudi arabia', '沙特'],
    AE: ['uae', 'united arab emirates', '阿联酋'],
    QA: ['qatar'],
    TR: ['turkey', 'türkiye'],
    ZA: ['south africa', '南非']
  };

  var zhDisplay = null;
  var enDisplay = null;
  try {
    zhDisplay = new Intl.DisplayNames(['zh-Hans', 'zh'], { type: 'region' });
  } catch (err) {
    zhDisplay = null;
  }
  try {
    enDisplay = new Intl.DisplayNames(['en'], { type: 'region' });
  } catch (err) {
    enDisplay = null;
  }

  function displayName(display, code, fallback) {
    if (!display) return fallback;
    try {
      var name = display.of(code);
      if (name && name !== code) return name;
    } catch (err) {
      /* 非法代码回退 */
    }
    return fallback;
  }

  function zhName(code) {
    return ZH_NAMES[code] || displayName(zhDisplay, code, code);
  }

  function enName(code) {
    return displayName(enDisplay, code, code);
  }

  function normalize(value) {
    return String(value === null || value === undefined ? '' : value)
      .toLowerCase()
      .replace(/[.\u3000]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function haystack(code, zh, en) {
    return normalize([code, zh, en].concat(ALIASES[code] || []).join(' '));
  }

  function option(code) {
    var zh = zhName(code);
    var en = enName(code);
    return {
      code: code,
      zh: zh,
      en: en,
      label: zh + '（' + code + '）',
      haystack: haystack(code, zh, en)
    };
  }

  function describe(codes) {
    return (codes || []).filter(function (code) {
      return typeof code === 'string' && /^[A-Z]{2}$/.test(code);
    }).map(option);
  }

  function matchesQuery(item, terms) {
    return terms.every(function (term) { return item.haystack.indexOf(term) !== -1; });
  }

  function rank(item, query) {
    var normalized = normalize(query);
    var fields = [normalize(item.code), normalize(item.zh), normalize(item.en)]
      .concat((ALIASES[item.code] || []).map(normalize));
    if (fields.indexOf(normalized) !== -1) return 3;
    var prefix = fields.some(function (field) {
      return field.indexOf(normalized) === 0;
    });
    return prefix ? 2 : 1;
  }

  /* 空查询返回全部候选；多个空格分隔的词须同时命中。 */
  function search(codes, query) {
    var items = describe(codes);
    var normalized = normalize(query);
    if (!normalized) return items;
    var terms = normalized.split(' ').filter(Boolean);
    var hits = [];
    items.forEach(function (item, index) {
      if (!matchesQuery(item, terms)) return;
      hits.push({ item: item, index: index, score: rank(item, normalized) });
    });
    hits.sort(function (a, b) {
      if (a.score !== b.score) return b.score - a.score;
      if (a.index !== b.index) return a.index - b.index;
      return a.item.code.localeCompare(b.item.code);
    });
    return hits.map(function (hit) { return hit.item; });
  }

  return {
    ZH_NAMES: ZH_NAMES,
    zhName: zhName,
    enName: enName,
    normalize: normalize,
    describe: describe,
    search: search
  };
});
