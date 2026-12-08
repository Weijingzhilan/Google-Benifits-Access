/* 站点映射（v1.3 第 7 节）：按权益 ID 归属网站，不改动 data/benefits.json。
 * openUrl 只放可确认的产品首页；帮助中心、订阅管理等公共页面不作为 openUrl。
 * 未映射的权益在渲染层回退为独立站点，且不显示「打开网站」。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BenefitsSiteMap = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var SITES = [
    {
      id: 'gemini',
      name: 'Gemini',
      openUrl: 'https://gemini.google.com/app',
      aliases: ['gemini', 'google gemini', '双子星'],
      benefitIds: [
        'gemini-app', 'gemini-context-1m', 'gemini-media', 'gemini-priority',
        'gemini-tasks', 'ai-credits', 'gemini-deep-research', 'gemini-student-offer'
      ]
    },
    {
      id: 'gmail',
      name: 'Gmail',
      openUrl: 'https://mail.google.com',
      aliases: ['gmail', 'google 邮箱', '邮箱', '邮件'],
      benefitIds: ['gmail-gemini', 'gmail-ai-overview', 'ai-inbox', 'gmail-help-me-write']
    },
    {
      id: 'docs',
      name: 'Google 文档',
      openUrl: 'https://docs.google.com',
      aliases: ['docs', '文档', '表格', '幻灯片', 'vids'],
      benefitIds: ['docs-gemini']
    },
    {
      id: 'drive',
      name: 'Google Drive',
      openUrl: 'https://drive.google.com/',
      aliases: ['drive', '云端硬盘', '网盘'],
      benefitIds: ['drive-storage']
    },
    {
      id: 'pics',
      name: 'Google Pics',
      openUrl: 'https://docs.google.com/pics',
      aliases: ['pics', '图像创作'],
      benefitIds: ['google-pics']
    },
    {
      id: 'keep',
      name: 'Google Keep',
      openUrl: 'https://keep.google.com',
      aliases: ['keep', '记事', '语音笔记'],
      benefitIds: ['keep-live']
    },
    {
      id: 'meet',
      name: 'Google Meet',
      openUrl: 'https://meet.google.com',
      aliases: ['meet', '会议', 'calendar', '日历'],
      benefitIds: ['meet-notes', 'meet-calendar-premium', 'meet-gemini']
    },
    {
      id: 'notebooklm',
      name: 'NotebookLM',
      openUrl: 'https://notebooklm.google.com/',
      aliases: ['notebooklm', 'notebook', '笔记', '研究助理'],
      benefitIds: ['gemini-notebook', 'notebooklm']
    },
    {
      id: 'flow',
      name: 'Google Flow',
      openUrl: 'https://flow.google.com',
      aliases: ['flow', '影视', '视频创作', '音乐创作'],
      benefitIds: ['flow', 'flow-music']
    },
    {
      id: 'photos',
      name: 'Google 相册',
      openUrl: 'https://photos.google.com',
      aliases: ['photos', '相册', '照片'],
      benefitIds: ['photos-genai', 'photos-ai']
    },
    {
      id: 'google-one',
      name: 'Google One',
      openUrl: null,
      aliases: ['google one', 'one', '家庭共享', '存储', '云存储', '会员福利', '订阅'],
      benefitIds: ['storage', 'family-sharing', 'google-one-benefits', 'google-one-family']
    },
    {
      id: 'youtube-premium',
      name: 'YouTube Premium',
      openUrl: null,
      aliases: ['youtube', '油管', 'premium'],
      benefitIds: ['youtube-lite', 'youtube-family']
    },
    {
      id: 'home-premium',
      name: 'Google Home Premium',
      openUrl: null,
      aliases: ['home premium', '智能家居'],
      benefitIds: ['home-premium']
    },
    {
      id: 'health-premium',
      name: 'Google Health Premium',
      openUrl: null,
      aliases: ['health premium', '健康'],
      benefitIds: ['health-premium']
    },
    {
      id: 'tv-create-hub',
      name: 'Google TV Create Hub',
      openUrl: null,
      aliases: ['tv', '电视', 'create hub'],
      benefitIds: ['tv-create-hub']
    },
    {
      id: 'store',
      name: 'Google Store',
      openUrl: 'https://store.google.com',
      aliases: ['store', '商店', '购物'],
      benefitIds: ['store-credit']
    },
    {
      id: 'antigravity',
      name: 'Google Antigravity',
      openUrl: 'https://antigravity.google.com',
      aliases: ['antigravity', '智能体'],
      benefitIds: ['antigravity']
    },
    {
      id: 'ai-studio',
      name: 'Google AI Studio',
      openUrl: 'https://aistudio.google.com',
      aliases: ['ai studio', '工作室'],
      benefitIds: ['ai-studio']
    },
    {
      id: 'colab',
      name: 'Google Colab',
      openUrl: 'https://colab.research.google.com',
      aliases: ['colab', '计算单元', 'notebook 计算'],
      benefitIds: ['colab']
    },
    {
      id: 'android-studio',
      name: 'Android Studio',
      openUrl: null,
      aliases: ['android studio', '安卓开发'],
      benefitIds: ['android-studio']
    },
    {
      id: 'developer-program',
      name: 'Google Developer Program',
      openUrl: 'https://developers.google.com/program',
      aliases: ['developer program', '开发者计划'],
      benefitIds: ['developer-program']
    },
    {
      id: 'search',
      name: 'Google 搜索',
      openUrl: 'https://www.google.com/',
      aliases: ['search', 'google 搜索', '搜索', 'ai 模式'],
      benefitIds: ['search-ai-mode', 'search-personal-intelligence', 'search-ai-calling']
    },
    {
      id: 'chrome',
      name: 'Google Chrome',
      openUrl: 'https://www.google.com/chrome/',
      aliases: ['chrome', '浏览器'],
      benefitIds: ['chrome-auto-browse']
    },
    {
      id: 'finance',
      name: 'Google 财经',
      openUrl: 'https://www.google.com/finance',
      aliases: ['finance', '财经', '股票'],
      benefitIds: ['finance-deep-search']
    },
    {
      id: 'playground',
      name: 'Playground',
      openUrl: null,
      aliases: ['playground', '游戏生成'],
      benefitIds: ['playground']
    },
    {
      id: 'project-genie',
      name: 'Project Genie',
      openUrl: null,
      aliases: ['genie', '世界模型'],
      benefitIds: ['project-genie']
    },
    {
      id: 'earth',
      name: 'Google Earth',
      openUrl: 'https://earth.google.com',
      aliases: ['earth', '地球'],
      benefitIds: ['earth-gemini']
    },
    {
      id: 'dreambeans',
      name: 'Dreambeans',
      openUrl: null,
      aliases: ['dreambeans', '每日故事'],
      benefitIds: ['dreambeans']
    },
    {
      id: 'code-assist',
      name: 'Gemini Code Assist',
      openUrl: null,
      aliases: ['code assist', '代码助手'],
      benefitIds: ['code-assist']
    }
  ];

  function assignment(sites) {
    var byBenefit = {};
    (sites || []).forEach(function (site) {
      (site.benefitIds || []).forEach(function (id) {
        if (!byBenefit[id]) byBenefit[id] = site;
      });
    });
    return byBenefit;
  }

  function validate(sites, benefits, validateUrl) {
    var errors = [];
    var ids = {};
    var names = {};
    var assigned = {};
    if (!Array.isArray(sites) || sites.length === 0) {
      return { ok: false, errors: ['站点映射不能为空'] };
    }
    sites.forEach(function (site, index) {
      var p = 'sites[' + index + ']';
      if (!site || typeof site !== 'object') {
        errors.push(p + '：必须是对象');
        return;
      }
      if (typeof site.id !== 'string' || !site.id.trim()) errors.push(p + '.id：必须是非空字符串');
      else if (ids[site.id]) errors.push(p + '.id：重复 ' + site.id);
      else ids[site.id] = true;
      if (typeof site.name !== 'string' || !site.name.trim()) errors.push(p + '.name：必须是非空字符串');
      else if (names[site.name]) errors.push(p + '.name：重复 ' + site.name);
      else names[site.name] = true;
      if (site.aliases !== undefined &&
          (!Array.isArray(site.aliases) || site.aliases.some(function (a) { return typeof a !== 'string'; }))) {
        errors.push(p + '.aliases：必须是字符串数组');
      }
      if (site.openUrl !== undefined && site.openUrl !== null) {
        if (typeof site.openUrl !== 'string' || !site.openUrl) {
          errors.push(p + '.openUrl：必须是非空字符串或 null');
        } else if (typeof validateUrl === 'function') {
          var check = validateUrl(site.openUrl);
          if (!check.ok) errors.push(p + '.openUrl：' + check.reason);
        }
      }
      if (!Array.isArray(site.benefitIds) || site.benefitIds.length === 0) {
        errors.push(p + '.benefitIds：必须是非空数组');
        return;
      }
      site.benefitIds.forEach(function (benefitId) {
        if (typeof benefitId !== 'string' || !benefitId) {
          errors.push(p + '.benefitIds：必须是非空字符串');
        } else if (assigned[benefitId]) {
          errors.push(p + '.benefitIds：权益 ' + benefitId + ' 重复归属');
        } else {
          assigned[benefitId] = true;
        }
      });
    });
    if (Array.isArray(benefits)) {
      benefits.forEach(function (benefit) {
        if (!assigned[benefit.id]) errors.push('权益 ' + benefit.id + ' 未分配站点');
      });
    }
    return { ok: errors.length === 0, errors: errors };
  }

  return {
    SITES: SITES,
    assignment: assignment,
    validate: validate
  };
});
