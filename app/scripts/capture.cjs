'use strict';

/* UI 验证脚本：
 *   electron scripts/capture.cjs                 截图（默认 125% 比例）
 *   CAPTURE_SCALE=100 electron scripts/capture.cjs  以 100% 比例截图
 *   electron scripts/capture.cjs --keyboard-only 真实键盘事件验证
 *
 * 截图使用独立会话与隐藏窗口，不读取正式 data/，只加载 fixtures/ui/benefits.json。
 */

const { app } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { createWindow, registerIpc } = require('../electron/core.cjs');

const APP_ROOT = path.resolve(__dirname, '..');
const DATASET = process.env.CAPTURE_DATASET === 'official' ? 'official' : 'sample';
if (DATASET === 'sample') {
  process.env.PRO_BENEFITS_DATA = path.join(APP_ROOT, 'fixtures', 'ui', 'benefits.json');
} else {
  delete process.env.PRO_BENEFITS_DATA;
}

const SCALE = process.env.CAPTURE_SCALE === '100' ? '1' : '1.25';
const SCALE_LABEL = SCALE === '1' ? '100' : '125';
app.commandLine.appendSwitch('force-device-scale-factor', SCALE);

const OUT_DIR = path.join(
  APP_ROOT,
  'screenshots',
  (DATASET === 'official' ? 'official-' : '') + 'scale-' + SCALE_LABEL
);
const KEYBOARD_ONLY = process.argv.indexOf('--keyboard-only') !== -1;

const PROFILE = {
  plan: 'pro',
  region: null,
  billing: null,
  role: 'owner',
  subTier: null
};
const FAVORITES = ['gemini-app', 'notebooklm'];

const STATES = [
  {
    name: '01-all-benefits',
    options: { profile: null, view: 'all', favorites: [] }
  },
  {
    name: '01b-all-expanded-gemini',
    options: { profile: null, view: 'all', favorites: [], expandedSites: ['gemini'] }
  },
  {
    name: '02-my-benefits-sites',
    options: { profile: PROFILE, view: 'mine', favorites: FAVORITES }
  },
  {
    name: '02b-my-benefits-expanded',
    options: { profile: PROFILE, view: 'mine', favorites: FAVORITES, expandedSites: ['gemini'] }
  },
  {
    name: '03-detail',
    options: {
      profile: PROFILE, view: 'mine', favorites: FAVORITES,
      expandedSites: ['gemini'], detailId: 'gemini-app'
    }
  },
  {
    name: '04-no-results',
    options: { profile: PROFILE, view: 'all', favorites: FAVORITES, query: '量子咖啡飞行器' }
  },
  {
    name: '04b-search-context',
    options: {
      profile: PROFILE, view: 'all', favorites: FAVORITES,
      query: DATASET === 'sample' ? '深度研究' : '长上下文',
      expandedSites: ['gemini']
    }
  },
  {
    name: '05-profile-modal',
    options: { profile: PROFILE, view: 'mine', favorites: FAVORITES },
    openProfile: true
  },
  {
    name: '05b-subtier-linked',
    dataset: 'official',
    options: {
      profile: { plan: 'pro', region: null, billing: null, role: 'owner', subTier: '5tb' },
      view: 'mine',
      favorites: FAVORITES
    },
    openProfile: true
  },
  {
    name: '06-about',
    options: { profile: PROFILE, view: 'mine', favorites: FAVORITES },
    openAbout: true
  },
  {
    name: '07-renewal',
    options: { profile: PROFILE, view: 'mine', favorites: FAVORITES },
    openRenewal: true
  },
  {
    name: '08-region-search',
    options: { profile: PROFILE, view: 'mine', favorites: FAVORITES },
    openProfile: true,
    regionQuery: '日本'
  },
  {
    name: '08b-region-selected',
    options: { profile: PROFILE, view: 'mine', favorites: FAVORITES },
    openProfile: true,
    regionSelect: 'JP'
  },
  {
    name: '09-purpose-study',
    options: {
      profile: PROFILE, view: 'all', purpose: 'study', favorites: [],
      expandedSites: [DATASET === 'sample' ? 'notebooklm' : 'keep']
    }
  },
  {
    name: '10-gmail-region-us',
    dataset: 'official',
    options: {
      profile: { plan: 'pro', region: 'US', billing: null, role: 'owner', subTier: null },
      view: 'mine',
      favorites: [],
      expandedSites: ['gmail']
    }
  },
  {
    name: '11-dark-expanded',
    options: {
      profile: PROFILE, view: 'mine', favorites: FAVORITES,
      expandedSites: [DATASET === 'sample' ? 'notebooklm' : 'gemini'],
      theme: 'dark'
    }
  },
  {
    name: '12-dark-detail',
    options: {
      profile: PROFILE, view: 'mine', favorites: FAVORITES,
      detailId: 'gemini-app', theme: 'dark'
    }
  },
  {
    name: '13-light-expanded',
    options: {
      profile: PROFILE, view: 'mine', favorites: FAVORITES,
      expandedSites: [DATASET === 'sample' ? 'notebooklm' : 'gemini'],
      theme: 'light'
    }
  }
];

