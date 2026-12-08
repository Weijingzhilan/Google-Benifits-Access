# Pro 权益导航 · 第一里程碑评审材料

更新：2026-12-08 · 工作区 `pteropod` · 未提交 Git

## 1. 本轮交付

- Electron 桌面应用（Windows 10/11），`contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`，保留默认沙箱与安全配置。
- 中文界面：全部权益 / 我的权益、匹配与需确认分组、组合搜索筛选、详情弹窗、订阅资料、关于与免责声明、空结果、数据异常、本地收藏与打开次数。
- 数据：正式 `data/benefits.json`（40 条，DeepSeek 交付）可直接加载；UI 样例独立放在 `app/fixtures/ui/benefits.json`（14 条，`sample: true`，覆盖边界情况），不冒充真实权益。
- 资格判断复用 v1.2 契约：plan / regions / billing / roles / variants / extraRequirements / verifyStatus / 来源 30 天时效；只输出「匹配 / 需确认 / 不显示」，不输出「已开通」。
- 外链仅允许 HTTPS `google.com` 与子域名，主进程再次校验后才调用系统浏览器；不接账号、无遥测、无网络请求。
- 按计划未做托盘、续费提醒、安装包/签名，留待第二轮。

## 2. 运行命令

在 `app/` 目录执行（本机 Git Bash）：

```bash
npm test

# 正式数据（默认优先读取 ../data/benefits.json）
./node_modules/electron/dist/electron.exe .

# 独立 UI 样例
PRO_BENEFITS_DATA=fixtures/ui/benefits.json ./node_modules/electron/dist/electron.exe .

# 截图：100% / 125%（样例），125% + 正式数据
CAPTURE_SCALE=100 ./node_modules/electron/dist/electron.exe scripts/capture.cjs
CAPTURE_SCALE=125 ./node_modules/electron/dist/electron.exe scripts/capture.cjs
CAPTURE_SCALE=125 CAPTURE_DATASET=official ./node_modules/electron/dist/electron.exe scripts/capture.cjs

# 键盘验证
./node_modules/electron/dist/electron.exe scripts/capture.cjs --keyboard-only
```

正常启动已用 PowerShell `Start-Process` 实测：进程存活、`Responding=True`、窗口标题为「Pro 权益导航」、关闭主窗口后进程退出、stderr 为空。

### 本环境真实错误（未绕过安全配置）

在本 Orca 终端里，经 Node `child_process`（`npm scripts`、`electron/cli.js`、`run-capture.cjs`）间接启动 Electron 会立即退出，退出码 `2147483651`（`0x80000003`）；同一二进制由终端直接启动正常。MSYS bash 作为 Node 子进程启动时也报 `NtCreateDirectoryObject ... 0xC0000022`，判断为当前终端作业对象/进程缓解策略限制，与 Electron 文件损坏无关。按要求没有关闭沙箱、没有改全局安全配置，本轮验证统一改为直接启动二进制。普通 Windows 终端下 `npm start` 未在此环境验证。

## 3. 测试结果

- `npm test`：**37 / 37 通过**（Node `--test`）。
  - 样例契约、样例隔离、分类覆盖、外链白名单、空额度等。
  - 资格边界：地区未知/不匹配、试用/付费、本人/家庭、子档、待核实、附加条件、来源 30/31 天、多规则优先级、未设置套餐。
  - 正式数据 `data/benefits.json` 契约校验通过；DeepSeek 47 个资格回归用例全部通过（`app/tests/official-integration.test.mjs`，只读引用）。
- 键盘验证：**12 / 12 通过**，`screenshots/scale-125/keyboard-report.json`（控制台错误 0）。
  - Tab 顺序：视图切换 → 订阅 → 搜索 → 分类 → 卡片 → 收藏 → 入口 → 详情。
  - Ctrl+K 聚焦搜索；Enter 打开详情；详情内 Tab 不逃逸；Esc 关闭并回到触发卡片。
  - Enter 切换收藏并写入本地；键盘输入实时筛选到无结果；清除筛选恢复；Enter 切换全部权益。
