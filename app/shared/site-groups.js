/* 按网站分组、组合搜索与筛选、稳定排序（v1.4 第 4–7 节）。
 * 资格仍按每条权益独立判断；这里只负责把可见权益归入唯一网站组。
 * 排序综合：收藏 → 搜索相关性 → 浏览目的 → 本机打开记录（次数、最近） → 目录顺序。
 * 字母顺序不作主要规则；字符串只用于最终稳定并列。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./eligibility.js'),
      require('./site-map.js'),
      require('./recommend.js')
    );
  } else {
    root.BenefitsSiteGroups = factory(
      root.BenefitsLogic,
      root.BenefitsSiteMap,
      root.BenefitsRecommend
    );
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (L, SiteMap, Recommend) {
  'use strict';

  function termsOf(query) {
    return String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  }

  function includesTerms(text, terms) {
    var hay = String(text || '').toLowerCase();
    return terms.every(function (term) { return hay.indexOf(term) !== -1; });
  }

  function siteHaystack(site) {
    return [site.name]
      .concat(site.aliases || [])
      .join(' ')
      .toLowerCase();
  }

  function benefitHaystack(benefit) {
    return [
      benefit.name,
      benefit.oneLiner,
      benefit.category,
      (benefit.keywords || []).join(' '),
      benefit.description
    ].join(' ').toLowerCase();
  }

  function fallbackSite(benefit) {
    return {
      id: 'benefit:' + benefit.id,
      name: benefit.name,
      openUrl: null,
      aliases: [],
      fallback: true
    };
  }

  function sameSiteHome(entryUrl, openUrl) {
    if (!entryUrl || !openUrl) return false;
    var a;
    var b;
    try {
      a = new URL(entryUrl);
      b = new URL(openUrl);
    } catch (err) {
      return false;
    }
    if (a.hostname !== b.hostname) return false;
    var ap = normalizePath(a.pathname);
    var bp = normalizePath(b.pathname);
    return ap === bp;
  }

  function normalizePath(pathname) {
    var value = pathname.replace(/\/+$/, '') || '/';
    // Gmail 邮箱首页的账号路径视为同一个首页。
    value = value.replace(/^\/mail\/u\/\d+/, '') || '/';
    return value;
  }

  /* ---------- 搜索相关性 ---------- */

  function fieldScore(text, term, weight) {
    var hay = String(text || '').toLowerCase();
    if (!hay) return 0;
    var index = hay.indexOf(term);
    if (index === -1) return 0;
    if (hay === term) return weight + 3;
    if (index === 0) return weight + 1;
    return weight;
  }

  function relevanceOf(fields, terms) {
    var total = 0;
    terms.forEach(function (term) {
      var best = 0;
      fields.forEach(function (field) {
        var score = fieldScore(field.text, term, field.weight);
        if (score > best) best = score;
      });
      total += best;
    });
    return total;
  }

  function siteRelevance(site, terms) {
    if (!terms.length) return 0;
    return relevanceOf([
      { text: site.name, weight: 3 },
      { text: (site.aliases || []).join(' '), weight: 2 }
    ], terms);
  }

  function benefitRelevance(benefit, terms) {
    if (!terms.length) return 0;
    return relevanceOf([
      { text: benefit.name, weight: 3 },
      { text: (benefit.keywords || []).join(' '), weight: 2 },
      { text: benefit.oneLiner, weight: 1 },
      { text: benefit.category, weight: 1 },
      { text: benefit.description, weight: 1 }
    ], terms);
  }

  function buildGroups(benefits, options) {
    var opts = options || {};
    var sites = opts.siteMap || SiteMap.SITES;
    var byBenefit = SiteMap.assignment(sites);
    var favorites = opts.favorites instanceof Set
      ? opts.favorites
      : new Set(Array.isArray(opts.favorites) ? opts.favorites : []);
    var opens = opts.opens || {};
    var siteOpens = opts.siteOpens || {};
    var purpose = Recommend.normalizePurpose(opts.purpose);
    var terms = termsOf(opts.query);
    var view = opts.view === 'mine' ? 'mine' : 'all';
    var category = opts.category || 'all';
    var planFilter = opts.planFilter || 'all';
    var bySite = {};
    var order = [];
    var siteIndex = {};
    var benefitIndex = {};

    sites.forEach(function (site, index) { siteIndex[site.id] = index; });
    (benefits || []).forEach(function (benefit, index) { benefitIndex[benefit.id] = index; });

    if (view === 'mine' && (!opts.profile || !opts.profile.plan)) {
      return { groups: [], siteCount: 0, benefitCount: 0, matchedCount: 0, confirmCount: 0 };
    }

    (benefits || []).forEach(function (benefit) {
      var site = byBenefit[benefit.id] || fallbackSite(benefit);
      var evaluation = null;
      if (view === 'mine') {
        evaluation = L.evaluateBenefit(benefit, opts.profile, opts.todayISO);
        if (evaluation.state === 'hidden') return;
      }
      if (category !== 'all' && benefit.category !== category) return;
      if (view === 'all' && planFilter !== 'all') {
        var planHit = (benefit.offers || []).some(function (offer) { return offer.plan === planFilter; });
        if (!planHit) return;
      }
      if (terms.length) {
        var siteHit = includesTerms(siteHaystack(site), terms);
        var benefitHit = includesTerms(siteHaystack(site) + ' ' + benefitHaystack(benefit), terms);
        if (!siteHit && !benefitHit) return;
        // 网站名命中时保留该组全部可见权益；仅权益命中时只保留命中项。
      }

      if (!bySite[site.id]) {
        bySite[site.id] = {
          id: site.id,
          name: site.name,
          openUrl: site.openUrl || null,
          aliases: site.aliases || [],
          fallback: !!site.fallback,
          items: [],
          matchedCount: 0,
          confirmCount: 0,
          favorite: false,
          relevance: siteRelevance(site, terms),
          purposeScore: 0
        };
        order.push(site.id);
      }
      var group = bySite[site.id];
      var item = {
        benefit: benefit,
        evaluation: evaluation,
        relevance: benefitRelevance(benefit, terms),
        purposeScore: Recommend.purposeScore(benefit, purpose),
        favorite: favorites.has(benefit.id)
      };
      group.items.push(item);
      if (evaluation && evaluation.state === 'match') group.matchedCount += 1;
      if (evaluation && evaluation.state === 'confirm') group.confirmCount += 1;
      if (item.favorite) group.favorite = true;
      if (item.relevance > group.relevance) group.relevance = item.relevance;
      if (item.purposeScore > group.purposeScore) group.purposeScore = item.purposeScore;
    });

    var context = {
      terms: terms,
      favorites: favorites,
      opens: opens,
      siteOpens: siteOpens,
      view: view,
      siteIndex: siteIndex,
      benefitIndex: benefitIndex
    };

    var groups = order.map(function (id) { return bySite[id]; });
    groups.forEach(function (group) {
      group.items.sort(function (a, b) { return compareItems(a, b, context); });
    });
    groups.sort(function (a, b) { return compareGroups(a, b, context); });

    var benefitCount = groups.reduce(function (sum, group) { return sum + group.items.length; }, 0);
    var matchedCount = groups.reduce(function (sum, group) { return sum + group.matchedCount; }, 0);
    var confirmCount = groups.reduce(function (sum, group) { return sum + group.confirmCount; }, 0);
    return {
      groups: groups,
      siteCount: groups.length,
      benefitCount: benefitCount,
      matchedCount: matchedCount,
      confirmCount: confirmCount
    };
  }

  function compareGroups(a, b, context) {
    if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
    if (context.terms.length && a.relevance !== b.relevance) return b.relevance - a.relevance;
    if (a.purposeScore !== b.purposeScore) return b.purposeScore - a.purposeScore;
    var countA = Recommend.countOf(context.siteOpens[a.id]);
    var countB = Recommend.countOf(context.siteOpens[b.id]);
    if (countA !== countB) return countB - countA;
    var lastA = Recommend.lastAtOf(context.siteOpens[a.id]);
    var lastB = Recommend.lastAtOf(context.siteOpens[b.id]);
    if (lastA !== lastB) return lastB.localeCompare(lastA);
    var indexA = context.siteIndex[a.id];
    var indexB = context.siteIndex[b.id];
    if (indexA === undefined) indexA = Infinity;
    if (indexB === undefined) indexB = Infinity;
    if (indexA !== indexB) return indexA - indexB;
    return a.id.localeCompare(b.id);
  }

  function compareItems(a, b, context) {
    if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
    if (context.view === 'mine') {
      var ra = a.evaluation && a.evaluation.state === 'match' ? 0 : 1;
      var rb = b.evaluation && b.evaluation.state === 'match' ? 0 : 1;
      if (ra !== rb) return ra - rb;
    }
    if (context.terms.length && a.relevance !== b.relevance) return b.relevance - a.relevance;
    if (a.purposeScore !== b.purposeScore) return b.purposeScore - a.purposeScore;
    var countA = Recommend.countOf(context.opens[a.benefit.id]);
    var countB = Recommend.countOf(context.opens[b.benefit.id]);
    if (countA !== countB) return countB - countA;
    var lastA = Recommend.lastAtOf(context.opens[a.benefit.id]);
    var lastB = Recommend.lastAtOf(context.opens[b.benefit.id]);
    if (lastA !== lastB) return lastB.localeCompare(lastA);
    var indexA = context.benefitIndex[a.benefit.id];
    var indexB = context.benefitIndex[b.benefit.id];
    if (indexA === undefined) indexA = Infinity;
    if (indexB === undefined) indexB = Infinity;
    if (indexA !== indexB) return indexA - indexB;
    return a.benefit.id.localeCompare(b.benefit.id);
  }

  return {
    buildGroups: buildGroups,
    sameSiteHome: sameSiteHome,
    siteHaystack: siteHaystack,
    benefitHaystack: benefitHaystack
  };
});