function delay(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function attachDiagnostics(win) {
  const messages = [];
  win.webContents.on('console-message', function (event, level, message) {
    const text = typeof message === 'string' ? message : (event && event.message) || '';
    const lvl = typeof level === 'number' ? level : (event && event.level);
    messages.push({ level: lvl, message: text });
  });
  win.webContents.on('render-process-gone', function (_event, details) {
    messages.push({ level: 3, message: 'render-process-gone: ' + JSON.stringify(details) });
  });
  return messages;
}

function hasConsoleErrors(messages) {
  return messages.some(function (m) { return m.level === 3 || /Uncaught|Unhandled/.test(m.message); });
}

async function waitForReady(win) {
  await new Promise(function (resolve, reject) {
    if (!win.webContents.isLoading()) return resolve();
    const timer = setTimeout(function () { reject(new Error('页面加载超时')); }, 20000);
    win.webContents.once('did-finish-load', function () {
      clearTimeout(timer);
      resolve();
    });
  });
  const start = Date.now();
  while (Date.now() - start < 20000) {
    const ready = await win.webContents.executeJavaScript(
      '!!(window.__review && window.__review.snapshot().ready && !window.__review.snapshot().loading)'
    );
    if (ready) return;
    await delay(120);
  }
  throw new Error('界面未就绪');
}

async function applyState(win, options) {
  await win.webContents.executeJavaScript(
    'window.__review.reset(' + JSON.stringify(options) + ')'
  );
  await win.webContents.executeJavaScript('window.__review.settle()');
  await delay(120);
}

async function capture(win, file) {
  await win.webContents.executeJavaScript('window.__review.settle()');
  await delay(150);
  let image = await win.webContents.capturePage();
  if (image.isEmpty()) {
    // 某些环境下隐藏窗口不产生帧，短暂显示后再截。
    win.showInactive();
    await delay(350);
    image = await win.webContents.capturePage();
  }
  if (image.isEmpty()) throw new Error('截图内容为空：' + path.basename(file));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, image.toPNG());
  return image.getSize();
}