- 截图 manifest：三套共 42 张，渲染控制台错误均为 0（`manifest.json` 的 `console` 为空）。

## 4. 截图

### 样例数据 · 100%（内容 1280×800 / 800×600）

`app/screenshots/scale-100/`

| 文件 | 内容 |
| --- | --- |
| `01-all-benefits-1280x800.png` / `-800x600.png` | 首次使用默认全部权益、样例横幅、引导条、搜索/分类/临时套餐筛选 |
| `02-my-benefits-confirm-1280x800.png` / `-800x600.png` | 我的权益：匹配 8 / 需确认 5，收藏优先 |
| `02b-my-benefits-confirm-list-1280x800.png` / `-800x600.png` | 滚动到需确认分组，含原因、待复核与入口标签 |
| `03-detail-1280x800.png` / `-800x600.png` | 详情：用途、第一步、适用套餐/条件、额度、来源与核实日期 |
| `04-no-results-1280x800.png` / `-800x600.png` | 无结果：原因、搜索词、清除筛选、调整订阅 |
| `05-profile-modal-1280x800.png` / `-800x600.png` | 我的订阅：必选套餐、可选地区/付费方式/身份/子档 |
| `06-about-1280x800.png` / `-800x600.png` | 关于：精确免责声明、数据版本/来源/最近核实/隐私 |

### 样例数据 · 125%（内容 1280×800 / 800×600）

`app/screenshots/scale-125/`，文件同名，共 14 张；另含 `keyboard-report.json`。

### 正式数据 · 125%（内容 1280×800 / 800×600）

`app/screenshots/official-scale-125/`，文件同名，共 14 张。正式数据 40 条；Pro 资料（地区/付费/子档留空）为匹配 11 / 需确认 25 / 不显示 4。

### 数据异常状态

`app/screenshots/error-data-1280x800.png`、`error-data-800x600.png`

用临时损坏数据文件启动真实界面验证：明确提示「权益数据无法加载」，不展示任何权益，提供「重新读取」；不静默回退样例。临时文件未纳入仓库。

## 5. 缩放与窗口

- 当前 Windows 系统缩放：**150%**（`AppliedDPI=144`，主屏逻辑分辨率 1707×1067）。
- 100% / 125% 截图通过 Chromium `force-device-scale-factor=1 / 1.25` 模拟：
  - 100%：图像 1280×800 / 800×600，`devicePixelRatio=1`。
  - 125%：图像 1602×1002 / 1002×752，`devicePixelRatio=1.25`。
- 数据异常截图未强制比例，按当前系统 150% 实拍：1920×1200 / 1202×902。
- **未实际切换 Windows 系统缩放到 100% / 125%**（避免影响共享桌面），因此「真实 OS 100%/125%」仍属未验证项；125% 截图是渲染比例验证。

## 6. 未验证项 / 已知限制

- Windows 系统级 100%、125% 缩放未切换实测（见上）；高对比度模式、屏幕阅读器（Narrator）未验证。
- `shell.openExternal` 的真实浏览器打开成功/失败提示未在评审中触发（避免启动用户默认浏览器）；URL 白名单与拒绝路径已由单测覆盖。
- 安装包、签名、自动更新、卸载、托盘、续费提醒未做（计划第二轮）。
- 正式数据的真实性与时效由数据交付方负责；本应用只做契约校验与资格筛选。
- Node 间接启动 Electron 的本机环境问题见第 2 节；未改沙箱/全局安全设置。

## 7. 主要文件

- `app/electron/{main,core,preload}.cjs`
- `app/renderer/{index.html,app.js,styles.css}`
- `app/shared/{eligibility,url-policy}.js`
- `app/fixtures/ui/benefits.json`
- `app/tests/*.test.mjs`
- `app/scripts/{capture,run-capture,start-sample}.cjs`
- `app/screenshots/…`

未编辑 `data/`、`tests/fixtures/` 或策划书；未提交 Git。
