'use strict';

(function () {
  var L = window.BenefitsLogic;
  var U = window.BenefitsUrlPolicy;
  var R = window.BenefitsRestrictions;
  var G = window.BenefitsSiteGroups;
  var N = window.BenefitsRenewal;
  var X = window.BenefitsRecommend;
  var Reg = window.BenefitsRegions;
  var P = window.BenefitsProfileFields;
  var CV = window.BenefitsCategoryVisuals;

  var KEY_PROFILE = 'pbn.profile.v1';
  var KEY_FAVORITES = 'pbn.favorites.v1';
  var KEY_OPENS = 'pbn.opens.v1';
  var KEY_SITE_OPENS = 'pbn.siteOpens.v1';
  var KEY_PURPOSE = 'pbn.purpose.v1';
  var KEY_THEME = 'pbn.theme.v1';
  var THEMES = ['system', 'light', 'dark'];
  var TODAY = L.todayISOFrom(new Date());

  var state = {
    data: null,
    source: null,
    fileName: null,
    loading: true,
    loadError: null,
    view: 'all',
    query: '',
    category: 'all',
    planFilter: 'all',
    profile: null,
    purpose: null,
    favorites: new Set(),
    opens: {},
    siteOpens: {},
    expandedSites: new Set(),
    detailId: null,
    modal: null,
    lastFocusEl: null,
    lastFocusCardId: null,
    onboardingDismissed: false,
    renewal: null,
    renewalNext: null,
    autostart: false,
    closeToTray: true,
    appVersion: '',
    theme: 'system'
  };

  var els = {};

  /* ---------- 本地存储 ---------- */

  function readJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (err) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      /* 本地存储不可用时仅本次会话生效 */
    }
  }

  function normalizeProfile(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (L.PLANS.indexOf(raw.plan) === -1) return null;
    return {
      plan: raw.plan,
      region: typeof raw.region === 'string' && raw.region ? raw.region : null,
      billing: raw.billing === 'paid' || raw.billing === 'trial' ? raw.billing : null,
      role: raw.role === 'owner' || raw.role === 'family' ? raw.role : null,
      subTier: typeof raw.subTier === 'string' && raw.subTier.trim() ? raw.subTier.trim() : null
    };
  }

  function allowedSubTiers(plan) {
    return P.variantsForPlan(state.data ? state.data.benefits : [], plan);
  }

  function sanitizeProfile(profile) {
    if (!profile || !state.data) return profile;
    var subTier = P.normalizeSubTier(profile.subTier, allowedSubTiers(profile.plan));
    if (subTier === profile.subTier) return profile;
    return Object.assign({}, profile, { subTier: subTier });
  }

  function saveProfile(profile) {
    state.profile = profile;
    writeJson(KEY_PROFILE, profile);
  }

  function loadFavorites() {
    var raw = readJson(KEY_FAVORITES, []);
    state.favorites = new Set(Array.isArray(raw) ? raw.filter(function (id) { return typeof id === 'string'; }) : []);
  }

  function persistFavorites() {
    writeJson(KEY_FAVORITES, Array.from(state.favorites));
  }

  function persistOpens() {
    writeJson(KEY_OPENS, state.opens);
  }

  function persistSiteOpens() {
    writeJson(KEY_SITE_OPENS, state.siteOpens);
  }

  function savePurpose(value) {
    state.purpose = X.normalizePurpose(value);
    writeJson(KEY_PURPOSE, state.purpose);
  }

  function normalizeTheme(value) {
    return THEMES.indexOf(value) === -1 ? 'system' : value;
  }

  function themeLabel(value) {
    if (value === 'light') return '浅色';
    if (value === 'dark') return '深色';
    return '跟随系统';
  }

  function resolvedTheme() {
    if (state.theme !== 'system') return state.theme;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function applyTheme(value) {
    state.theme = normalizeTheme(value);
    document.documentElement.setAttribute('data-theme', resolvedTheme());
    writeJson(KEY_THEME, state.theme);
    if (els.themeButton) {
      els.themeButton.title = '主题：' + themeLabel(state.theme) + '（点击切换）';
      els.themeButton.setAttribute('aria-label', '切换主题，当前' + themeLabel(state.theme));
    }
    if (els.themeIcon) {
      els.themeIcon.textContent = state.theme === 'dark' ? '☾' : state.theme === 'light' ? '☀' : '◐';
    }
  }

  function cycleTheme() {
    var index = THEMES.indexOf(state.theme);
    applyTheme(THEMES[(index + 1) % THEMES.length]);
    toast('主题已切换为：' + themeLabel(state.theme), null);
  }

  /* ---------- 工具 ---------- */

  function esc(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function findBenefit(id) {
    if (!state.data) return null;
    for (var i = 0; i < state.data.benefits.length; i += 1) {
      if (state.data.benefits[i].id === id) return state.data.benefits[i];
    }
    return null;
  }

  function lastVerified() {
    return state.data ? L.maxVerifiedAt(state.data) : null;
  }

  function toast(message, kind) {
    var root = document.getElementById('toast-root');
    if (!root) return;
    var node = document.createElement('div');
    node.className = 'toast' + (kind ? ' is-' + kind : '');
    node.textContent = message;
    root.appendChild(node);
    setTimeout(function () {
      if (node.parentNode) node.parentNode.removeChild(node);
    }, kind === 'error' ? 5600 : 3800);
  }

  function describeProfile(profile, short) {
    if (!profile) return '未设置订阅';
    var head = L.PLAN_LABELS[profile.plan] + ' 订阅';
    var parts = [];
    if (profile.billing) parts.push(L.BILLING_LABELS[profile.billing]);
    if (profile.role) parts.push(L.ROLE_LABELS[profile.role]);
    if (profile.region) parts.push(L.regionLabel(profile.region));
    if (profile.subTier) parts.push('子档 ' + P.subTierLabel(profile.subTier));
    if (short) {
      return head + (parts.length ? ' · ' + parts.slice(0, 2).join(' · ') : '');
    }
    return head + (parts.length ? '（' + parts.join(' · ') + '）' : '（地区、付费方式等信息未填写）');
  }

  function hasFilters() {
    return state.query.trim() !== '' ||
      state.category !== 'all' ||
      (state.view === 'all' && state.planFilter !== 'all');
  }

  function clearFilters() {
    state.query = '';
    state.category = 'all';
    state.planFilter = 'all';
    els.search.value = '';
    els.category.value = 'all';
    els.plan.value = 'all';
    updateClearButton();
    renderMain();
  }

  function updateClearButton() {
    els.clearFilters.hidden = !hasFilters();
  }

  function computeGroups() {
    return G.buildGroups(state.data ? state.data.benefits : [], {
      view: state.view,
      profile: state.profile,
      todayISO: TODAY,
      query: state.query,
      category: state.category,
      planFilter: state.planFilter,
      purpose: state.purpose,
      favorites: state.favorites,
      opens: state.opens,
      siteOpens: state.siteOpens
    });
  }

  /* ---------- 渲染：头部 / 横幅 / 工具栏 ---------- */

  function renderHeader() {
    els.tabMine.setAttribute('aria-pressed', String(state.view === 'mine'));
    els.tabAll.setAttribute('aria-pressed', String(state.view === 'all'));
    if (state.profile) {
      els.profileLabel.textContent = describeProfile(state.profile, true);
      els.profileEdit.textContent = '修改';
      els.profileDot.classList.add('is-set');
    } else {
      els.profileLabel.textContent = '未设置订阅';
      els.profileEdit.textContent = '设置';
      els.profileDot.classList.remove('is-set');
    }
    els.profileButton.title = describeProfile(state.profile, false);
    var renewalOn = !!(state.renewal && state.renewal.enabled);
    if (els.renewalDot) els.renewalDot.hidden = !renewalOn;
    if (els.renewalButton) {
      els.renewalButton.title = renewalOn
        ? '续费提醒已开启' + (state.renewalNext ? ' · 下次提醒 ' + state.renewalNext.triggerDate : '')
        : '续费提醒设置';
    }
  }

  function renderBanners() {
    var html = '';
    if (state.source === 'sample') {
      html +=
        '<div class="banner banner--sample" role="note">' +
        '<span class="banner-badge">样例</span>' +
        '<span class="banner-text">当前使用界面样例数据，仅用于演示交互，<strong>不是已核实的真实权益</strong>；接入正式数据后自动替换。</span>' +
        '</div>';
    }
    if (!state.profile && !state.onboardingDismissed && state.view === 'all') {
      html +=
        '<div class="banner banner--info">' +
        '<span class="banner-badge">首次使用</span>' +
        '<span class="banner-text">设置我的订阅，可直接看到「匹配」与「需确认」的权益；也可以随时浏览全部权益。</span>' +
        '<span class="banner-actions">' +
        '<button class="btn btn-primary btn-sm" type="button" data-action="open-profile">设置我的订阅</button>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-action="dismiss-onboarding">跳过</button>' +
        '</span></div>';
    }
    els.bannerSlot.innerHTML = html;
  }

  function renderToolbar() {
    if (document.activeElement !== els.search && els.search.value !== state.query) {
      els.search.value = state.query;
    }
    els.category.value = state.category;
    els.plan.value = state.planFilter;
    els.planWrap.hidden = state.view === 'mine';
    var purposeLabel = X.purposeLabel(state.purpose);
    els.sortPurpose.hidden = !purposeLabel;
    els.sortPurpose.textContent = purposeLabel ? '排序偏好：' + purposeLabel : '';
    updateClearButton();
  }

  function renderStatus() {
    if (state.loading) {
      els.dataMeta.textContent = '正在读取权益数据…';
      return;
    }
    if (state.loadError) {
      els.dataMeta.textContent = '数据读取失败，未展示任何权益。';
      return;
    }
    var bits = [state.data.dataVersion];
    bits.push(state.source === 'sample' ? '样例数据（非真实权益）' : '正式数据');
    bits.push('最近核实 ' + (lastVerified() || '未知'));
    bits.push(state.data.benefits.length + ' 条权益');
    els.dataMeta.textContent = bits.join(' · ');
  }

  /* ---------- 渲染：主内容 ---------- */

  function renderMain() {
    if (state.loading) {
      els.main.innerHTML =
        '<div class="state-panel"><div class="state-icon">…</div><h2>正在读取权益数据</h2>' +
        '<p>从本地数据文件加载，不访问网络。</p></div>';
      return;
    }
    if (state.loadError) {
      var details = (state.loadError || []).slice(0, 10).join('\n');
      els.main.innerHTML =
        '<div class="state-panel is-error"><div class="state-icon">!</div><h2>权益数据无法加载</h2>' +
        '<p>数据文件缺失、损坏或不符合 v1.2 数据契约。为免误导，此时不展示任何权益。</p>' +
        (details ? '<pre class="state-detail">' + esc(details) + '</pre>' : '') +
        '<div class="state-actions"><button class="btn btn-primary" type="button" data-action="retry-load">重新读取</button></div>' +
        '</div>';
      return;
    }

    var grouped = computeGroups();
    var mineNeedsProfile = state.view === 'mine' && !state.profile;

    if (mineNeedsProfile) {
      els.main.innerHTML =
        '<div class="state-panel"><div class="state-icon">◎</div>' +
        '<h2>先设置你的订阅</h2>' +
        '<p>「我的权益」只按你手动填写的信息筛选：信息不足时不会推断地区或资格，也不会把条目写成「已开通」。也可以继续浏览全部权益。</p>' +
        '<div class="state-actions">' +
        '<button class="btn btn-primary" type="button" data-action="open-profile">设置我的订阅</button>' +
        '<button class="btn btn-secondary" type="button" data-action="switch-all">浏览全部权益</button>' +
        '</div></div>';
      return;
    }

    var empty = grouped.groups.length === 0;
    var bar = '<div class="results-bar"><div class="results-title">';
    bar += '<h2 id="results-heading">' + (state.view === 'mine' ? '我的权益' : '全部权益') + '</h2>';
    if (state.view === 'mine') {
      bar += '<span class="results-count">匹配 ' + grouped.matchedCount + ' 项 · 需确认 ' + grouped.confirmCount +
        ' 项 · ' + grouped.siteCount + ' 个网站 · ' + grouped.benefitCount + ' 项权益</span>';
    } else {
      bar += '<span class="results-count">' + grouped.siteCount + ' 个网站 · ' + grouped.benefitCount + ' 项权益</span>';
      bar += '<span class="group-desc">按网站展示；搜索、分类与临时套餐过滤作用于组内权益。</span>';
    }
    bar += '</div><div class="filter-chips">' + activeFilterChips() + '</div></div>';

    if (empty) {
      if (hasFilters()) {
        els.main.innerHTML = bar + noResultsPanel();
      } else if (state.view === 'mine') {
        els.main.innerHTML =
          '<div class="state-panel"><div class="state-icon">✓</div><h2>没有可显示的网站</h2>' +
          '<p>按当前订阅资料没有找到候选权益。可以调整订阅设置，或浏览完整目录核对。</p>' +
          '<div class="state-actions">' +
          '<button class="btn btn-primary" type="button" data-action="open-profile">修改订阅设置</button>' +
          '<button class="btn btn-secondary" type="button" data-action="switch-all">浏览全部权益</button>' +
          '</div></div>';
      } else {
        els.main.innerHTML = bar + noResultsPanel();
      }
      return;
    }

    var cards = '';
    grouped.groups.forEach(function (group) {
      cards += siteCardHtml(group);
    });
    els.main.innerHTML = bar + '<div class="site-grid">' + cards + '</div>';
  }

  function activeFilterChips() {
    var chips = [];
    if (state.query.trim()) chips.push('搜索：<strong>' + esc(state.query.trim()) + '</strong>');
    if (state.category !== 'all') chips.push('分类：<strong>' + esc(state.category) + '</strong>');
    if (state.view === 'all' && state.planFilter !== 'all') {
      chips.push('套餐：<strong>' + L.PLAN_LABELS[state.planFilter] + '（临时）</strong>');
    }
    return chips.map(function (c) { return '<span class="filter-chip">' + c + '</span>'; }).join('');
  }

  function noResultsPanel() {
    var reasons = [];
    if (state.query.trim()) reasons.push('搜索关键词「' + state.query.trim() + '」');
    if (state.category !== 'all') reasons.push('场景分类「' + state.category + '」');
    if (state.view === 'all' && state.planFilter !== 'all') reasons.push('套餐「' + L.PLAN_LABELS[state.planFilter] + '」');
    return '<div class="state-panel"><div class="state-icon">?</div>' +
      '<h2>没有找到符合条件的权益</h2>' +
      '<p>' + (reasons.length ? '没有同时满足 ' + esc(reasons.join('、')) + ' 的条目。' : '当前筛选条件下没有条目。') +
      '可以清除筛选，或换一个更宽泛的关键词。</p>' +
      '<div class="state-actions">' +
      '<button class="btn btn-primary" type="button" data-action="clear-filters">清除筛选</button>' +
      '<button class="btn btn-secondary" type="button" data-action="open-profile">调整我的订阅</button>' +
      '</div></div>';
  }

  function staleOffers(benefit) {
    return (benefit.offers || []).filter(function (offer) {
      return L.isOfferStale(benefit, offer, TODAY);
    });
  }

  function representativeLimit(benefit, evaluation) {
    var offers = [];
    if (evaluation && evaluation.matched.length) offers = evaluation.matched.map(function (m) { return m.offer; });
    else if (evaluation && evaluation.confirm.length) offers = evaluation.confirm.map(function (c) { return c.offer; });
    else offers = benefit.offers || [];
    var limits = [];
    offers.forEach(function (offer) {
      if (offer.limitText && limits.indexOf(offer.limitText) === -1) limits.push(offer.limitText);
    });
    if (limits.length === 0) return { text: null, varied: false };
    if (limits.length === 1) return { text: limits[0], varied: false };
    return { text: null, varied: true };
  }

  function offersForCard(benefit, evaluation) {
    if (evaluation && evaluation.matched.length) {
      return evaluation.matched.map(function (item) { return item.offer; });
    }
    if (evaluation && evaluation.confirm.length) {
      return evaluation.confirm.map(function (item) { return item.offer; });
    }
    return benefit.offers || [];
  }

  function benefitStatusTag(evaluation) {
    if (!evaluation) return '';
    if (evaluation.state === 'match') return '<span class="status-tag is-ok">匹配</span>';
    if (evaluation.state === 'confirm') return '<span class="status-tag is-warn">需确认</span>';
    return '';
  }

  function sourceSummary(benefit) {
    var source = (benefit.sources || [])[0];
    if (!source) return '';
    var stale = L.isSourceStale(source.verifiedAt, TODAY);
    return esc(source.label) + ' · 核实 ' + esc(source.verifiedAt) +
      (stale ? '（待复核）' : '') +
      (benefit.sources.length > 1 ? '，等 ' + benefit.sources.length + ' 条来源' : '');
  }

  function representativeText(group) {
    var names = group.items.slice(0, 3).map(function (item) { return item.benefit.name; });
    return names.join('、') + (group.items.length > 3 ? ' 等' : '');
  }

  function categoryChip(category) {
    var meta = CV.meta(category);
    return '<span class="chip chip--category" data-cat="' + esc(meta.key) + '">' +
      CV.iconHtml(category, 'cat-icon') + esc(category) + '</span>';
  }

  function categoryBadges(group) {
    var seen = {};
    var html = '';
    group.items.forEach(function (item) {
      var category = item.benefit.category;
      if (seen[category]) return;
      seen[category] = true;
      var meta = CV.meta(category);
      html += '<span class="site-cat-badge" data-cat="' + esc(meta.key) + '" title="' + esc(category) + '">' +
        CV.iconHtml(category, 'cat-icon') + '</span>';
    });
    return html ? '<span class="site-cats" aria-label="包含的分类">' + html + '</span>' : '';
  }

  function regionSummary(benefit, evaluation) {
    var offers = offersForCard(benefit, evaluation);
    if (!offers.length) return null;
    var restricted = offers.filter(function (offer) {
      return Array.isArray(offer.regions) && offer.regions.length > 0;
    });
    if (!restricted.length) {
      return { text: '不限', title: '数据未标注地区限制；仍以 Google 官方可用性为准' };
    }
    var union = [];
    restricted.forEach(function (offer) {
      offer.regions.forEach(function (code) {
        if (union.indexOf(code) === -1) union.push(code);
      });
    });
    var names = union.map(function (code) { return L.regionLabel(code); });
    var partial = restricted.length !== offers.length;
    var text = union.length <= 3
      ? (partial ? '部分限 ' : '') + union.map(function (code) { return L.regionLabel(code); }).join('、')
      : (partial ? '部分限 ' : '限 ') + union.length + ' 个地区';
    return {
      text: text,
      title: (partial ? '部分规则有地区限制：' : '允许地区：') + names.join('、')
    };
  }

  function siteCardHtml(group) {
    var expanded = state.expandedSites.has(group.id);
    var openCheck = group.openUrl ? U.validate(group.openUrl) : null;
    var openButton = openCheck && openCheck.ok
      ? '<button class="btn btn-secondary btn-sm" type="button" data-action="open-site" data-site-id="' +
        esc(group.id) + '" data-url="' + esc(openCheck.url) + '">打开网站 ↗</button>'
      : '';
    var statuses = '';
    if (state.view === 'mine') {
      if (group.matchedCount > 0) {
        statuses += '<span class="count-pill is-match">匹配 ' + group.matchedCount + '</span>';
      }
      if (group.confirmCount > 0) {
        statuses += '<span class="count-pill is-confirm">需确认 ' + group.confirmCount + '</span>';
      }
    }
    var bodyId = 'site-body-' + group.id;
    var body = expanded
      ? '<div class="site-body" id="' + esc(bodyId) + '">' +
        group.items.map(function (item) { return benefitRowHtml(item, group); }).join('') +
        '</div>'
      : '';

    return '<article class="site-card' + (group.favorite ? ' is-favorite' : '') +
      (expanded ? ' is-expanded' : '') + '" data-site-id="' + esc(group.id) + '">' +
      '<div class="site-card-head"><div class="site-card-heading">' +
      '<h3 class="site-name">' + esc(group.name) + '</h3>' +
      categoryBadges(group) +
      (group.favorite ? '<span class="site-favorite-mark" title="组内含收藏" aria-label="组内含收藏">★</span>' : '') +
      '<span class="site-count">' + group.items.length + ' 项权益</span>' +
      statuses +
      '</div><div class="site-card-actions">' +
      '<button class="btn btn-primary btn-sm" type="button" data-action="toggle-site" data-site-id="' +
      esc(group.id) + '" aria-expanded="' + expanded + '" aria-controls="' + esc(bodyId) + '">' +
      (expanded ? '收起' : '展开权益') + '</button>' +
      openButton +
      '</div></div>' +
      '<p class="site-reps"><span class="site-reps-label">代表性权益</span>' + esc(representativeText(group)) + '</p>' +
      (group.fallback ? '<p class="site-fallback">该条目暂无独立产品首页，入口见组内。</p>' : '') +
      body +
      '</article>';
  }

  function benefitRowHtml(item, group) {
    var benefit = item.benefit;
    var evaluation = item.evaluation;
    var favorite = state.favorites.has(benefit.id);
    var entryLabel = L.ENTRY_LABELS[benefit.entryType] || '查看资格';
    var urlCheck = U.validate(benefit.entryUrl);
    var plans = L.planSummary(benefit.offers).map(function (p) { return L.PLAN_LABELS[p]; }).join(' / ');
    var limitInfo = representativeLimit(benefit, evaluation);
    var stale = staleOffers(benefit).length > 0;
    var restrictionTags = R.describeRestrictions(offersForCard(benefit, evaluation)).filter(function (tag) {
      return tag.title.indexOf('允许地区：') !== 0;
    });
    var regionInfo = regionSummary(benefit, evaluation);
    var categoryMeta = CV.meta(benefit.category);
    var isConfirm = evaluation && evaluation.state === 'confirm';

    var chips = '';
    chips += categoryChip(benefit.category);
    if (plans) chips += '<span class="chip chip--plan">' + esc(plans) + '</span>';
    if (regionInfo) {
      chips += '<span class="chip chip--region" title="' + esc(regionInfo.title) + '">地区：' + esc(regionInfo.text) + '</span>';
    }
    if (limitInfo.text) {
      chips += '<span class="chip chip--limit" title="' + esc(limitInfo.text) + '">' + L.LIMIT_LABEL + esc(limitInfo.text) + '</span>';
    } else if (limitInfo.varied) {
      chips += '<span class="chip chip--limit" title="不同套餐额度不同，详见详情">' + L.LIMIT_LABEL + '按套餐不同</span>';
    } else {
      chips += '<span class="chip chip--limit" title="数据未提供额度，不代表不限">' + L.LIMIT_LABEL + '未知</span>';
    }
    restrictionTags.forEach(function (tag) {
      chips += '<span class="chip chip--restrict" title="' + esc(tag.title) + '">' + esc(tag.text) + '</span>';
    });
    if (stale) chips += '<span class="chip chip--stale">含待复核规则</span>';

    var reasons = '';
    if (isConfirm && evaluation.confirm.length) {
      var flat = [];
      evaluation.confirm.forEach(function (c) {
        c.reasons.forEach(function (r) { if (flat.indexOf(r) === -1) flat.push(r); });
      });
      var visible = flat.slice(0, 2);
      if (visible.length) {
        reasons = '<ul class="confirm-reasons" aria-label="需确认的原因">' +
          visible.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') +
          (flat.length > visible.length ? '<li>还有 ' + (flat.length - visible.length) + ' 条待确认信息，见详情</li>' : '') +
          '</ul>';
      }
    }

    var sameEntry = G.sameSiteHome(benefit.entryUrl, group.openUrl);
    var entryButton = sameEntry
      ? ''
      : '<button class="btn ' + (isConfirm ? 'btn-secondary' : 'btn-primary') + ' btn-sm" type="button" data-action="open-entry" data-id="' +
        esc(benefit.id) + '"' + (urlCheck.ok ? '' : ' disabled title="' + esc(urlCheck.reason) + '"') + '>' +
        entryLabel + '</button>';
    var detailClass = isConfirm || !entryButton ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm';
    var detailLabel = isConfirm ? '查看条件' : '详情';

    return '<div class="benefit-row" data-cat="' + esc(categoryMeta.key) + '" data-benefit-id="' + esc(benefit.id) + '">' +
      '<div class="benefit-row-head">' +
      '<h4>' + esc(benefit.name) + '</h4>' +
      benefitStatusTag(evaluation) +
      '<button class="star-button star-button--row' + (favorite ? ' is-on' : '') + '" type="button" data-action="toggle-favorite" data-id="' + esc(benefit.id) + '"' +
      ' aria-pressed="' + favorite + '" aria-label="' + (favorite ? '取消收藏 ' : '收藏 ') + esc(benefit.name) + '" title="' + (favorite ? '取消收藏' : '收藏') + '">' +
      (favorite ? '★' : '☆') + '</button></div>' +
      '<p class="one-liner">' + esc(benefit.oneLiner) + '</p>' +
      '<div class="card-chips">' + chips + '</div>' +
      reasons +
      '<p class="benefit-meta"><span class="meta-label">官方依据</span>' + sourceSummary(benefit) + '</p>' +
      '<div class="benefit-row-actions">' +
      '<button class="' + detailClass + '" type="button" data-action="open-detail" data-id="' + esc(benefit.id) +
      '" data-focus-id="benefit-' + esc(benefit.id) + '">' + detailLabel + '</button>' +
      entryButton +
      '</div></div>';
  }

  function render() {
    renderHeader();
    renderBanners();
    renderToolbar();
    renderMain();
    renderStatus();
  }

  /* ---------- 外链 ---------- */

  async function openExternalUrl(rawUrl) {
    var check = U.validate(rawUrl);
    if (!check.ok) {
      toast('无法打开链接：' + check.reason, 'error');
      return false;
    }
    var result = null;
    try {
      result = await window.benefitsApi.openExternal(check.url);
    } catch (err) {
      result = { ok: false, error: '主进程通信失败' };
    }
    if (result && result.ok) {
      toast('已交给系统默认浏览器打开 Google 官方页面。', null);
      return true;
    }
    toast('打开链接失败' + (result && result.error ? '：' + result.error : '') +
      '。请稍后重试，或从详情中的官方来源手动打开。', 'error');
    return false;
  }

  async function openEntry(benefitId) {
    var benefit = findBenefit(benefitId);
    if (!benefit) return;
    var opened = await openExternalUrl(benefit.entryUrl);
    if (opened) {
      X.recordOpen(state.opens, benefit.id);
      persistOpens();
    }
  }

  async function openSite(siteId, url) {
    var opened = await openExternalUrl(url);
    if (opened && siteId) {
      X.recordOpen(state.siteOpens, siteId);
      persistSiteOpens();
    }
  }

  /* ---------- 收藏 ---------- */

  function findActionNode(root, action, id) {
    var nodes = root.querySelectorAll('[data-action]');
    for (var i = 0; i < nodes.length; i += 1) {
      if (nodes[i].getAttribute('data-action') === action && nodes[i].getAttribute('data-id') === id) {
        return nodes[i];
      }
    }
    return null;
  }

  function toggleFavorite(id) {
    if (state.favorites.has(id)) state.favorites.delete(id);
    else state.favorites.add(id);
    persistFavorites();
    var zoom = els.main.scrollTop;
    renderMain();
    els.main.scrollTop = zoom;
    if (state.modal === 'detail' && state.detailId === id) {
      renderDetail(true);
      return;
    }
    var star = findActionNode(els.main, 'toggle-favorite', id);
    if (star) star.focus();
  }

  /* ---------- 详情 ---------- */

  var modalRoot = function () { return document.getElementById('modal-root'); };

  function openDetail(id, triggerEl) {
    var benefit = findBenefit(id);
    if (!benefit) return;
    state.detailId = id;
    state.modal = 'detail';
    state.lastFocusEl = triggerEl || document.activeElement;
    state.lastFocusCardId = id;
    renderDetail(false);
  }

  function offerConditionChips(offer) {
    var chips = [];
    (offer.regions || []).forEach(function (code) {
      chips.push('地区：' + L.regionLabel(code));
    });
    (offer.billing || []).forEach(function (value) {
      chips.push('付费方式：' + (L.BILLING_LABELS[value] || value));
    });
    (offer.roles || []).forEach(function (value) {
      chips.push('身份：' + (L.ROLE_LABELS[value] || value));
    });
    (offer.variants || []).forEach(function (value) {
      chips.push('子档：' + (L.PLAN_LABELS[value] || value));
    });
    if (offer.extraRequirements) chips.push('附加条件');
    return chips.map(function (text) {
      return '<span class="chip">' + esc(text) + '</span>';
    }).join('');
  }

  function offerRowHtml(benefit, offer) {
    var stale = L.isOfferStale(benefit, offer, TODAY);
    var evaluation = state.profile ? L.evaluateOffer(offer, benefit, state.profile, TODAY) : null;
    var isMatched = evaluation && evaluation.status === 'satisfied';
    var html = '<div class="offer-row' + (isMatched ? ' is-matched' : '') + '">';
    html += '<div class="offer-row-head"><span class="plan-badge">' + L.PLAN_LABELS[offer.plan] + '</span>';
    html += '<span class="status-tag ' + (offer.verifyStatus === 'confirmed' ? 'is-ok' : 'is-warn') + '">' +
      (L.VERIFY_LABELS[offer.verifyStatus] || offer.verifyStatus) + '</span>';
    if (stale) html += '<span class="status-tag is-warn">待复核</span>';
    if (isMatched) html += '<span class="status-tag is-ok">与你的资料匹配</span>';
    html += '<span class="offer-limit">' + (offer.limitText
      ? L.LIMIT_LABEL + esc(offer.limitText)
      : L.LIMIT_LABEL + '未知（不代表不限）') + '</span>';
    html += '</div>';
    var chips = offerConditionChips(offer);
    if (chips) html += '<div class="offer-conditions">' + chips + '</div>';
    if (offer.extraRequirements) {
      var extras = Array.isArray(offer.extraRequirements) ? offer.extraRequirements : [offer.extraRequirements];
      html += '<ul class="offer-reasons"><li>' + esc(extras.join('；')) + '</li></ul>';
    }
    if (evaluation && evaluation.status === 'unknown' && evaluation.reasons.length) {
      html += '<ul class="offer-reasons">' + evaluation.reasons.map(function (r) {
        return '<li>' + esc(r) + '</li>';
      }).join('') + '</ul>';
    }
    html += '</div>';
    return html;
  }

  function renderDetail(keepFavoriteFocus) {
    var benefit = findBenefit(state.detailId);
    if (!benefit) { closeModal(); return; }
    var entryLabel = L.ENTRY_LABELS[benefit.entryType] || '查看资格';
    var urlCheck = U.validate(benefit.entryUrl);
    var favorite = state.favorites.has(benefit.id);
    var plans = L.planSummary(benefit.offers).map(function (p) { return L.PLAN_LABELS[p]; }).join(' / ');

    var offersHtml = benefit.offers.map(function (offer) {
      return offerRowHtml(benefit, offer);
    }).join('');

    var sourcesHtml = benefit.sources.map(function (source) {
      var stale = L.isSourceStale(source.verifiedAt, TODAY);
      var sourceCheck = U.validate(source.url);
      return '<div class="source-row">' +
        '<span class="source-label">' + esc(source.label) + '</span>' +
        '<span class="source-date">核实 ' + esc(source.verifiedAt) + '</span>' +
        (stale ? '<span class="status-tag is-warn">待复核</span>' : '') +
        '<button class="source-link" type="button" data-action="open-source" data-url="' + esc(source.url) + '"' +
        (sourceCheck.ok ? '' : ' disabled title="' + esc(sourceCheck.reason) + '"') + '>打开来源 ↗</button>' +
        '</div>';
    }).join('');

    var html =
      '<div class="modal-backdrop" data-action="backdrop" role="presentation">' +
      '<section class="modal" role="dialog" aria-modal="true" aria-labelledby="detail-title">' +
      '<div class="modal-head"><div class="modal-head-text">' +
      '<div class="modal-eyebrow">' + esc(benefit.category) + ' · ' + entryLabel + '</div>' +
      '<h2 id="detail-title">' + esc(benefit.name) + '</h2>' +
      '<div class="card-chips">' + categoryChip(benefit.category) +
      '<span class="chip chip--plan">' + esc(plans) + '</span>' +
      (state.source === 'sample' ? '<span class="chip chip--stale">样例条目 · 非真实权益</span>' : '') +
      (staleOffers(benefit).length ? '<span class="chip chip--stale">含待复核规则</span>' : '') +
      '</div></div>' +
      '<button class="modal-close" type="button" data-action="close-modal" aria-label="关闭详情">×</button></div>' +
      '<div class="modal-body">' +
      '<p class="detail-para">' + esc(benefit.description) + '</p>' +
      (benefit.usageHint ? '<div class="detail-section"><h3>在哪里用</h3><p class="detail-para usage-hint">' +
        esc(benefit.usageHint) + '</p></div>' : '') +
      '<div class="detail-section"><h3>适用套餐与条件</h3><div class="offer-list">' + offersHtml + '</div></div>' +
      '<div class="detail-section"><h3>官方来源与核实日期</h3><div class="source-list">' + sourcesHtml + '</div></div>' +
      '<div class="detail-note"><span aria-hidden="true">i</span><span>入口只会在系统默认浏览器中打开 Google 官方页面；是否已登录或功能可用，取决于你的账号与地区。</span></div>' +
      '</div>' +
      '<div class="modal-foot">' +
      '<button class="btn btn-primary" type="button" data-action="open-entry" data-id="' + esc(benefit.id) + '"' +
      (urlCheck.ok ? '' : ' disabled title="' + esc(urlCheck.reason) + '"') + '>' + entryLabel + '</button>' +
      '<button class="btn btn-secondary" type="button" data-action="toggle-favorite" data-id="' + esc(benefit.id) + '" aria-pressed="' + favorite + '">' +
      (favorite ? '已收藏' : '收藏') + '</button>' +
      '<span class="foot-note">' + (state.source === 'sample' ? '样例数据，不能作为真实权益依据。' : '按官方来源核对；条件不明时请先查看资格。') + '</span>' +
      '</div></section></div>';

    modalRoot().innerHTML = html;
    var closeBtn = modalRoot().querySelector('[data-action="close-modal"]');
    if (closeBtn) closeBtn.focus();
    if (keepFavoriteFocus) {
      var star = modalRoot().querySelector('[data-action="toggle-favorite"]');
      if (star) star.focus();
    }
  }

  /* ---------- 订阅资料 ---------- */

  var BASE_REGION_CODES = ['CN', 'HK', 'TW', 'SG', 'MY', 'US', 'CA', 'GB', 'AU', 'JP', 'KR', 'IN', 'BR', 'DE', 'FR'];

  function collectRegionCodes(extraCode) {
    var codes = {};
    BASE_REGION_CODES.forEach(function (code) { codes[code] = true; });
    if (state.data) {
      state.data.benefits.forEach(function (benefit) {
        (benefit.offers || []).forEach(function (offer) {
          (offer.regions || []).forEach(function (code) { codes[code] = true; });
        });
      });
    }
    if (extraCode) codes[extraCode] = true;
    return Object.keys(codes).sort(function (a, b) {
      return L.regionLabel(a).localeCompare(L.regionLabel(b), 'zh-Hans-CN');
    });
  }

  function regionFieldHtml(selectedCode) {
    var label = selectedCode ? Reg.zhName(selectedCode) + '（' + selectedCode + '）' : '';
    return '<div class="field"><label for="region-input">地区</label>' +
      '<div class="region-combo" id="region-combo">' +
      '<div class="region-input-wrap">' +
      '<input id="region-input" class="region-input" type="text" role="combobox" aria-expanded="false" ' +
      'aria-controls="region-list" aria-autocomplete="list" aria-describedby="region-hint" ' +
      'autocomplete="off" spellcheck="false" ' +
      'placeholder="中文名、英文名或两位代码，例如：日本 / Japan / JP" value="' + esc(label) + '">' +
      '<button class="region-clear" id="region-clear" type="button" aria-label="清除地区" title="清除地区"' +
      (selectedCode ? '' : ' hidden') + '>×</button>' +
      '</div>' +
      '<ul class="region-list" id="region-list" role="listbox" aria-label="地区候选" hidden></ul>' +
      '<input type="hidden" id="profile-region" name="region" value="' + esc(selectedCode || '') + '">' +
      '<span class="field-hint" id="region-hint">支持中文名、英文名和两位代码；↑↓ 选择、Enter 确认、Esc 收起候选。' +
      '未选择时按「不确定」处理，绝不根据系统或网络猜测。</span>' +
      '</div></div>';
  }

  function purposeFieldHtml() {
    var current = X.normalizePurpose(state.purpose) || '';
    var options = '<option value="">不设置（通用顺序）</option>' + X.PURPOSES.map(function (key) {
      return '<option value="' + key + '"' + (current === key ? ' selected' : '') + '>' +
        esc(X.PURPOSE_LABELS[key]) + '</option>';
    }).join('');
    return '<div class="field"><label for="profile-purpose">浏览目的（可选）</label>' +
      '<select id="profile-purpose" name="purpose">' + options + '</select>' +
      '<span class="field-hint">只影响网站和权益的默认排序：收藏、目的相关性、本机打开次数与最近使用；' +
      '不改变筛选结果和资格判断，也不联网收集使用记录。</span></div>';
  }

  function collectVariants(plan) {
    return P.variantsForPlan(state.data ? state.data.benefits : [], plan);
  }

  function subTierOptionsHtml(plan, selected) {
    if (!plan) return '<option value="">请先选择套餐</option>';
    var variants = collectVariants(plan);
    return '<option value="">不确定</option>' + variants.map(function (value) {
      return '<option value="' + esc(value) + '"' + (value === selected ? ' selected' : '') + '>' +
        esc(P.subTierLabel(value)) + '</option>';
    }).join('');
  }

  function subTierHintText(plan) {
    if (!plan) return '先选择套餐，再选择该套餐对应的子档；子档留空按「不确定」处理。';
    var values = collectVariants(plan).map(function (value) { return P.subTierLabel(value); });
    return values.length
      ? '只列出 ' + L.PLAN_LABELS[plan] + ' 在该数据中的子档：' + values.join(' / ') +
        '；留空按「不确定」处理，相关规则会进入「需确认」。'
      : '该套餐在数据中没有子档限制，保持「不确定」即可。';
  }

  function subTierFieldHtml(profile) {
    var plan = profile.plan || '';
    var selected = plan ? (P.normalizeSubTier(profile.subTier, collectVariants(plan)) || '') : '';
    return '<div class="field"><label for="profile-subtier">子档</label>' +
      '<select id="profile-subtier" name="subTier"' + (plan ? '' : ' disabled') + '>' +
      subTierOptionsHtml(plan, selected) + '</select>' +
      '<span class="field-hint" id="subtier-hint">' + esc(subTierHintText(plan)) + '</span></div>';
  }

  function refreshSubTierField(plan) {
    var select = document.getElementById('profile-subtier');
    var hint = document.getElementById('subtier-hint');
    if (!select) return;
    select.innerHTML = subTierOptionsHtml(plan, '');
    select.disabled = !plan;
    if (hint) hint.textContent = subTierHintText(plan);
  }

  var regionUi = null;

  function regionElements() {
    return {
      combo: document.getElementById('region-combo'),
      input: document.getElementById('region-input'),
      list: document.getElementById('region-list'),
      hidden: document.getElementById('profile-region'),
      clear: document.getElementById('region-clear')
    };
  }

  function regionLabelText(code) {
    return code ? Reg.zhName(code) + '（' + code + '）' : '';
  }

  function regionCandidates(query) {
    var items = [];
    var normalized = String(query || '').trim();
    if (!normalized) items.push({ code: '', zh: '不确定', meta: '不填写地区' });
    Reg.search(regionUi.codes, normalized).forEach(function (item) {
      items.push({ code: item.code, zh: item.zh, meta: item.en + ' · ' + item.code });
    });
    return items;
  }

  function syncRegionActive(el) {
    if (!regionUi || !el.list) return;
    var nodes = el.list.querySelectorAll('.region-option');
    for (var i = 0; i < nodes.length; i += 1) {
      var active = i === regionUi.activeIndex;
      nodes[i].classList.toggle('is-active', active);
      if (active) {
        el.input.setAttribute('aria-activedescendant', nodes[i].id);
        if (nodes[i].scrollIntoView) nodes[i].scrollIntoView({ block: 'nearest' });
      }
    }
    if (regionUi.activeIndex < 0) el.input.removeAttribute('aria-activedescendant');
  }

  function renderRegionList(query) {
    var el = regionElements();
    if (!el.list || !regionUi) return;
    regionUi.options = regionCandidates(query);
    regionUi.activeIndex = regionUi.options.length ? 0 : -1;
    if (!regionUi.options.length) {
      el.list.innerHTML = '<li class="region-empty" role="presentation">没有匹配的地区，可换中文名、英文名或两位代码。</li>';
    } else {
      el.list.innerHTML = regionUi.options.map(function (item, index) {
        var selected = item.code ? item.code === regionUi.selected : regionUi.selected === '';
        return '<li id="region-opt-' + index + '" class="region-option' + (index === regionUi.activeIndex ? ' is-active' : '') +
          '" role="option" aria-selected="' + (selected ? 'true' : 'false') + '"' +
          ' data-region-code="' + esc(item.code) + '" data-region-index="' + index + '">' +
          '<span class="region-option-name">' + esc(item.zh) + '</span>' +
          '<span class="region-option-meta">' + esc(item.meta) + '</span></li>';
      }).join('');
    }
    el.list.hidden = false;
    el.input.setAttribute('aria-expanded', 'true');
    syncRegionActive(el);
  }

  function closeRegionList() {
    var el = regionElements();
    if (!el.list || !regionUi) return;
    el.list.hidden = true;
    el.input.setAttribute('aria-expanded', 'false');
    el.input.removeAttribute('aria-activedescendant');
    regionUi.activeIndex = -1;
  }

  function chooseRegion(code) {
    var el = regionElements();
    if (!el.input || !regionUi) return;
    regionUi.selected = code || '';
    el.hidden.value = regionUi.selected;
    el.input.value = regionLabelText(regionUi.selected);
    el.clear.hidden = !regionUi.selected;
    closeRegionList();
    regionUi.suppressFocusOpen = true;
    el.input.focus();
    regionUi.suppressFocusOpen = false;
  }

  function clearRegion() {
    var el = regionElements();
    if (!el.input || !regionUi) return;
    regionUi.selected = '';
    el.hidden.value = '';
    el.input.value = '';
    el.clear.hidden = true;
    renderRegionList('');
    regionUi.suppressFocusOpen = true;
    el.input.focus();
    regionUi.suppressFocusOpen = false;
  }

  function handleRegionInput() {
    var el = regionElements();
    if (!el.input || !regionUi) return;
    regionUi.selected = '';
    el.hidden.value = '';
    el.clear.hidden = true;
    renderRegionList(el.input.value);
  }

  function handleRegionKeydown(event) {
    var el = regionElements();
    if (!el.input || !regionUi) return;
    var expanded = el.input.getAttribute('aria-expanded') === 'true';
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!expanded) {
        renderRegionList('');
        return;
      }
      var count = regionUi.options.length;
      if (!count) return;
      var delta = event.key === 'ArrowDown' ? 1 : -1;
      regionUi.activeIndex = (regionUi.activeIndex + delta + count) % count;
      syncRegionActive(el);
      return;
    }
    if (event.key === 'Enter') {
      if (!expanded) return;
      event.preventDefault();
      if (regionUi.activeIndex >= 0) {
        chooseRegion(regionUi.options[regionUi.activeIndex].code);
      }
      return;
    }
    if (event.key === 'Escape') {
      if (!expanded) return;
      event.preventDefault();
      event.stopPropagation();
      closeRegionList();
      return;
    }
    if (event.key === 'Tab') closeRegionList();
  }

  function initRegionCombo(selectedCode) {
    var el = regionElements();
    if (!el.input) return;
    var selected = selectedCode || '';
    regionUi = {
      codes: collectRegionCodes(selected),
      selected: selected,
      options: [],
      activeIndex: -1
    };
    el.input.value = regionLabelText(selected);
    el.hidden.value = selected;
    el.clear.hidden = !selected;
    el.input.addEventListener('focus', function () {
      if (regionUi.suppressFocusOpen) return;
      if (el.list.hidden) renderRegionList('');
    });
    el.input.addEventListener('input', handleRegionInput);
    el.input.addEventListener('keydown', handleRegionKeydown);
    el.list.addEventListener('mousedown', function (event) { event.preventDefault(); });
    el.list.addEventListener('click', function (event) {
      var node = event.target.closest('[data-region-code]');
      if (!node) return;
      chooseRegion(node.getAttribute('data-region-code'));
    });
    el.clear.addEventListener('click', function (event) {
      event.preventDefault();
      clearRegion();
    });
  }

  function openProfile() {
    state.modal = 'profile';
    state.lastFocusEl = document.activeElement;
    var profile = state.profile || {};
    var planOptions = L.PLANS.map(function (plan) {
      var checked = profile.plan === plan ? ' checked' : '';
      var variants = collectVariants(plan);
      var desc = variants.length
        ? '子档 ' + variants.map(P.subTierLabel).join(' / ')
        : '无子档限制';
      return '<label class="plan-option"><input type="radio" name="plan" value="' + plan + '"' + checked + '>' +
        '<strong>' + L.PLAN_LABELS[plan] + '</strong><span>' + esc(desc) + '</span></label>';
    }).join('');

    var html =
      '<div class="modal-backdrop" data-action="backdrop" role="presentation">' +
      '<section class="modal modal--narrow" role="dialog" aria-modal="true" aria-labelledby="profile-title">' +
      '<div class="modal-head"><div class="modal-head-text">' +
      '<div class="modal-eyebrow">只保存在本机 · 不接入账号</div>' +
      '<h2 id="profile-title">我的订阅</h2></div>' +
      '<button class="modal-close" type="button" data-action="close-modal" aria-label="关闭订阅设置">×</button></div>' +
      '<div class="modal-body"><form id="profile-form" class="form-grid" novalidate>' +
      '<div class="field"><span class="field-label">套餐（保存订阅资料时必填）</span><div class="plan-options">' + planOptions + '</div></div>' +
      regionFieldHtml(profile.region) +
      purposeFieldHtml() +
      '<div class="field"><label for="profile-billing">付费方式</label><select id="profile-billing" name="billing">' +
      '<option value="">不确定</option>' +
      '<option value="paid"' + (profile.billing === 'paid' ? ' selected' : '') + '>付费订阅</option>' +
      '<option value="trial"' + (profile.billing === 'trial' ? ' selected' : '') + '>试用</option></select></div>' +
      '<div class="field"><label for="profile-role">订阅身份</label><select id="profile-role" name="role">' +
      '<option value="">不确定</option>' +
      '<option value="owner"' + (profile.role === 'owner' ? ' selected' : '') + '>本人订阅</option>' +
      '<option value="family"' + (profile.role === 'family' ? ' selected' : '') + '>家庭成员</option></select></div>' +
      subTierFieldHtml(profile) +
      '<div class="form-actions">' +
      '<button class="btn btn-primary" type="submit">保存并查看我的权益</button>' +
      '<button class="btn btn-secondary" type="button" data-action="close-modal">取消</button>' +
      (state.profile ? '<button class="danger-link" type="button" data-action="clear-profile">清除订阅</button>' : '') +
      '</div></form></div></section></div>';

    modalRoot().innerHTML = html;
    var first = modalRoot().querySelector('input[name="plan"]:checked') ||
      modalRoot().querySelector('input[name="plan"]');
    if (first) first.focus();
    var form = document.getElementById('profile-form');
    form.addEventListener('submit', onProfileSubmit);
    Array.prototype.forEach.call(
      modalRoot().querySelectorAll('input[name="plan"]'),
      function (radio) {
        radio.addEventListener('change', function () { refreshSubTierField(radio.value); });
      }
    );
    initRegionCombo(profile.region);
  }

  function onProfileSubmit(event) {
    event.preventDefault();
    var selected = modalRoot().querySelector('input[name="plan"]:checked');
    var purposeField = document.getElementById('profile-purpose');
    var purposeValue = purposeField ? purposeField.value : '';
    if (!selected) {
      if (X.normalizePurpose(purposeValue) !== state.purpose) {
        savePurpose(purposeValue);
        closeModal(true);
        render();
        els.main.focus();
        toast('已保存浏览目的；未设置套餐，仍按全部权益浏览。', null);
        return;
      }
      toast('请选择 Plus、Pro 或 Ultra 套餐；也可以只保存浏览目的或取消。', 'warn');
      return;
    }
    var subTierField = document.getElementById('profile-subtier');
    var profile = normalizeProfile({
      plan: selected.value,
      region: document.getElementById('profile-region').value,
      billing: document.getElementById('profile-billing').value,
      role: document.getElementById('profile-role').value,
      subTier: P.normalizeSubTier(
        subTierField ? subTierField.value : null,
        collectVariants(selected.value)
      )
    });
    saveProfile(profile);
    savePurpose(purposeValue);
    state.view = 'mine';
    state.onboardingDismissed = true;
    closeModal(true);
    render();
    els.main.scrollTop = 0;
    els.main.focus();
    toast('已按你的资料重新筛选；「匹配」不代表已开通。', null);
  }

  function clearProfile() {
    state.profile = null;
    writeJson(KEY_PROFILE, null);
    state.view = 'all';
    closeModal(true);
    render();
    toast('已清除订阅资料，回到全部权益。', null);
  }

  /* ---------- 关于 ---------- */

  function openAbout() {
    state.modal = 'about';
    state.lastFocusEl = document.activeElement;
    var verified = lastVerified() || '未知';
    var html =
      '<div class="modal-backdrop" data-action="backdrop" role="presentation">' +
      '<section class="modal modal--narrow" role="dialog" aria-modal="true" aria-labelledby="about-title">' +
      '<div class="modal-head"><div class="modal-head-text">' +
      '<div class="modal-eyebrow">数据与免责声明</div>' +
      '<h2 id="about-title">关于「Pro 权益导航」</h2></div>' +
      '<button class="modal-close" type="button" data-action="close-modal" aria-label="关闭关于">×</button></div>' +
      '<div class="modal-body">' +
      '<div class="about-text">本软件为第三方整理的导航指南，与 Google 无隶属关系；权益内容以 Google 官方页面为准。</div>' +
      '<dl class="about-meta">' +
      '<dt>应用版本</dt><dd>' + esc(state.appVersion || '本机构建') + '</dd>' +
      '<dt>安装包签名</dt><dd>未签名。Windows SmartScreen 可能显示「未知发布者」并阻止首次运行；' +
      '请只从你信任的下载渠道获取，并用发布页提供的 SHA-256 核对文件。识别可信文件后可在 SmartScreen 提示中' +
      '选择「更多信息 → 仍要运行」，但不要为此关闭系统防护或 Defender。</dd>' +
      '<dt>数据版本</dt><dd>' + esc(state.data ? state.data.dataVersion : '未加载') + '</dd>' +
      '<dt>数据来源</dt><dd>' + (state.source === 'sample' ? '界面样例（非真实权益）' : '正式数据') + ' · ' + esc(state.fileName || '') + '</dd>' +
      '<dt>最近核实</dt><dd>' + esc(verified) + '</dd>' +
      '<dt>权益条目</dt><dd>' + (state.data ? state.data.benefits.length + ' 条' : '0 条') + '</dd>' +
      '<dt>反馈方式</dt><dd>' + (state.source === 'sample' ? '样例版不提供线上反馈，正式版发布前补充。' : '请通过随安装包提供的反馈渠道提交。') + '</dd>' +
      '<dt>隐私</dt><dd>不接入账号、不读取浏览器信息、不收集遥测；订阅资料、收藏与打开次数仅存本机。</dd>' +
      '</dl></div>' +
      '<div class="modal-foot"><span class="foot-note">入口仅在系统默认浏览器打开 Google 官方页面。</span>' +
      '<button class="btn btn-secondary" type="button" data-action="close-modal">关闭</button></div>' +
      '</section></div>';
    modalRoot().innerHTML = html;
    var closeBtn = modalRoot().querySelector('[data-action="close-modal"]');
    if (closeBtn) closeBtn.focus();
  }

  /* ---------- 续费提醒 ---------- */

  function renewalDraft(root) {
    var checkedMode = root.querySelector('input[name="renewal-mode"]:checked');
    var planField = root.querySelector('#renewal-plan');
    return N.normalizeSettings({
      enabled: root.querySelector('#renewal-enabled').checked,
      mode: checkedMode ? checkedMode.value : 'single',
      expiryDate: root.querySelector('#renewal-date').value,
      billingDay: Number(root.querySelector('#renewal-day').value),
      plan: planField ? planField.value : null
    });
  }

  function renewalPreviewText(settings) {
    if (!settings.enabled) return '提醒已关闭；设置仅保存在本机。';
    var next = N.nextUpcoming(settings, TODAY);
    if (!next) return '当前设置没有未来的提醒日期，请检查到期日或扣费日。';
    return '下次提醒：' + next.triggerDate + '（到期/扣费日 ' + next.dueDate + '）';
  }

  function syncRenewalForm(root) {
    var mode = root.querySelector('input[name="renewal-mode"]:checked');
    var isMonthly = mode && mode.value === 'monthly';
    root.querySelector('#renewal-single-fields').hidden = isMonthly;
    root.querySelector('#renewal-monthly-fields').hidden = !isMonthly;
    var preview = root.querySelector('#renewal-preview');
    if (preview) preview.textContent = renewalPreviewText(renewalDraft(root));
  }

  function showRenewalError(root, errors) {
    var box = root.querySelector('#renewal-error');
    if (!box) return;
    box.hidden = !errors || !errors.length;
    box.textContent = (errors || []).join('；');
  }

  function openRenewal() {
    state.modal = 'renewal';
    state.lastFocusEl = document.activeElement;
    var settings = state.renewal || N.normalizeSettings(null);
    var planValue = settings.plan || (state.profile && state.profile.plan) || '';
    var planOptions = '<option value="">不指定套餐名</option>' + L.PLANS.map(function (plan) {
      return '<option value="' + plan + '"' + (planValue === plan ? ' selected' : '') + '>' +
        L.PLAN_LABELS[plan] + ' 套餐</option>';
    }).join('');
    var dayOptions = '';
    for (var day = 1; day <= 31; day += 1) {
      dayOptions += '<option value="' + day + '"' + (settings.billingDay === day ? ' selected' : '') + '>' +
        day + ' 日</option>';
    }
    var html =
      '<div class="modal-backdrop" data-action="backdrop" role="presentation">' +
      '<section class="modal modal--narrow" role="dialog" aria-modal="true" aria-labelledby="renewal-title">' +
      '<div class="modal-head"><div class="modal-head-text">' +
      '<div class="modal-eyebrow">仅存本机 · 应用需保持运行</div>' +
      '<h2 id="renewal-title">续费提醒</h2></div>' +
      '<button class="modal-close" type="button" data-action="close-modal" aria-label="关闭续费提醒设置">×</button></div>' +
      '<div class="modal-body"><form id="renewal-form" class="form-grid" novalidate>' +
      '<label class="switch-row"><input id="renewal-enabled" type="checkbox"' + (settings.enabled ? ' checked' : '') + '>' +
      '<span><strong>开启续费提醒</strong><small>只在到期或扣费日前 3 天、1 天各提醒一次；错过当天不补发。</small></span></label>' +
      '<div class="field"><label for="renewal-plan">提醒中的套餐名</label>' +
      '<select id="renewal-plan">' + planOptions + '</select>' +
      '<span class="field-hint">选择后会写进系统通知标题与正文；不指定时使用通用文案。</span></div>' +
      '<fieldset class="renewal-modes"><legend>提醒依据（二选一）</legend>' +
      '<label class="radio-row"><input type="radio" name="renewal-mode" value="single"' +
      (settings.mode === 'single' ? ' checked' : '') + '><span>一次性到期日</span></label>' +
      '<div id="renewal-single-fields" class="renewal-subfield"><input id="renewal-date" type="date" min="' + TODAY +
      '" value="' + esc(settings.expiryDate || '') + '"></div>' +
      '<label class="radio-row"><input type="radio" name="renewal-mode" value="monthly"' +
      (settings.mode === 'monthly' ? ' checked' : '') + '><span>每月扣费日</span></label>' +
      '<div id="renewal-monthly-fields" class="renewal-subfield"><select id="renewal-day">' + dayOptions + '</select>' +
      '<span class="field-hint">当月没有该日期时按当月最后一天提醒。</span></div>' +
      '</fieldset>' +
      '<label class="switch-row"><input id="renewal-autostart" type="checkbox"' + (state.autostart ? ' checked' : '') + '>' +
      '<span><strong>登录时自动启动</strong><small>默认关闭；开启后应用启动时最小化到托盘，便于触发提醒。</small></span></label>' +
      '<label class="switch-row"><input id="renewal-close-tray" type="checkbox"' + (state.closeToTray ? ' checked' : '') + '>' +
      '<span><strong>关闭主窗口时缩到托盘</strong><small>默认开启；取消选中后，点击关闭按钮会直接退出应用，也不再后台提醒。</small></span></label>' +
      '<p id="renewal-preview" class="renewal-preview"></p>' +
      '<p id="renewal-error" class="form-error" hidden></p>' +
      '<div class="form-actions">' +
      '<button class="btn btn-primary" type="submit">保存提醒设置</button>' +
      '<button class="btn btn-secondary" id="renewal-test" type="button">立即测试提醒</button>' +
      '<button class="btn btn-secondary" type="button" data-action="close-modal">取消</button>' +
      '</div>' +
      '<p class="field-hint">提醒由本应用在运行时发出，不代表已开通或已扣费；请以 Google 官方渠道为准。关闭窗口后应用仍在托盘运行，可从托盘「明确退出」。</p>' +
      '</form></div></section></div>';
    modalRoot().innerHTML = html;
    var root = modalRoot();
    var form = root.querySelector('#renewal-form');
    form.addEventListener('submit', onRenewalSubmit);
    form.addEventListener('change', function () { syncRenewalForm(root); showRenewalError(root, []); });
    form.addEventListener('input', function () { syncRenewalForm(root); showRenewalError(root, []); });
    var testButton = root.querySelector('#renewal-test');
    if (testButton) testButton.addEventListener('click', function () { onRenewalTest(root); });
    syncRenewalForm(root);
    var first = root.querySelector('#renewal-enabled');
    if (first) first.focus();
  }

  async function onRenewalTest(root) {
    var draft = renewalDraft(root);
    var validation = N.validateSettings(draft, TODAY);
    if (!validation.ok) {
      showRenewalError(root, validation.errors);
      return;
    }
    var result;
    try {
      result = await window.benefitsApi.renewalTest(draft);
    } catch (err) {
      showRenewalError(root, ['测试通知失败：主进程通信异常']);
      return;
    }
    if (!result || !result.ok) {
      showRenewalError(root, [(result && result.error) || '测试通知发送失败']);
      return;
    }
    showRenewalError(root, []);
    toast('已发送一条测试通知；正式提醒计划与去重记录未改变。', null);
  }

  async function onRenewalSubmit(event) {
    event.preventDefault();
    var root = modalRoot();
    var draft = renewalDraft(root);
    var validation = N.validateSettings(draft, TODAY);
    if (!validation.ok) {
      showRenewalError(root, validation.errors);
      return;
    }
    var wantAutostart = root.querySelector('#renewal-autostart').checked;
    var wantCloseToTray = root.querySelector('#renewal-close-tray').checked;
    var result;
    try {
      result = await window.benefitsApi.renewalSave(draft);
    } catch (err) {
      showRenewalError(root, ['保存失败：主进程通信异常']);
      return;
    }
    if (!result || !result.ok) {
      showRenewalError(root, (result && result.errors) || ['保存失败']);
      return;
    }
    state.renewal = result.settings;
    state.renewalNext = result.next;
    var autoError = '';
    if (wantAutostart !== state.autostart) {
      try {
        var auto = await window.benefitsApi.autostartSet(wantAutostart);
        if (auto && auto.ok) state.autostart = !!auto.enabled;
        else autoError = (auto && auto.error) || '开机自启设置失败';
      } catch (err) {
        autoError = '开机自启设置失败';
      }
    }
    if (wantCloseToTray !== state.closeToTray) {
      try {
        var behavior = await window.benefitsApi.setWindowBehavior(wantCloseToTray);
        if (behavior && behavior.ok) state.closeToTray = behavior.closeToTray;
        else autoError = autoError || '关闭窗口行为保存失败';
      } catch (err) {
        autoError = autoError || '关闭窗口行为保存失败';
      }
    }
    closeModal();
    renderHeader();
    toast(autoError
      ? '续费提醒已保存；' + autoError
      : (state.renewal.enabled ? '续费提醒已保存。' : '续费提醒已关闭。'),
    autoError ? 'warn' : null);
  }

  async function loadRenewalSettings() {
    if (!window.benefitsApi || !window.benefitsApi.renewalGet) return;
    try {
      var result = await window.benefitsApi.renewalGet();
      if (!result || !result.ok) return;
      state.renewal = result.settings;
      state.renewalNext = result.next;
      state.autostart = !!(result.autostart && result.autostart.enabled);
      if (typeof result.closeToTray === 'boolean') state.closeToTray = result.closeToTray;
      renderHeader();
    } catch (err) {
      /* 读取失败时保持未配置状态，不影响权益浏览 */
    }
  }

  /* ---------- 模态框通用 ---------- */

  function closeModal(skipFocusRestore) {
    var wasModal = state.modal;
    state.modal = null;
    state.detailId = null;
    regionUi = null;
    modalRoot().innerHTML = '';
    if (skipFocusRestore) return;
    var target = state.lastFocusEl;
    if (target && target.isConnected && target.offsetParent !== null) {
      target.focus();
      return;
    }
    if (wasModal === 'detail' && state.lastFocusCardId) {
      var rows = document.querySelectorAll('[data-focus-id="benefit-' + state.lastFocusCardId + '"]');
      if (rows.length) {
        rows[0].focus();
        return;
      }
    }
    if (els.profileButton) els.profileButton.focus();
  }

  function handleGlobalKeydown(event) {
    if (state.modal) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeModal();
        return;
      }
      if (event.key === 'Tab') {
        var root = modalRoot().querySelector('.modal');
        if (!root) return;
        var focusables = Array.prototype.filter.call(
          root.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'),
          function (el) { return !el.disabled && el.offsetParent !== null; }
        );
        if (!focusables.length) return;
        var first = focusables[0];
        var last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
      return;
    }

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      els.search.focus();
      els.search.select();
    }
  }

  /* ---------- 事件绑定 ---------- */

  function bindEvents() {
    els.tabMine.addEventListener('click', function () { switchView('mine'); });
    els.tabAll.addEventListener('click', function () { switchView('all'); });
    els.profileButton.addEventListener('click', openProfile);
    if (els.themeButton) els.themeButton.addEventListener('click', cycleTheme);
    els.aboutButton.addEventListener('click', openAbout);
    if (els.renewalButton) els.renewalButton.addEventListener('click', openRenewal);

    els.search.addEventListener('input', function () {
      state.query = els.search.value;
      updateClearButton();
      renderMain();
    });
    els.category.addEventListener('change', function () {
      state.category = els.category.value;
      updateClearButton();
      renderMain();
    });
    els.plan.addEventListener('change', function () {
      state.planFilter = els.plan.value;
      updateClearButton();
      renderMain();
    });
    els.clearFilters.addEventListener('click', clearFilters);

    els.main.addEventListener('click', function (event) {
      var actionEl = event.target.closest('[data-action]');
      if (!actionEl) return;
      var action = actionEl.getAttribute('data-action');
      if (action === 'toggle-favorite') {
        event.stopPropagation();
        toggleFavorite(actionEl.getAttribute('data-id'));
      } else if (action === 'open-entry') {
        event.stopPropagation();
        openEntry(actionEl.getAttribute('data-id'));
      } else if (action === 'open-detail') {
        event.stopPropagation();
        openDetail(actionEl.getAttribute('data-id'), actionEl);
      } else if (action === 'toggle-site') {
        event.stopPropagation();
        toggleSite(actionEl.getAttribute('data-site-id'));
      } else if (action === 'open-site') {
        event.stopPropagation();
        openSite(actionEl.getAttribute('data-site-id'), actionEl.getAttribute('data-url'));
      } else if (action === 'clear-filters') {
        clearFilters();
      } else if (action === 'retry-load') {
        retryLoad();
      } else if (action === 'open-profile') {
        openProfile();
      } else if (action === 'switch-all') {
        switchView('all');
      }
    });

    els.bannerSlot.addEventListener('click', function (event) {
      var actionEl = event.target.closest('[data-action]');
      if (!actionEl) return;
      var action = actionEl.getAttribute('data-action');
      if (action === 'open-profile') openProfile();
      else if (action === 'dismiss-onboarding') {
        state.onboardingDismissed = true;
        renderBanners();
      }
    });

    modalRoot().addEventListener('click', function (event) {
      var regionEl = regionElements();
      if (regionEl.combo && !regionEl.combo.contains(event.target)) closeRegionList();
      var actionEl = event.target.closest('[data-action]');
      if (!actionEl) return;
      var action = actionEl.getAttribute('data-action');
      if (action === 'close-modal') closeModal();
      else if (action === 'backdrop') {
        if (event.target === actionEl) closeModal();
      } else if (action === 'toggle-favorite') {
        event.stopPropagation();
        toggleFavorite(actionEl.getAttribute('data-id'));
      } else if (action === 'open-entry') {
        event.stopPropagation();
        openEntry(actionEl.getAttribute('data-id'));
      } else if (action === 'open-source') {
        openExternalUrl(actionEl.getAttribute('data-url'));
      } else if (action === 'clear-profile') {
        clearProfile();
      }
    });

    document.addEventListener('keydown', handleGlobalKeydown);
  }

  function switchView(view) {
    if (state.view === view) return;
    state.view = view;
    render();
    els.main.scrollTop = 0;
  }

  function toggleSite(siteId, force) {
    if (!siteId) return;
    if (force === true) state.expandedSites.add(siteId);
    else if (force === false) state.expandedSites.delete(siteId);
    else if (state.expandedSites.has(siteId)) state.expandedSites.delete(siteId);
    else state.expandedSites.add(siteId);
    var top = els.main.scrollTop;
    renderMain();
    els.main.scrollTop = top;
    var toggle = document.querySelector(
      '[data-action="toggle-site"][data-site-id="' + siteId.replace(/"/g, '\\"') + '"]'
    );
    if (toggle) toggle.focus();
  }

  function retryLoad() {
    state.loading = true;
    state.loadError = null;
    render();
    loadData();
  }

  /* ---------- 启动 ---------- */

  async function loadData() {
    try {
      var response = await window.benefitsApi.load();
      state.loading = false;
      if (!response || !response.ok) {
        state.loadError = (response && response.errors) || ['未能读取数据文件'];
        render();
        return;
      }
      var validation = L.validateBenefitData(response.data, { validateUrl: U.validate });
      if (!validation.ok) {
        state.loadError = validation.errors;
        render();
        return;
      }
      state.data = response.data;
      state.source = response.source;
      state.fileName = response.fileName;
      state.loadError = null;
      if (state.profile) {
        var sanitized = sanitizeProfile(state.profile);
        if (sanitized !== state.profile) saveProfile(sanitized);
      }
      render();
    } catch (err) {
      state.loading = false;
      state.loadError = ['读取数据失败：' + (err && err.message ? err.message : String(err))];
      render();
    } finally {
      window.__reviewReady = true;
    }
  }

  function boot() {
    els = {
      tabMine: document.getElementById('tab-mine'),
      tabAll: document.getElementById('tab-all'),
      profileButton: document.getElementById('profile-button'),
      profileLabel: document.getElementById('profile-label'),
      profileEdit: document.getElementById('profile-edit'),
      profileDot: document.getElementById('profile-dot'),
      renewalButton: document.getElementById('renewal-button'),
      renewalDot: document.getElementById('renewal-dot'),
      themeButton: document.getElementById('theme-button'),
      themeIcon: document.getElementById('theme-icon'),
      aboutButton: document.getElementById('about-button'),
      bannerSlot: document.getElementById('banner-slot'),
      search: document.getElementById('search-input'),
      category: document.getElementById('category-select'),
      plan: document.getElementById('plan-filter'),
      planWrap: document.getElementById('plan-filter-wrap'),
      clearFilters: document.getElementById('clear-filters'),
      sortPurpose: document.getElementById('sort-purpose'),
      main: document.getElementById('main'),
      dataMeta: document.getElementById('data-meta')
    };

    L.CATEGORIES.forEach(function (category) {
      var option = document.createElement('option');
      option.value = category;
      option.textContent = category;
      els.category.appendChild(option);
    });

    state.profile = normalizeProfile(readJson(KEY_PROFILE, null));
    state.purpose = X.normalizePurpose(readJson(KEY_PURPOSE, null));
    applyTheme(readJson(KEY_THEME, 'system'));
    if (window.matchMedia) {
      var darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
      var onSchemeChange = function () {
        if (state.theme === 'system') applyTheme('system');
      };
      if (darkQuery.addEventListener) darkQuery.addEventListener('change', onSchemeChange);
      else if (darkQuery.addListener) darkQuery.addListener(onSchemeChange);
    }
    loadFavorites();
    var rawOpens = readJson(KEY_OPENS, {});
    state.opens = X.normalizeOpenMap(rawOpens);
    if (JSON.stringify(rawOpens) !== JSON.stringify(state.opens)) persistOpens();
    state.siteOpens = X.normalizeOpenMap(readJson(KEY_SITE_OPENS, {}));
    state.view = state.profile ? 'mine' : 'all';

    bindEvents();
    if (window.benefitsApi && window.benefitsApi.onRenewalOpen) {
      window.benefitsApi.onRenewalOpen(function () { openRenewal(); });
    }
    if (window.benefitsApi && window.benefitsApi.onRenewalChanged) {
      window.benefitsApi.onRenewalChanged(function () { loadRenewalSettings(); });
    }
    render();
    loadRenewalSettings();
    loadAppInfo();
    loadData();
  }

  async function loadAppInfo() {
    if (!window.benefitsApi || !window.benefitsApi.appInfo) return;
    try {
      var info = await window.benefitsApi.appInfo();
      if (info && info.ok) state.appVersion = info.version || '';
    } catch (err) {
      /* 版本信息只用于「关于」，失败不影响主界面 */
    }
  }

  /* ---------- 截图 / 键盘验证钩子（仅本机 UI 验证使用） ---------- */

  function reviewSnapshot() {
    var grouped = computeGroups();
    return {
      ready: !!window.__reviewReady,
      loading: state.loading,
      loadError: state.loadError,
      view: state.view,
      query: state.query,
      category: state.category,
      planFilter: state.planFilter,
      profile: state.profile,
      purpose: state.purpose,
      purposeLabel: X.purposeLabel(state.purpose),
      favorites: Array.from(state.favorites),
      opens: Object.assign({}, state.opens),
      siteOpens: Object.assign({}, state.siteOpens),
      siteOrder: grouped.groups.map(function (group) { return group.id; }),
      benefitOrder: grouped.groups.map(function (group) {
        return { site: group.id, items: group.items.map(function (item) { return item.benefit.id; }) };
      }),
      expandedSites: Array.from(state.expandedSites),
      region: regionSnapshot(),
      source: state.source,
      dataVersion: state.data ? state.data.dataVersion : null,
      totalBenefits: state.data ? state.data.benefits.length : 0,
      totalAll: grouped.benefitCount,
      siteCount: grouped.siteCount,
      benefitCount: grouped.benefitCount,
      matchedCount: grouped.matchedCount,
      confirmCount: grouped.confirmCount,
      modal: state.modal,
      detailId: state.detailId,
      renewal: state.renewal,
      renewalNext: state.renewalNext,
      renewalDot: !!(els.renewalDot && !els.renewalDot.hidden),
      autostart: state.autostart,
      closeToTray: state.closeToTray,
      theme: state.theme,
      effectiveDark: !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches),
      cardCount: document.querySelectorAll('.site-card').length,
      benefitRowCount: document.querySelectorAll('.benefit-row').length,
      sectionCount: document.querySelectorAll('.site-card').length,
      sampleBanner: !!document.querySelector('.banner--sample'),
      activeElement: describeActiveElement()
    };
  }

  function describeActiveElement() {
    var el = document.activeElement;
    if (!el || el === document.body) return { tag: 'BODY' };
    var text = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 48);
    return {
      tag: el.tagName,
      id: el.id || '',
      action: el.getAttribute('data-action') || '',
      text: text,
      focusVisible: el.matches ? el.matches(':focus-visible') : false
    };
  }

  function regionSnapshot() {
    var el = regionElements();
    if (!el.input) return null;
    return {
      code: el.hidden ? el.hidden.value : '',
      input: el.input.value,
      expanded: el.input.getAttribute('aria-expanded') === 'true',
      activeIndex: regionUi ? regionUi.activeIndex : -1,
      options: regionUi ? regionUi.options.map(function (item) {
        return { code: item.code, zh: item.zh, meta: item.meta };
      }) : []
    };
  }

  window.__review = {
    settle: function () {
      // 隐藏窗口下 rAF 可能暂停；截图前用定时器等待布局与字体稳定。
      return new Promise(function (resolve) { setTimeout(resolve, 90); });
    },
    snapshot: reviewSnapshot,
    describeFocus: describeActiveElement,
    reset: function (options) {
      var opts = options || {};
      if (opts.profile === null || opts.profile === undefined) {
        state.profile = null;
        writeJson(KEY_PROFILE, null);
      } else {
        state.profile = normalizeProfile(opts.profile);
        writeJson(KEY_PROFILE, state.profile);
      }
      state.favorites = new Set(Array.isArray(opts.favorites) ? opts.favorites : []);
      persistFavorites();
      state.opens = X.normalizeOpenMap(opts.opens || {});
      persistOpens();
      state.siteOpens = X.normalizeOpenMap(opts.siteOpens || {});
      persistSiteOpens();
      savePurpose(opts.purpose === undefined ? null : opts.purpose);
      state.expandedSites = new Set(Array.isArray(opts.expandedSites) ? opts.expandedSites : []);
      state.query = typeof opts.query === 'string' ? opts.query : '';
      state.category = opts.category || 'all';
      state.planFilter = opts.planFilter || 'all';
      state.onboardingDismissed = !!opts.hideOnboarding;
      state.view = opts.view || (state.profile ? 'mine' : 'all');
      state.modal = null;
      state.detailId = null;
      modalRoot().innerHTML = '';
      els.search.value = state.query;
      render();
      if (opts.detailId) openDetail(opts.detailId, null);
      return reviewSnapshot();
    },
    setView: function (view) { switchView(view); },
    setQuery: function (value) {
      state.query = value;
      els.search.value = value;
      updateClearButton();
      renderMain();
    },
    setCategory: function (value) {
      state.category = value;
      els.category.value = value;
      updateClearButton();
      renderMain();
    },
    setPlanFilter: function (value) {
      state.planFilter = value;
      els.plan.value = value;
      updateClearButton();
      renderMain();
    },
    openDetail: function (id) { openDetail(id, null); },
    openProfile: openProfile,
    setTheme: function (value) {
      applyTheme(value);
      return reviewSnapshot();
    },
    cycleTheme: cycleTheme,
    subTierSnapshot: function () {
      var el = document.getElementById('profile-subtier');
      if (!el) return null;
      return {
        disabled: el.disabled,
        value: el.value,
        options: Array.prototype.map.call(el.options, function (option) {
          return { value: option.value, label: option.textContent };
        })
      };
    },
    setPurpose: function (value) {
      savePurpose(value);
      renderToolbar();
      renderMain();
      return reviewSnapshot();
    },
    focusRegion: function () {
      var el = regionElements();
      if (!el.input) return null;
      el.input.focus();
      if (el.list.hidden) renderRegionList('');
      return regionSnapshot();
    },
    searchRegion: function (query) {
      var el = regionElements();
      if (!el.input || !regionUi) return null;
      el.input.focus();
      el.input.value = String(query === null || query === undefined ? '' : query);
      handleRegionInput();
      return regionSnapshot();
    },
    selectPlan: function (plan) {
      var radio = modalRoot().querySelector('input[name="plan"][value="' + String(plan).replace(/"/g, '\\"') + '"]');
      if (!radio) return null;
      radio.checked = true;
      refreshSubTierField(radio.value);
      return this.subTierSnapshot();
    },
    selectSubTier: function (value) {
      var select = document.getElementById('profile-subtier');
      if (!select) return null;
      select.value = value === null || value === undefined ? '' : String(value);
      return this.subTierSnapshot();
    },
    regionSnapshot: regionSnapshot,
    selectRegionValue: function (code) {
      if (!regionUi) return null;
      chooseRegion(code);
      return regionSnapshot();
    },
    openRenewal: openRenewal,
    fillRenewal: function (settings) {
      var root = modalRoot().querySelector('#renewal-form');
      if (!root) return null;
      var value = N.normalizeSettings(settings);
      root.querySelector('#renewal-enabled').checked = value.enabled;
      var mode = root.querySelector('input[name="renewal-mode"][value="' + value.mode + '"]');
      if (mode) mode.checked = true;
      root.querySelector('#renewal-date').value = value.expiryDate || '';
      root.querySelector('#renewal-day').value = String(value.billingDay || 15);
      root.querySelector('#renewal-autostart').checked = !!(settings && settings.autostart);
      if (settings && settings.plan && root.querySelector('#renewal-plan')) {
        root.querySelector('#renewal-plan').value = settings.plan;
      }
      if (settings && typeof settings.closeToTray === 'boolean') {
        root.querySelector('#renewal-close-tray').checked = settings.closeToTray;
      }
      syncRenewalForm(modalRoot());
      return renewalPreviewText(value);
    },
    closeModal: function () { closeModal(); },
    clearFilters: clearFilters,
    expandSite: function (siteId) { toggleSite(siteId, true); },
    collapseSite: function (siteId) { toggleSite(siteId, false); },
    focusFirstCard: function () {
      var button = document.querySelector('.site-card [data-action="toggle-site"]');
      if (button) button.focus();
      return describeActiveElement();
    },
    focusFirstBenefitDetail: function () {
      var button = document.querySelector('.benefit-row [data-action="open-detail"]');
      if (button) button.focus();
      return describeActiveElement();
    },
    caretToEnd: function (inputId) {
      var input = document.getElementById(inputId);
      if (!input) return null;
      input.focus();
      var length = input.value.length;
      try { input.setSelectionRange(length, length); } catch (err) { /* select 元素不支持 */ }
      return describeActiveElement();
    }
  };

  boot();
})();