async function runCaptures() {
  registerIpc();
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const manifest = {
    dataset: DATASET,
    scaleRequested: SCALE,
    devicePixelRatio: null,
    capturedAt: new Date().toISOString(),
    dataFile: DATASET === 'sample'
      ? 'app/fixtures/ui/benefits.json (sample)'
      : 'data/benefits.json (official)',
    shots: []
  };

  const win = createWindow({
    width: 1280,
    height: 800,
    show: false,
    partition: 'capture-' + Date.now()
  });
  const diagnostics = attachDiagnostics(win);
  win.setMenuBarVisibility(false);
  await waitForReady(win);
  // 隐藏窗口下 backdrop-filter 的模态层可能不参与合成，截图前不抢焦点地显示窗口。
  win.showInactive();
  await delay(350);
  manifest.devicePixelRatio = await win.webContents.executeJavaScript('window.devicePixelRatio');

  const sizes = [
    { width: 1280, height: 800, label: '1280x800' },
    { width: 800, height: 600, label: '800x600' }
  ];

  for (const size of sizes) {
    win.setContentSize(size.width, size.height);
    await delay(300);
    for (const state of STATES) {
      if (state.dataset && state.dataset !== DATASET) continue;
      await applyState(win, state.options);
      const themeRequest = state.theme || (state.options && state.options.theme) || 'system';
      const appliedTheme = await win.webContents.executeJavaScript(
        'window.__review.setTheme(' + JSON.stringify(themeRequest) + ')'
      );
      await delay(120);
      if (state.openProfile) {
        await win.webContents.executeJavaScript('window.__review.openProfile()');
        await delay(200);
      }
      if (state.regionQuery) {
        await win.webContents.executeJavaScript(
          'window.__review.searchRegion(' + JSON.stringify(state.regionQuery) + ')'
        );
        await delay(200);
      }
      if (state.regionSelect) {
        await win.webContents.executeJavaScript(
          'window.__review.selectRegionValue(' + JSON.stringify(state.regionSelect) + ')'
        );
        await delay(200);
      }
      if (state.openAbout) {
        await win.webContents.executeJavaScript('document.getElementById("about-button").click()');
        await delay(200);
      }
      if (state.openRenewal) {
        await win.webContents.executeJavaScript('window.__review.openRenewal()');
        await win.webContents.executeJavaScript(
          '(function(){var d=new Date();d.setDate(d.getDate()+10);' +
          'var iso=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");' +
          'return window.__review.fillRenewal({enabled:true,mode:"single",expiryDate:iso,autostart:false});})()'
        );
        await delay(200);
      }
      const snapshot = await win.webContents.executeJavaScript('window.__review.snapshot()');
      const name = state.name + '-' + size.label + '.png';
      const file = path.join(OUT_DIR, name);
      const imageSize = await capture(win, file);
      manifest.shots.push({
        file: path.relative(APP_ROOT, file).replace(/\\/g, '/'),
        contentSize: size,
        imageSize: imageSize,
        view: snapshot.view,
        matched: snapshot.matchedCount,
        confirm: snapshot.confirmCount,
        sites: snapshot.siteCount,
        benefits: snapshot.benefitCount,
        totalAll: snapshot.totalAll,
        cards: snapshot.cardCount,
        rows: snapshot.benefitRowCount,
        expandedSites: snapshot.expandedSites,
        purpose: snapshot.purpose,
        theme: snapshot.theme,
        themeRequest: themeRequest,
        themeApplied: appliedTheme ? appliedTheme.theme : null,
        effectiveDark: snapshot.effectiveDark,
        siteOrder: snapshot.siteOrder.slice(0, 8),
        subTier: snapshot.profile ? snapshot.profile.subTier : null,
        region: snapshot.region ? {
          code: snapshot.region.code,
          expanded: snapshot.region.expanded,
          options: snapshot.region.options.map(function (item) {
            return item.zh + (item.code ? '/' + item.code : '');
          })
        } : null,
        modal: snapshot.modal
      });
      console.log('[capture] ' + name + ' ' + imageSize.width + 'x' + imageSize.height);
      await win.webContents.executeJavaScript('window.__review.closeModal()');
      await win.webContents.executeJavaScript('window.__review.settle()');
    }
  }

  manifest.console = diagnostics.slice(0, 100);
  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(JSON.stringify(manifest, null, 2));
  if (hasConsoleErrors(diagnostics)) {
    console.error('[capture] 渲染进程出现控制台错误，请检查上面的 console 输出。');
    process.exitCode = 1;
  }
  win.destroy();
}

/* ---------------- 键盘验证 ---------------- */

function sendKey(win, keyCode, modifiers) {
  const mods = modifiers || [];
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: keyCode, modifiers: mods });
  // 合成 Enter 时 Blink 只靠 keyDown/keyUp 不会触发按钮默认点击，需补 char。
  if (keyCode === 'Enter' || keyCode === 'Return') {
    win.webContents.sendInputEvent({ type: 'char', keyCode: 'Enter', modifiers: mods });
  }
  win.webContents.sendInputEvent({ type: 'keyUp', keyCode: keyCode, modifiers: mods });
  return delay(90);
}

async function active(win) {
  return win.webContents.executeJavaScript('window.__review.describeFocus()');
}

