'use strict';

/* 以样例数据启动应用，避免与仓库根目录的正式 data/benefits.json 混用。
 * 用法：npm run start:sample
 */

const { spawn } = require('node:child_process');
const path = require('node:path');
const electron = require('electron');

const appRoot = path.resolve(__dirname, '..');
const child = spawn(electron, ['.'], {
  cwd: appRoot,
  env: Object.assign({}, process.env, {
    PRO_BENEFITS_DATA: 'fixtures/ui/benefits.json'
  }),
  stdio: 'inherit'
});

child.on('exit', function (code) {
  process.exit(code === null ? 0 : code);
});
