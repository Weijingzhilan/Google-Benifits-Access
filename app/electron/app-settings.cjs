'use strict';

const path = require('node:path');
const fs = require('node:fs');
const { app } = require('electron');
const Renewal = require('../shared/renewal.js');

const DEFAULT_FLAGS = { closeToTrayHintShown: false, closeToTray: true };

function settingsFile() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function todayISO() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return now.getFullYear() + '-' + month + '-' + day;
}

function defaults() {
  return {
    version: 1,
    renewal: Renewal.normalizeSettings(null),
    notified: {},
    flags: Object.assign({}, DEFAULT_FLAGS)
  };
}

function readSettings() {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(settingsFile(), 'utf8'));
  } catch (err) {
    return defaults();
  }
  const base = defaults();
  if (!parsed || typeof parsed !== 'object') return base;
  return {
    version: 1,
    renewal: Renewal.normalizeSettings(parsed.renewal),
    notified: parsed.notified && typeof parsed.notified === 'object' ? parsed.notified : {},
    flags: Object.assign({}, DEFAULT_FLAGS, parsed.flags && typeof parsed.flags === 'object' ? parsed.flags : {})
  };
}

function writeSettings(next) {
  const file = settingsFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = file + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(next, null, 2), 'utf8');
  fs.renameSync(temp, file);
  return next;
}

function getRenewal() {
  const settings = readSettings();
  return {
    ok: true,
    settings: settings.renewal,
    next: Renewal.nextUpcoming(settings.renewal, todayISO()),
    today: todayISO()
  };
}

function saveRenewal(raw) {
  const validation = Renewal.validateSettings(raw, todayISO());
  if (!validation.ok) return { ok: false, errors: validation.errors, settings: validation.settings };
  const current = readSettings();
  current.renewal = validation.settings;
  if (!validation.settings.enabled) current.notified = {};
  current.notified = Renewal.pruneNotified(current.notified, todayISO());
  writeSettings(current);
  return {
    ok: true,
    settings: current.renewal,
    next: Renewal.nextUpcoming(current.renewal, todayISO()),
    today: todayISO()
  };
}

function dueReminders() {
  const settings = readSettings();
  const due = Renewal.evaluateReminders(settings.renewal, todayISO(), settings.notified);
  return { settings: settings, due: due, today: todayISO() };
}

function markNotified(keys, day) {
  const current = readSettings();
  current.notified = Renewal.markNotified(current.notified, keys, day || todayISO());
  writeSettings(current);
}

function getFlag(name) {
  return readSettings().flags[name] === true;
}

function setFlag(name, value) {
  const current = readSettings();
  current.flags[name] = value === true;
  writeSettings(current);
}

function loginArgs() {
  return app.isPackaged ? ['--hidden'] : [app.getAppPath(), '--hidden'];
}

function getCloseToTray() {
  return readSettings().flags.closeToTray !== false;
}

function setCloseToTray(enabled) {
  setFlag('closeToTray', enabled === true);
  return { ok: true, closeToTray: getCloseToTray() };
}

function getAutostart() {
  try {
    const info = app.getLoginItemSettings({ path: process.execPath, args: loginArgs() });
    return { ok: true, enabled: !!info.openAtLogin };
  } catch (err) {
    return { ok: false, enabled: false, error: '无法读取开机自启状态' };
  }
}

function setAutostart(enabled) {
  try {
    app.setLoginItemSettings({
      openAtLogin: enabled === true,
      path: process.execPath,
      args: loginArgs()
    });
    return getAutostart();
  } catch (err) {
    return { ok: false, enabled: false, error: '无法修改开机自启设置' };
  }
}

module.exports = {
  todayISO,
  getRenewal,
  saveRenewal,
  dueReminders,
  markNotified,
  getFlag,
  setFlag,
  getCloseToTray,
  setCloseToTray,
  getAutostart,
  setAutostart
};
