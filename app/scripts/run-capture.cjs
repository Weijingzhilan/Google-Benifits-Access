'use strict';

/* 用当前 Electron 二进制以指定显示比例运行截图脚本。
 * 用法：node scripts/run-capture.cjs 100|125 [official]
 */

const { spawnSync } = require('node:child_process');
const path = require('node:path');
const electron = require('electron');

const scale = process.argv[2] === '100' ? '100' : '125';
const dataset = process.argv[3] === 'official' ? 'official' : 'sample';
const appRoot = path.resolve(__dirname, '..');
const result = spawnSync(electron, ['scripts/capture.cjs'], {
  cwd: appRoot,
  env: Object.assign({}, process.env, {
    CAPTURE_SCALE: scale,
    CAPTURE_DATASET: dataset
  }),
  stdio: 'inherit'
});

if (result.error) {
  console.error(result.error);
  process.exit(1);
}
process.exit(result.status === null ? 1 : result.status);
