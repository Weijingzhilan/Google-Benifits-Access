# Pro 权益导航

一个第三方中文 Windows 桌面应用，将 Google AI Plus、Pro 和 Ultra 的权益按网站组织。你可以搜索和筛选权益，手动设置订阅资料，并查看与自己匹配或仍需确认的条件。应用不接入账号，订阅资料、收藏和使用记录只存本地。

当前版本：0.2.0。

## 功能

- 权益按网站一站一卡，需确认原因合并展示，不重复刷屏。
- 订阅资料支持 Plus / Pro / Ultra；子档是与套餐联动的下拉选项，只列出该套餐在正式数据中的容量档位，留空按「不确定」处理。
- 地区可搜索 112 个正式数据中的地区代码，支持中文名、英文名和两位代码；不联网、不猜测系统地区。
- 卡片与详情统一显示套餐、地区、「额度/限制：」和分类图标；支持用途、收藏、本机常用排序。
- 深色模式可跟随系统或手动切换；状态同时用文字和颜色表达。
- 关闭窗口默认缩到系统托盘，可在托盘菜单或续费提醒设置中改为直接退出；开机自启默认关闭。
- 续费提醒在到期或扣费日前 3 天、1 天各提醒一次，全部本地计算；「立即测试提醒」只发送预览通知，不改变正式计划与去重记录。
- 资格判断只输出「匹配 / 需确认 / 不显示」，不会显示「已开通」。外链仅允许 HTTPS 的 google.com 及其子域名。

## 本地开发

安装 Node.js 22.12 或更新版本后，在项目根目录的 PowerShell 中运行：

```powershell
npm ci --prefix app
npm --prefix app test
npm --prefix app start
```

如果在 Orca 内由 Node 间接启动 Electron 失败，可在 PowerShell 直接启动：

```powershell
cd app
.\node_modules\electron\dist\electron.exe .
```

## 生成安装包

在项目根目录运行：

```powershell
powershell -NoProfile -File .\app\scripts\build-installer.ps1
```

本地输出为 `app/dist/ProBenefitsNavigator-Setup.exe`，安装包**未签名**。安装后开始菜单和桌面会出现入口，默认加载正式 `data/benefits.json`，不会使用界面样例数据。依赖、打包临时文件、安装包和生成的截图不纳入 Git。

本次本地构建（0.2.0）的 SHA-256：

```text
68687C4C753329E7B2845E3E392DC78A4CAA745F34CFDA8E50943F9D5AA63FA5
```

重新构建后哈希会变化，请以实际发布时公布的值为准。

## 未签名安装包与 SmartScreen

本项目没有代码签名证书，安装包和程序会显示「未知发布者」。Windows SmartScreen 或杀毒软件可能因此拦截首次运行，这是未签名程序的常见提示，不等于文件一定有问题，也不能替代你自己的核对。

请按以下方式确认文件可信后再运行：

1. 只从你信任的发布渠道获取 `ProBenefitsNavigator-Setup.exe`，不要使用来源不明的转发文件。
2. 向发布者索取该次构建的 SHA-256，并在 PowerShell 中核对：

   ```powershell
   Get-FileHash .\ProBenefitsNavigator-Setup.exe -Algorithm SHA256
   ```

   只有显示的哈希与发布者公布的值完全一致时，才说明文件未被替换或损坏。
3. 确认文件属性中的产品名称为 Pro Benefits Navigator，且来源说明与本项目一致。

核对无误后，可在 SmartScreen 提示中选择「更多信息 → 仍要运行」继续安装。**不要为了安装本应用而关闭 Windows 安全中心、Defender 或其它系统防护**；如果系统持续阻止或文件哈希不符，请停止安装并联系发布者。

## 权益数据

- [正式权益目录](data/benefits.json)：权益、适用条件和官方来源。
- [权益核查记录](data/coverage.md)：覆盖范围、未决条件和维护说明。
- [产品策划书](google-ai-benefits-portal-spec.md)：功能需求与验收标准。

本项目与 Google 无隶属关系。权益及开通条件以 Google 官方页面为准。
