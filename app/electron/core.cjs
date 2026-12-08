'use strict';

const path = require('node:path');
const fs = require('node:fs');
const { app, BrowserWindow, ipcMain, session, shell } = require('electron');
const urlPolicy = require('../shared/url-policy.js');
const { validateBenefitData } = require('../shared/eligibility.js');
const Settings = require('./app-settings.cjs');
const packageInfo = require('../package.json');

const APP_ROOT = path.resolve(__dirname, '..');

let ipcRegistered = false;
let dataCache = null;

function dataCandidates() {
  const list = [
    { env: 'PRO_BENEFITS_DATA', kind: 'override' },
    { file: path.join(process.resourcesPath, 'data', 'benefits.json'), kind: 'official' },
    { file: path.resolve(APP_ROOT, '..', 'data', 'benefits.json'), kind: 'official' }
  ];
  // 样例数据只用于开发与界面验证，绝不进入安装包的回退链。
  if (!app.isPackaged) {
    list.push({ file: path.resolve(APP_ROOT, 'fixtures', 'ui', 'benefits.json'), kind: 'sample' });
  }
  return list;
}

function resolveCandidates() {
  return dataCandidates().map(function (c) {
    if (c.env) {
      const value = process.env[c.env];
      if (!value) return null;
      return { file: path.resolve(APP_ROOT, value), kind: c.kind };
    }
    return c;
  }).filter(Boolean);
}

function loadBenefits() {
  if (dataCache) return dataCache;
  const candidates = resolveCandidates();
  let lastMissing = null;

  for (const candidate of candidates) {
    if (!fs.existsSync(candidate.file)) {
      lastMissing = candidate.file;
      continue;
    }
    let raw;
    try {
      raw = fs.readFileSync(candidate.file, 'utf8');
    } catch (err) {
      // 失败结果不缓存，便于用户修复文件后点「重新读取」。
      return { ok: false, errors: ['无法读取数据文件：' + path.basename(candidate.file)] };
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      // 数据文件存在但损坏时直接报错，绝不静默退回样例数据。
      return {
        ok: false,
        errors: ['数据文件不是有效 JSON：' + path.basename(candidate.file)]
      };
    }
    const validation = validateBenefitData(parsed, { validateUrl: urlPolicy.validate });
    if (!validation.ok) {
      return {
        ok: false,
        errors: validation.errors.slice(0, 40)
      };
    }
    dataCache = {
      ok: true,
      source: candidate.kind === 'sample' || parsed.sample === true ? 'sample' : 'official',
      fileName: path.basename(candidate.file),
      data: parsed
    };
    return dataCache;
  }

  return {
    ok: false,
    errors: [lastMissing ? '未找到数据文件' : '未配置数据文件']
  };
}

function hardenWebContents(win) {
  const wc = win.webContents;
  wc.setWindowOpenHandler(function () {
    return { action: 'deny' };
  });
  wc.on('will-navigate', function (event, url) {
    if (!url.startsWith('file://')) event.preventDefault();
  });
  wc.on('will-redirect', function (event) {
    event.preventDefault();
  });
  wc.on('will-attach-webview', function (event) {
    event.preventDefault();
  });
}

function hardenSession(partition) {
  const ses = partition ? session.fromPartition(partition) : session.defaultSession;
  ses.setPermissionRequestHandler(function (_wc, _permission, callback) {
    callback(false);
  });
  ses.setPermissionCheckHandler(function () {
    return false;
  });
}

function registerIpc() {
  if (ipcRegistered) return;
  ipcRegistered = true;
  ipcMain.handle('benefits:load', function () {
    return loadBenefits();
  });
  ipcMain.handle('benefits:open-external', async function (_event, url) {
    const check = urlPolicy.validate(url);
    if (!check.ok) {
      return { ok: false, error: check.reason };
    }
    try {
      await shell.openExternal(check.url, { activate: true });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: '系统浏览器打开失败' };
    }
  });
  ipcMain.handle('app:info', function () {
    return { ok: true, version: packageInfo.version, packaged: app.isPackaged };
  });
  ipcMain.handle('window:get-behavior', function () {
    return { ok: true, closeToTray: Settings.getCloseToTray() };
  });
  ipcMain.handle('window:set-behavior', function (_event, closeToTray) {
    return Settings.setCloseToTray(closeToTray === true);
  });
  ipcMain.handle('renewal:get', function () {
    const renewal = Settings.getRenewal();
    renewal.autostart = Settings.getAutostart();
    renewal.closeToTray = Settings.getCloseToTray();
    return renewal;
  });
  ipcMain.handle('renewal:save', function (_event, raw) {
    return Settings.saveRenewal(raw);
  });
  ipcMain.handle('autostart:get', function () {
    return Settings.getAutostart();
  });
  ipcMain.handle('autostart:set', function (_event, enabled) {
    return Settings.setAutostart(enabled === true);
  });
}

function createWindow(options) {
  const opts = options || {};
  const width = opts.width || 1280;
  const height = opts.height || 800;
  const partition = opts.partition || undefined;
  hardenSession(partition);

  const win = new BrowserWindow({
    width: width,
    height: height,
    useContentSize: true,
    minWidth: 800,
    minHeight: 600,
    show: opts.show !== undefined ? opts.show : true,
    backgroundColor: '#f6f7f9',
    title: 'Pro 权益导航',
    icon: path.join(APP_ROOT, 'assets', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
      partition: partition
    }
  });

  hardenWebContents(win);
  win.loadFile(path.join(APP_ROOT, 'renderer', 'index.html'));
  return win;
}

function resetDataCache() {
  dataCache = null;
}

module.exports = {
  APP_ROOT,
  createWindow,
  registerIpc,
  loadBenefits,
  resetDataCache
};