async function runKeyboard() {
  registerIpc();
  const checks = [];
  const tabOrder = [];
  function check(name, pass, detail) {
    checks.push({ name: name, pass: !!pass, detail: detail || '' });
    console.log((pass ? '[PASS] ' : '[FAIL] ') + name + (detail ? ' :: ' + detail : ''));
  }

  const win = createWindow({ width: 1280, height: 800, show: true, partition: 'kbd-' + Date.now() });
  const diagnostics = attachDiagnostics(win);
  win.setMenuBarVisibility(false);
  win.focus();
  win.webContents.focus();
  await waitForReady(win);
  await applyState(win, { profile: PROFILE, view: 'mine', favorites: FAVORITES });
  await delay(200);
  win.focus();

  const snapshot = await win.webContents.executeJavaScript('window.__review.snapshot()');
  const baselineSites = snapshot.siteCount;
  const baselineBenefits = snapshot.benefitCount;
  const totalBenefits = snapshot.totalBenefits;
  check('我的权益按网站一站一卡并区分匹配/需确认',
    baselineSites > 0 &&
    snapshot.matchedCount > 0 && snapshot.confirmCount > 0 &&
    baselineBenefits === snapshot.matchedCount + snapshot.confirmCount &&
    snapshot.cardCount === baselineSites,
    '匹配 ' + snapshot.matchedCount + ' / 需确认 ' + snapshot.confirmCount +
    ' / 网站 ' + baselineSites + ' / 权益 ' + baselineBenefits + ' / 卡片 ' + snapshot.cardCount);

  // 从头开始 Tab：先模糊，activeElement 回到 body。
  await win.webContents.executeJavaScript('document.activeElement && document.activeElement.blur()');
  const expectedTabIds = [
    'tab-mine', 'tab-all', 'profile-button', 'renewal-button', 'theme-button', 'about-button',
    'search-input', 'category-select'
  ];
  // 未激活筛选时「清除筛选」应被 hidden 隐藏，不进入 Tab 顺序。
  let tabPass = true;
  for (let i = 0; i < expectedTabIds.length; i += 1) {
    await sendKey(win, 'Tab');
    const focus = await active(win);
    tabOrder.push(focus);
    if (focus.id !== expectedTabIds[i]) tabPass = false;
  }
  await sendKey(win, 'Tab');
  const siteToggleFocus = await active(win);
  tabOrder.push(siteToggleFocus);
  check('Tab 顺序覆盖视图切换、订阅、提醒、搜索、筛选与网站卡', tabPass,
    tabOrder.map(function (f) { return f.id || f.action || f.tag; }).join(' > '));
  check('Tab 可达网站展开按钮并可用 Enter 展开',
    siteToggleFocus.action === 'toggle-site',
    siteToggleFocus.action || siteToggleFocus.tag);
  await sendKey(win, 'Enter');
  let snap = await win.webContents.executeJavaScript('window.__review.snapshot()');
  check('Enter 展开网站后显示组内权益',
    snap.expandedSites.length === 1 && snap.benefitRowCount > 0,
    'expanded=' + snap.expandedSites.join(',') + ' rows=' + snap.benefitRowCount);
  check('键盘焦点 :focus-visible 可见',
    tabOrder.slice(0, expectedTabIds.length).every(function (f) { return f.focusVisible; }),
    tabOrder.slice(0, expectedTabIds.length).map(function (f) { return f.id + '=' + f.focusVisible; }).join(', '));

  // 主题按钮键盘可用，并在三种模式间轮换。
  await win.webContents.executeJavaScript('document.getElementById("theme-button").focus()');
  await sendKey(win, 'Enter');
  let themeSnap = await win.webContents.executeJavaScript('window.__review.snapshot()');
  check('Enter 切换主题按钮（跟随系统 → 浅色）', themeSnap.theme === 'light', themeSnap.theme);
  await win.webContents.executeJavaScript('window.__review.setTheme("system")');

  // Ctrl+K 聚焦搜索。
  await sendKey(win, 'K', ['control']);
  let focus = await active(win);
  check('Ctrl+K 聚焦搜索框', focus.id === 'search-input', focus.id || focus.tag);

  // 组内权益键盘打开详情，Esc 关闭并回到触发按钮。
  await win.webContents.executeJavaScript('window.__review.focusFirstBenefitDetail()');
  await sendKey(win, 'Enter');
  let modalState = await win.webContents.executeJavaScript(
    'window.__review.snapshot().modal'
  );
  check('组内 Enter 打开权益详情', modalState === 'detail', String(modalState));

  const modalTabInside = [];
  for (let i = 0; i < 5; i += 1) {
    await sendKey(win, 'Tab');
    modalTabInside.push(await win.webContents.executeJavaScript(
      '!!(document.activeElement && document.activeElement.closest(".modal"))'
    ));
  }
  check('详情内 Tab 焦点不逃出对话框', modalTabInside.every(Boolean), modalTabInside.join(','));

  await sendKey(win, 'Escape');
  modalState = await win.webContents.executeJavaScript('window.__review.snapshot().modal');
  focus = await active(win);
  check('Esc 关闭详情并回到触发按钮',
    !modalState && focus.action === 'open-detail',
    'modal=' + modalState + ' focus=' + (focus.action || focus.tag));

  // 收藏按钮键盘触发与持久化。
  await win.webContents.executeJavaScript(
    'var s=document.querySelector(".benefit-row .star-button"); if(s) s.focus();'
  );
  const favBefore = await win.webContents.executeJavaScript(
    'window.__review.snapshot().favorites'
  );
  await sendKey(win, 'Enter');
  const favAfter = await win.webContents.executeJavaScript(
    'window.__review.snapshot().favorites'
  );
  check('Enter 切换收藏并写入本地状态',
    JSON.stringify(favBefore) !== JSON.stringify(favAfter),
    JSON.stringify(favBefore) + ' -> ' + JSON.stringify(favAfter));
  await win.webContents.executeJavaScript(
    'var s=document.querySelector(".benefit-row .star-button"); if(s) s.focus();'
  );
  await sendKey(win, 'Enter');

  // 搜索输入（键盘输入）与清除筛选（按钮键盘触发）。
  await sendKey(win, 'K', ['control']);
  await win.webContents.insertText('量子咖啡飞行器');
  await delay(200);
  snap = await win.webContents.executeJavaScript('window.__review.snapshot()');
  check('键盘输入可实时筛选到无结果', snap.query === '量子咖啡飞行器' && snap.cardCount === 0 && snap.benefitRowCount === 0,
    'query=' + snap.query + ' sites=' + snap.cardCount + ' rows=' + snap.benefitRowCount);

  await win.webContents.executeJavaScript(
    'var b=document.getElementById("clear-filters"); if(b && !b.hidden) b.focus();'
  );
  const clearFocus = await active(win);
  await sendKey(win, 'Enter');
  snap = await win.webContents.executeJavaScript('window.__review.snapshot()');
  check('键盘清除筛选后恢复网站与组内权益',
    clearFocus.id === 'clear-filters' && snap.query === '' &&
    snap.cardCount === baselineSites && snap.benefitCount === baselineBenefits,
    'focus=' + (clearFocus.id || clearFocus.tag) + ' query=' + snap.query +
    ' sites=' + snap.cardCount + ' benefits=' + snap.benefitCount);

  // 视图切换键盘可用。
  await win.webContents.executeJavaScript('document.getElementById("tab-all").focus()');
  await sendKey(win, 'Enter');
  snap = await win.webContents.executeJavaScript('window.__review.snapshot()');
  check('键盘切换到全部权益',
    snap.view === 'all' && snap.benefitCount === totalBenefits &&
    snap.cardCount === snap.siteCount && snap.cardCount > 0,
    'view=' + snap.view + ' sites=' + snap.cardCount + ' benefits=' + snap.benefitCount +
    ' / 总计 ' + totalBenefits);

  // 续费提醒对话框键盘可达、可关闭。
  await win.webContents.executeJavaScript('document.getElementById("renewal-button").focus()');
  await sendKey(win, 'Enter');
  snap = await win.webContents.executeJavaScript('window.__review.snapshot()');
  const renewalOpen = snap.modal === 'renewal';
  await sendKey(win, 'Escape');
  snap = await win.webContents.executeJavaScript('window.__review.snapshot()');
  check('续费提醒对话框键盘打开与 Esc 关闭',
    renewalOpen && !snap.modal, 'open=' + renewalOpen + ' closed=' + !snap.modal);

  // 订阅子档改为与套餐联动的下拉框，切换套餐重置并可选对应档位。
  await win.webContents.executeJavaScript('window.__review.openProfile()');
  await delay(150);
  let subTierSnap = await win.webContents.executeJavaScript('window.__review.subTierSnapshot()');
  const subTierTag = await win.webContents.executeJavaScript(
    '(document.getElementById("profile-subtier") || {}).tagName || ""'
  );
  check('Pro 套餐子档是下拉框，选项为不确定 / 5 TB / 10 TB',
    subTierTag === 'SELECT' && !!subTierSnap && subTierSnap.value === '' &&
    JSON.stringify(subTierSnap.options.map(function (o) { return o.value; })) ===
      JSON.stringify(['', '5tb', '10tb']) &&
    subTierSnap.options[1].label === '5 TB' && subTierSnap.options[2].label === '10 TB',
    'tag=' + subTierTag + ' value=' + (subTierSnap && subTierSnap.value) +
    ' options=' + (subTierSnap ? subTierSnap.options.map(function (o) { return o.label; }).join('/') : 'null'));

  subTierSnap = await win.webContents.executeJavaScript('window.__review.selectPlan("plus")');
  check('切换套餐后子档重置为不确定，只保留该套餐档位',
    !!subTierSnap && subTierSnap.value === '' &&
    JSON.stringify(subTierSnap.options.map(function (o) { return o.value; })) ===
      JSON.stringify(['', '400gb', '2tb']) &&
    subTierSnap.options[1].label === '400 GB' && subTierSnap.options[2].label === '2 TB',
    'value=' + (subTierSnap && subTierSnap.value) +
    ' options=' + (subTierSnap ? subTierSnap.options.map(function (o) { return o.label; }).join('/') : 'null'));

  await win.webContents.executeJavaScript('window.__review.selectSubTier("400gb")');
  await win.webContents.executeJavaScript(
    'document.querySelector("#profile-form button[type=submit]").focus()'
  );
  await sendKey(win, 'Enter');
  await delay(200);
  snap = await win.webContents.executeJavaScript('window.__review.snapshot()');
  check('Plus 套餐保存 400 GB 子档',
    !snap.modal && snap.profile && snap.profile.plan === 'plus' && snap.profile.subTier === '400gb',
    'plan=' + (snap.profile && snap.profile.plan) + ' subTier=' + (snap.profile && snap.profile.subTier) +
    ' modal=' + snap.modal);

  await win.webContents.executeJavaScript('window.__review.openProfile()');
  await delay(150);
  subTierSnap = await win.webContents.executeJavaScript('window.__review.selectPlan("ultra")');
  check('Ultra 套餐子档选项为不确定 / 5x / 20x',
    !!subTierSnap && subTierSnap.value === '' &&
    JSON.stringify(subTierSnap.options.map(function (o) { return o.value; })) ===
      JSON.stringify(['', '5x', '20x']) &&
    subTierSnap.options[1].label === '5x' && subTierSnap.options[2].label === '20x',
    'value=' + (subTierSnap && subTierSnap.value) +
    ' options=' + (subTierSnap ? subTierSnap.options.map(function (o) { return o.label; }).join('/') : 'null'));
  await win.webContents.executeJavaScript('window.__review.selectSubTier("5x")');
  await win.webContents.executeJavaScript(
    'document.querySelector("#profile-form button[type=submit]").focus()'
  );
  await sendKey(win, 'Enter');
  await delay(200);
  snap = await win.webContents.executeJavaScript('window.__review.snapshot()');
  check('Ultra 套餐保存 5x 子档',
    !snap.modal && snap.profile && snap.profile.plan === 'ultra' && snap.profile.subTier === '5x',
    'plan=' + (snap.profile && snap.profile.plan) + ' subTier=' + (snap.profile && snap.profile.subTier) +
    ' modal=' + snap.modal);

  // 地区搜索组合框：默认不确定、键盘搜索/选择/清除、Esc 只收起候选。
  await win.webContents.executeJavaScript('window.__review.openProfile()');
  await delay(150);
  await win.webContents.executeJavaScript('window.__review.focusRegion()');
  await delay(150);
  let regionSnap = await win.webContents.executeJavaScript('window.__review.regionSnapshot()');
  check('地区组合框打开后包含「不确定」与地区候选',
    !!regionSnap && regionSnap.expanded && regionSnap.options[0].code === '' &&
    regionSnap.options.some(function (item) { return item.code === 'JP'; }),
    regionSnap ? 'expanded=' + regionSnap.expanded + ' options=' + regionSnap.options.length : 'null');

  await sendKey(win, 'Escape');
  regionSnap = await win.webContents.executeJavaScript('window.__review.regionSnapshot()');
  snap = await win.webContents.executeJavaScript('window.__review.snapshot()');
  check('地区候选按 Esc 只收起列表，不关闭订阅对话框',
    snap.modal === 'profile' && !regionSnap.expanded,
    'modal=' + snap.modal + ' expanded=' + regionSnap.expanded);

  const regionQueries = ['日本', 'Japan', 'JP'];
  for (let i = 0; i < regionQueries.length; i += 1) {
    const query = regionQueries[i];
    const found = await win.webContents.executeJavaScript(
      'window.__review.searchRegion(' + JSON.stringify(query) + ')'
    );
    check('地区搜索「' + query + '」命中日本',
      !!found && found.expanded && found.options.length > 0 && found.options[0].code === 'JP',
      found ? found.options.slice(0, 2).map(function (o) { return o.zh + '/' + o.code; }).join(', ') : 'null');
  }

  await sendKey(win, 'Enter');
  regionSnap = await win.webContents.executeJavaScript('window.__review.regionSnapshot()');
  check('Enter 选中日本并收起候选',
    regionSnap.code === 'JP' && regionSnap.input === '日本（JP）' && !regionSnap.expanded,
    'code=' + regionSnap.code + ' input=' + regionSnap.input);

  await win.webContents.executeJavaScript(
    'document.querySelector("#profile-form button[type=submit]").focus()'
  );
  await sendKey(win, 'Enter');
  await delay(200);
  snap = await win.webContents.executeJavaScript('window.__review.snapshot()');
  check('日本地区保存到我的订阅',
    snap.profile && snap.profile.region === 'JP' && !snap.modal,
    'region=' + (snap.profile && snap.profile.region) + ' modal=' + snap.modal);

  await win.webContents.executeJavaScript('window.__review.openProfile()');
  await delay(150);
  await win.webContents.executeJavaScript('document.getElementById("region-clear").focus()');
  await sendKey(win, 'Enter');
  regionSnap = await win.webContents.executeJavaScript('window.__review.regionSnapshot()');
  check('清除地区按钮可用键盘触发并回到不确定',
    regionSnap.code === '' && regionSnap.input === '' && regionSnap.expanded,
    'code=' + regionSnap.code + ' input=' + regionSnap.input);
  await win.webContents.executeJavaScript(
    'document.querySelector("#profile-form button[type=submit]").focus()'
  );
  await sendKey(win, 'Enter');
  await delay(200);
  snap = await win.webContents.executeJavaScript('window.__review.snapshot()');
  check('清除地区后保存为不确定，不猜测地区',
    snap.profile && snap.profile.region === null && !snap.modal,
    'region=' + (snap.profile && snap.profile.region));

  await applyState(win, { view: 'all', expandedSites: ['gemini', 'photos'] });
  check('权益列表不显示使用提示，网站入口仍保留', await win.webContents.executeJavaScript(`
    document.querySelectorAll('.benefit-row').length > 0 &&
    !!document.querySelector('[data-action="open-site"][data-site-id="gemini"]') &&
    Array.from(document.querySelectorAll('.benefit-row')).every(row =>
      !/第一步|在哪里用/.test(row.textContent) && !row.querySelector('.usage-hint'))
  `));

  await applyState(win, { view: 'all', detailId: 'gemini-app' });
  check('没有专门提示的权益不显示「在哪里用」', await win.webContents.executeJavaScript(`
    window.__review.snapshot().modal === 'detail' &&
    !/第一步|在哪里用/.test(document.querySelector('.modal').textContent) &&
    !document.querySelector('.modal .usage-hint')
  `));

  const hintBenefitId = DATASET === 'official' ? 'photos-genai' : 'docs-gemini';
  await applyState(win, { view: 'all', detailId: hintBenefitId });
  check('有具体入口的权益只在详情显示「在哪里用」', await win.webContents.executeJavaScript(`
    (() => {
      const hint = document.querySelector('.modal .usage-hint');
      return !!hint && hint.previousElementSibling.textContent === '在哪里用' &&
        /Remix|Gemini/.test(hint.textContent);
    })()
  `));

  win.destroy();
  const report = {
    checkedAt: new Date().toISOString(),
    dataset: DATASET,
    scaleRequested: SCALE,
    checks: checks,
    tabOrder: tabOrder,
    console: diagnostics.slice(0, 100),
    pass: checks.every(function (c) { return c.pass; }) && !hasConsoleErrors(diagnostics)
  };
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, 'keyboard-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.pass ? 0 : 1;
}

app.whenReady().then(async function () {
  try {
    if (KEYBOARD_ONLY) await runKeyboard();
    else await runCaptures();
  } catch (err) {
    console.error('[capture] 失败：', err && err.stack ? err.stack : err);
    process.exitCode = 1;
  } finally {
    app.quit();
  }
});
