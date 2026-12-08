'use strict';

const path = require('node:path');
const { app, ipcMain, Menu, Tray, BrowserWindow } = require('electron');
const { createWindow, registerIpc } = require('./core.cjs');
const Settings = require('./app-settings.cjs');
const RenewalService = require('./renewal-service.cjs');

const ICON = path.join(__dirname, '..', 'assets', 'tray.png');
const START_HIDDEN = process.argv.indexOf('--hidden') !== -1;

let mainWindow = null;
let tray = null;
let quitting = false;

app.setAppUserModelId('pro-benefits-navigator');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', function () {
    showMainWindow();
  });
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    mainWindow = buildWindow();
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function notifyCloseHint() {
  if (!tray) return;
  try {
    tray.displayBalloon({
      title: 'Pro 权益导航仍在托盘运行',
      content: '关闭窗口不会退出应用；续费提醒需要应用保持运行。可从托盘图标恢复窗口或明确退出。',
      iconType: 'info'
    });
  } catch (err) {
    /* 部分系统不支持气泡提示，静默跳过 */
  }
}

function buildWindow() {
  const win = createWindow({ show: !START_HIDDEN });
  win.setMenuBarVisibility(false);
  win.on('close', function (event) {
    if (quitting || !tray || !Settings.getCloseToTray()) return;
    event.preventDefault();
    win.hide();
    if (!Settings.getFlag('closeToTrayHintShown')) {
      Settings.setFlag('closeToTrayHintShown', true);
      notifyCloseHint();
    }
  });
  win.on('closed', function () {
    mainWindow = null;
  });
  return win;
}

function buildTray() {
  try {
    tray = new Tray(ICON);
  } catch (err) {
    tray = null;
    return;
  }
  const autostart = Settings.getAutostart();
  tray.setToolTip('Pro 权益导航');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '打开主界面', click: showMainWindow },
    {
      label: '续费提醒…',
      click: function () {
        showMainWindow();
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('renewal:open');
        }
      }
    },
    { type: 'separator' },
    {
      label: '开机自动启动',
      type: 'checkbox',
      checked: !!autostart.enabled,
      click: function (item) {
        Settings.setAutostart(item.checked);
      }
    },
    {
      label: '关闭窗口时缩到托盘',
      type: 'checkbox',
      checked: Settings.getCloseToTray(),
      click: function (item) {
        Settings.setCloseToTray(item.checked);
      }
    },
    { type: 'separator' },
    {
      label: '明确退出',
      click: function () {
        quitting = true;
        app.quit();
      }
    }
  ]));
  tray.on('double-click', showMainWindow);
}

app.whenReady().then(function () {
  registerIpc();
  ipcMain.handle('renewal:test', function (_event, raw) {
    return RenewalService.test(raw);
  });
  buildTray();
  mainWindow = buildWindow();

  RenewalService.start({
    showWindow: showMainWindow,
    changed: function () {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('renewal:changed');
      }
    }
  });

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = buildWindow();
    } else {
      showMainWindow();
    }
  });
});

app.on('before-quit', function () {
  quitting = true;
  RenewalService.stop();
});

app.on('window-all-closed', function () {
  // 默认关闭窗口缩到托盘；用户选择直接退出或托盘创建失败时才结束进程。
  if (!tray || !Settings.getCloseToTray()) app.quit();
});
