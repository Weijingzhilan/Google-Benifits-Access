# Pro 权益导航

一个第三方中文 Windows 桌面应用，将 Google AI Plus、Pro 和 Ultra 的权益按网站组织。你可以搜索和筛选权益，手动设置订阅资料，并查看与自己匹配或仍需确认的条件。应用不接入账号，订阅资料、收藏和使用记录只存本地。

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

在项目根目录运行 `powershell -NoProfile -File .\app\scripts\build-installer.ps1`。本地输出为 `app/dist/ProBenefitsNavigator-Setup.exe`，未签名。依赖、打包临时文件、安装包和生成的截图不纳入 Git。

## 权益数据

- [正式权益目录](data/benefits.json)：权益、适用条件和官方来源。
- [权益核查记录](data/coverage.md)：覆盖范围、未决条件和维护说明。
- [产品策划书](google-ai-benefits-portal-spec.md)：功能需求与验收标准。

本项目与 Google 无隶属关系。权益及开通条件以 Google 官方页面为准。
