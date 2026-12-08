'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = function () { callback(); };
  ipcRenderer.on(channel, listener);
  return function () { ipcRenderer.removeListener(channel, listener); };
}

contextBridge.exposeInMainWorld('benefitsApi', {
  load: function () {
    return ipcRenderer.invoke('benefits:load');
  },
  openExternal: function (url) {
    return ipcRenderer.invoke('benefits:open-external', url);
  },
  appInfo: function () {
    return ipcRenderer.invoke('app:info');
  },
  getWindowBehavior: function () {
    return ipcRenderer.invoke('window:get-behavior');
  },
  setWindowBehavior: function (closeToTray) {
    return ipcRenderer.invoke('window:set-behavior', closeToTray);
  },
  renewalGet: function () {
    return ipcRenderer.invoke('renewal:get');
  },
  renewalSave: function (raw) {
    return ipcRenderer.invoke('renewal:save', raw);
  },
  renewalTest: function (raw) {
    return ipcRenderer.invoke('renewal:test', raw);
  },
  autostartSet: function (enabled) {
    return ipcRenderer.invoke('autostart:set', enabled);
  },
  onRenewalOpen: function (callback) {
    return subscribe('renewal:open', callback);
  },
  onRenewalChanged: function (callback) {
    return subscribe('renewal:changed', callback);
  }
});
