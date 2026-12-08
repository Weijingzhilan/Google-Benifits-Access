'use strict';

const { Notification, powerMonitor } = require('electron');
const Settings = require('./app-settings.cjs');
const Renewal = require('../shared/renewal.js');

const HOUR_MS = 60 * 60 * 1000;

let hooks = null;
let timer = null;
let started = false;

function showWindow() {
  if (hooks && hooks.showWindow) hooks.showWindow();
}

function deliver(reminder) {
  if (!Notification.isSupported()) return false;
  const notification = new Notification({
    title: reminder.title,
    body: reminder.body,
    silent: false
  });
  notification.on('click', showWindow);
  notification.show();
  return true;
}

function check(trigger) {
  const result = Settings.dueReminders();
  if (!result.due.length) return [];
  const delivered = result.due.filter(deliver);
  if (delivered.length) {
    Settings.markNotified(delivered.map(function (item) { return item.key; }), result.today);
    if (hooks && hooks.changed) hooks.changed();
  }
  return delivered.map(function (item) { return item.key; });
}

function test(rawSettings) {
  if (!Notification.isSupported()) {
    return { ok: false, error: '当前系统不支持桌面通知' };
  }
  const preview = Renewal.previewNotification(rawSettings, Settings.todayISO());
  try {
    deliver(preview);
    return { ok: true, preview: preview };
  } catch (err) {
    return { ok: false, error: '测试通知发送失败' };
  }
}

function start(options) {
  hooks = options || {};
  if (started) return { ok: true };
  started = true;
  setTimeout(function () { check('startup'); }, 2500);
  timer = setInterval(function () { check('hourly'); }, HOUR_MS);
  if (timer.unref) timer.unref();
  powerMonitor.on('resume', function () { check('resume'); });
  return { ok: true };
}

function stop() {
  started = false;
  hooks = null;
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

module.exports = {
  start,
  stop,
  check,
  test
};
