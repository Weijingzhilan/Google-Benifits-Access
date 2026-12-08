# Pro 权益导航 v1 官方权益数据覆盖清单

- 数据文件：`data/benefits.json`
- 数据版本：`2026.12.08`
- 实际核实日期：`2026-12-08`（全部来源均在此日打开核对）
- 覆盖规模：40 条权益、114 条资格规则（offers）、132 条来源记录
- 资格测试：`tests/fixtures/eligibility.json`，47 个用例
- 范围：Google AI Plus / Pro / Ultra 面向个人订阅者的公开权益；不含 Workspace、企业版、Google One Lite、单独购买的 YouTube Premium 附加包等非本套餐权益

## 1. 核对方法与依据

以 Google 官方三个个人套餐的对照表为起点，再用各套餐帮助页、产品帮助页、国家/地区清单和促销条款交叉验证：

1. **套餐总览与对照表**：Google One 的 Google AI 套餐页、Gemini 订阅页的 5 列对照表（Free / Plus / Pro / Ultra 5x / Ultra 20x）。对照表逐行读取，未用记忆补全。
2. **各套餐权益页**：Google One 帮助中心分别核对 Plus、Pro、Ultra 的官方权益列表、额度、子档差异和地区条件。
3. **产品帮助页**：Gemini Notebook、Google Flow、Google Pics、Google Health、家庭共享、Home/Health 激活、YouTube Premium Lite 等页面，核对对照表未写明的资格和限制。
4. **地区与促销条款**：套餐可用国家、YouTube Premium Lite/家庭版国家、Google One 优惠条款（2026-11-17）中的试用、学生优惠和家庭成员限制。
5. **记录方式**：每条 offer 的 `sourceIndexes` 指向该条目 `sources` 中的零基下标；`verifiedAt` 是实际打开来源的日期，不是发布日期。来源超过 30 天未复核的规则不能作为「匹配」依据，只能标为「待复核」。

**未做的事**：没有凭记忆补套餐归属；没有把低档套餐默认包含高档权益；没有把「未知额度」写成不限；没有为无法核实的说法创建卡片；没有修改应用代码或策划书。

## 2. 套餐与子档覆盖总表

| 套餐/子档 | 结构化取值 | 覆盖权益数 | 规则数 | 存储 | Gemini 模型与用量 | 关键差异化 | 主要未决 |
|---|---|---:|---:|---|---|---|---|
| Plus 400 GB | `plus` + `400gb` | 22 | 22 | 400 GB | Gemini 4 Hydrogen，约 2 倍免费档 | Gmail 中的 Gemini、Flow/Flow Music/Photos/TV、Colab 50、Notebook 100 来源 | Plus 是否可购买 AI credits（来源冲突） |
| Plus 2 TB | `plus` + `2tb` | 24 | 24 | 2 TB | 同上 | 在 400 GB 基础上增加 Meet/Calendar 高级功能、Google Store 10% 返现 | 2 TB 子档的触发条件官方未说明 |
| Pro 5 TB | `pro` + `5tb` | 36 | 36 | 5 TB | Gemini 4 Neon，约 4 倍免费档；1M 上下文 | Docs/Sheets/Slides/Drive/Vids、YouTube Premium Lite、Antigravity、Colab 200、Notebook 300 来源 | 5 TB/10 TB 子档的触发条件官方未说明 |
| Pro 10 TB | `pro` + `10tb` | 36 | 36 | 10 TB | 同上 | 仅存储容量不同；YouTube Lite 同样适用 | 同上 |
| Ultra 5x | `ultra` + `5x` | 37 | 37 | 20 TB | Gemini 4 Carbon + Neon，Pro 的 5 倍 | Flow 10,000 credits、Colab 1,000、GDP 每月 $40、YouTube Premium 家庭版、Project Genie | Ultra 部分国家/地区 YouTube 为个人版而非家庭版 |
| Ultra 20x | `ultra` + `20x` | 37 | 37 | 30 TB | 同上，Pro 的 20 倍 | Flow 25,000 credits、Colab 2,000、GDP 每月 $100 | 同上 |

> 计数说明：同一权益在多个套餐只合并为一张卡；上表「覆盖权益数」是该子档至少有一条规则的条目数，包含 `verifyStatus=unknown` 的规则（如 Plus 的 AI credits），不等于全部可匹配。

### 2.1 逐条覆盖矩阵

`✓` 表示该套餐/子档存在规则（可能仍需地区、付费、角色或额外条件）；`—` 表示没有该套餐/子档的规则。

| 权益 ID | 名称 | Plus 400GB | Plus 2TB | Pro 5TB | Pro 10TB | Ultra 5x | Ultra 20x |
|---|---|:---:|:---:|:---:|:---:|:---:|:---:|
| `gemini-app` | Gemini 应用与高级模型 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `gemini-context-1m` | 100 万 token 长上下文 | — | — | ✓ | ✓ | ✓ | ✓ |
| `gemini-media` | Gemini 图像、视频与音乐生成 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `gemini-priority` | 新功能优先体验 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `gemini-tasks` | Tasks in Gemini 更多额度 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `ai-credits` | AI credits 加购额度 | ✓（待确认） | ✓（待确认） | ✓ | ✓ | ✓ | ✓ |
| `gmail-gemini` | Gmail 中的 Gemini 写作与校对 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `gmail-ai-overview` | Gmail AI Overview 与 Gmail Live | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `ai-inbox` | Gmail AI Inbox 智能收件箱 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `docs-gemini` | Docs、Sheets、Slides、Drive 与 Vids 中的 Gemini | — | — | ✓ | ✓ | ✓ | ✓ |
| `keep-live` | Keep Live 语音笔记 | — | — | ✓ | ✓ | ✓ | ✓ |
| `meet-notes` | Google Meet 会议笔记 | — | — | ✓ | ✓ | ✓ | ✓ |
| `meet-calendar-premium` | Meet 与 Calendar 高级功能（Plus 2 TB） | — | ✓ | — | — | — | — |
| `gemini-notebook` | Gemini Notebook 研究助理 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `flow` | Google Flow AI 影视创作 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `flow-music` | Google Flow Music 音乐创作 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `google-pics` | Google Pics 图像创作与编辑 | — | — | ✓ | ✓ | ✓ | ✓ |
| `photos-genai` | Google 相册生成式 AI | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `tv-create-hub` | Google TV Create Hub | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `storage` | Google One 云存储空间 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `family-sharing` | 家庭共享（最多 5 人） | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `youtube-lite` | YouTube Premium Lite 个人版 | — | — | ✓ | ✓ | — | — |
| `youtube-family` | YouTube Premium 家庭版 | — | — | — | — | ✓ | ✓ |
| `home-premium` | Google Home Premium | — | — | ✓ | ✓ | ✓ | ✓ |
| `health-premium` | Google Health Premium | — | — | ✓ | ✓ | ✓ | ✓ |
| `store-credit` | Google Store 购物返现 10% | — | ✓ | — | — | — | — |
| `antigravity` | Google Antigravity 智能体开发平台 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `ai-studio` | Google AI Studio | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `colab` | Google Colab 计算单元 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `android-studio` | Android Studio 中的 Gemini | — | — | ✓ | ✓ | ✓ | ✓ |
| `developer-program` | Google Developer Program premium | — | — | ✓ | ✓ | ✓ | ✓ |
| `search-ai-mode` | Google 搜索 AI 模式 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `search-personal-intelligence` | AI 模式 Personal Intelligence 早期访问 | — | — | ✓ | ✓ | ✓ | ✓ |
| `chrome-auto-browse` | Chrome 自动浏览 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `finance-deep-search` | Google 财经深度搜索 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `playground` | Playground 游戏生成 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `project-genie` | Project Genie 交互世界模型 | — | — | — | — | ✓ | ✓ |
| `earth-gemini` | Google Earth 中的 Gemini | — | — | ✓ | ✓ | ✓ | ✓ |
| `dreambeans` | Dreambeans 个性化每日故事 | — | — | ✓ | ✓ | ✓ | ✓ |
| `search-ai-calling` | 搜索 AI 代打电话询价 | — | — | ✓ | ✓ | ✓ | ✓ |

### 2.2 场景分类分布

| 分类 | 条目数 | 条目 |
|---|---:|---|
| 聊天与模型 | 5 | Gemini 应用、1M 上下文、优先体验、搜索 AI 模式、Personal Intelligence |
| 办公与写作 | 7 | Gmail 写作/校对、Gmail AI Overview、AI Inbox、Docs 套件、Tasks、Chrome 自动浏览、搜索 AI 询价 |
| 笔记与研究 | 4 | Gemini Notebook、Keep Live、Google 财经深度搜索、Google Earth |
| 图像与视频创作 | 6 | Gemini 媒体生成、Flow、Flow Music、Google Pics、TV Create Hub、Project Genie |
| 存储与相册 | 2 | 云存储、Google 相册生成式 AI |
| 会议与日程 | 2 | Meet 会议笔记、Meet/Calendar 高级功能 |
| 开发与 AI 工具 | 5 | Antigravity、AI Studio、Colab、Android Studio、Developer Program |
| 附赠与生态 | 9 | AI credits、家庭共享、YouTube Lite、YouTube 家庭版、Home Premium、Health Premium、Store 返现、Playground、Dreambeans |

> 分类按第 5 节场景优先；跨场景关键词（如「视频」「编程」）写在 `keywords`。

## 3. 条目归并关系

同一功能在不同套餐只有额度或条件差异时合并为一张卡，避免重复：

- `gemini-app`：合并 Gemini 4 Hydrogen/Neon/Carbon、用量倍数、Deep Research 扩展、文件上传额度、优先体验之外的 Gemini 应用侧升级。
- `gemini-media`：合并 Nano Banana Pro 图像、Omni Flash 视频、Lyria 3.5 音乐；按套餐写额度差异。
- `gemini-notebook`：合并套餐用量、笔记本数量、每本来源数、Pro/Ultra 水印移除。
- `flow`：合并 Flow credits、15 秒视频、4K 图像/视频放大、自定义 Flow Tools。
- `flow-music`：合并 Starter/Plus/Member 方案的月度 credits 与并发数。
- `storage`：Plus 400GB/2TB、Pro 5TB/10TB、Ultra 20TB/30TB 合并为一张卡，用 `variants` 区分。
- `developer-program`：合并 Gemini Code Assist 配额、Google Cloud credits、Firebase Studio 30 个工作区。
- `youtube-lite`、`youtube-family`、`home-premium`、`health-premium`：各自独立成卡，因为归属套餐、角色和地区条件不同。
- `search-ai-mode`：合并高级模型、图像生成、AI 模式智能体能力；Personal Intelligence 单独成卡，因为它是 Pro 起、美国早期访问。
- `photos-genai`：合并 Remix、Photo to video、Hypothesis Generation，额度按套餐写在 `limitText`。

**没有合并的相近项**：Gmail 写作/校对与 Gmail AI Overview/Gmail Live 分开，因为后者有美国地区限制；Meet 会议笔记与 Meet/Calendar 高级功能分开，因为后者只随 Plus 2 TB 子档。

## 4. 未收录项与排除理由

### 4.1 免费档已有、不是套餐升级

| 项目 | 官方依据 | 排除理由 |
|---|---|---|
| Gemini Live | 对照表 Free 起勾选 | 三个套餐均包含，非付费升级；不单独成卡 |
| Custom AI experts | 对照表 Free 起勾选 | 同上 |
| Daily Brief（美国） | 对照表 Free 起勾选 | 同上 |
| Gemini Deep Research 基础访问 | 对照表 Free 起勾选 | 免费档已有；付费的「扩展用量」并入 `gemini-app` 的 `limitText` |
| 设备备份、存储管理器 | 存储对照表 Free 起勾选 | 非 AI 套餐差异化权益 |
| Gemini 基础聊天与 15 GB 存储 | 免费档 | 非订阅权益 |

### 4.2 促销、试用、加购，不是套餐内权益

| 项目 | 依据 | 处理 |
|---|---|---|
| 学生优惠（Pro 免费 1 年、Plus/Pro 折扣） | Google One 学生优惠与 2026-11-17 条款 | 记录于本清单；不建权益卡，因为它是获取套餐的资格与价格优惠，不是套餐功能；需 SheerID、最多 4 年、学校账号不适用、个人使用 |
| Google One 免费试用 | Google One 优惠条款 | 不建权益卡；在资格测试中覆盖 `billing=trial` 的差异 |
| YouTube Premium 附加包（Plus 2 TB 或更高，折扣价） | 优惠条款与家庭共享页 | 是另行购买的附加包，不是包含权益；不建卡 |
| Google Home Premium Advanced 加购（Pro） | Pro/Ultra 帮助页与家庭共享页 | Pro 默认只有 Standard，Advanced 是加购；Ultra 才有 Advanced |
| AI credits 购买 | Plus/Pro/Ultra 帮助页与 Flow 帮助页 | 购买行为不是权益；「用完后可加购延续」作为 `ai-credits` 卡收录，Plus 因来源冲突标 unknown |
| Workspace / 企业版 / Google One Lite | 套餐页与家庭共享页 | 不属于三个个人套餐；Lite 不支持家庭共享 |

### 4.3 无法结构化或无法核实的限制

| 项目 | 情况 | 处理 |
|---|---|---|
| Google Pics 德国排除 | 官方明确「个人账号在德国不可用」，但契约没有 `excludeRegions` | 不写 `regions`，把德国排除写入 `extraRequirements`；因此 Pics 会归入「需确认」而不是「匹配」 |
| Tasks 地区排除 | EEA、尼日利亚、瑞士、英国不可用；Ultra 帮助页还列出欧盟、冰岛、列支敦士登、挪威 | 契约只能表达「允许地区」，无法表达排除；写入 `extraRequirements`，不伪造完整允许名单 |
| YouTube Ultra 家庭版/个人版 | 套餐页称家庭版，但优惠条款称「取决于国家，可能是个人版或家庭版」 | 保留家庭版卡，`extraRequirements` 说明部分国家为个人版；不猜测具体国家名单 |
| 搜索 AI 模式中的 Carbon / Nano Banana Pro | 官方称「部分国家/地区」，未给完整名单 | 不写 `regions`，在 `extraRequirements` 说明；不给确定国家名单 |
| Meet 会议笔记 | 「部分国家/地区」，未给名单 | 不写 `regions`，`extraRequirements` 说明 |
| Playground | 「支持的国家/地区」，未给完整名单 | 不写 `regions`，`extraRequirements` 说明 |
| Google 相册生成式 AI（Pro） | Plus/Ultra 帮助页称美国，Pro 帮助页称「部分国家」但未列名单 | 结构化 `regions` 只写已确认的美国；Pro 的 `extraRequirements` 说明名单缺口 |
| Gemini Notebook / Flow / Flow Music / AI Studio / Project Genie | 官方称随套餐在 140+/150+ 国家/地区提供，未逐国列出 | 不写 `regions`（用户已有套餐即隐含套餐可用国家）；在描述中写明覆盖范围 |
| Gemini 应用年龄 | 多数国家 13+，EEA/瑞士/英国 18+ | 契约没有年龄字段，写在描述/firstStep；不臆造年龄规则 |
| 家庭成员同住/同国家 | 家庭组要求同国家、过去 12 个月未加入其他家庭组 | 契约只有 `roles`，无法验证同住；写在 `family-sharing` 描述和 `extraRequirements` 外的说明中 |

## 5. 地区核对明细

### 5.1 写入了完整结构化地区列表的权益

| 权益 | 地区规则 | 数量 | 依据 |
|---|---|---:|---|
| `youtube-lite` | 官方「YouTube Premium Lite with Google AI Pro」国家/地区清单 | 61 | support.google.com/googleone/answer/17101453 |
| `youtube-family` | Ultra 的 YouTube Premium 权益国家/地区清单 | 107 | Ultra 帮助页；含美属维尔京群岛（USVI） |
| `colab` | 官方 Colab 可用国家/地区清单 | 66 | Plus/Pro/Ultra 帮助页中的同一清单 |
| `health-premium` | 官方 Google Health Premium 可用国家/地区清单 | 37 | Home/Health 激活页与 Pro/Ultra 帮助页 |
| `home-premium` | 官方 Google Home Premium 可用国家/地区清单 | 20 | Home/Health 激活页 |
| `store-credit` | 美国、加拿大、英国、德国、澳大利亚 | 5 | Plus 帮助页与家庭共享页 |
| `ai-inbox`、`gmail-ai-overview`、`search-personal-intelligence`、`earth-gemini`、`dreambeans`、`search-ai-calling`、`finance-deep-search`、`photos-genai`、`tv-create-hub`、`keep-live` | 美国 | 1 | 对应套餐/产品帮助页 |
| `chrome-auto-browse` | 美国、印度 | 2 | Plus/Pro/Ultra 帮助页 |

### 5.2 没有写入地区列表的权益及原因

- **全球/套餐覆盖范围**：`gemini-app`、`gemini-context-1m`、`gemini-media`、`gemini-priority`、`gemini-tasks`、`gmail-gemini`、`docs-gemini`、`gemini-notebook`、`flow`、`flow-music`、`ai-studio`、`antigravity`、`storage`、`family-sharing`、`ai-credits`、`search-ai-mode`、`playground`、`project-genie`。这些权益随 Google AI 套餐在 140+/150+/160+ 国家/地区提供，官方没有给出可直接落成 `regions` 的逐国清单；用户能购买套餐本身就意味着套餐在该地区可用。已知的额外限制写在 `extraRequirements` 或描述中。
- **只写已确认地区，未覆盖全部**：`photos-genai` 只写美国（Pro 的「部分国家」名单缺口见 4.3）。
- **完全无法结构化**：`google-pics`（德国排除）、`gemini-tasks`（EEA 等排除）、`youtube-family` 的「部分国家为个人版」。

### 5.3 资格测试覆盖的地区

`US`、`JP`、`IN`、`GB`、`DE`、`AU`，以及地区不确定（`null`）。覆盖了：
- 美国专属权益在日本、印度明确不匹配；
- 美国+印度权益在印度为需确认（因 Chrome 版本等额外条件），在日本为不匹配；
- 无地区限制权益在日本、澳大利亚可匹配；
- 地区不确定时归入需确认，不默认美国。

## 6. 来源清单（全部 2026-12-08 核实）

| # | 来源 | URL | 用途 |
|---:|---|---|---|
| 1 | Google One：Google AI 套餐与云存储总览 | https://one.google.com/intl/en/about/google-ai-plans/ | 三套餐总览、加购/家庭/学生优惠、地区概述 |
| 2 | Gemini 订阅页：套餐功能对照 | https://gemini.google.com/us/subscriptions/ | 5 列功能矩阵、逐项额度、脚注 |
| 3 | Google One 帮助：使用 Google AI Plus 权益 | https://support.google.com/googleone/answer/16882689 | Plus 权益、2 TB 附加权益、Flow/Photos/Colab/TV/Playground |
| 4 | Google One 帮助：使用 Google AI Pro 权益 | https://support.google.com/googleone/answer/14534406 | Pro 权益、子档、地区、家庭/Colab/GDP/Health/Home |
| 5 | Google One 帮助：使用 Google AI Ultra 权益 | https://support.google.com/googleone/answer/16286513 | Ultra 权益、5x/20x、Genie、YouTube Family、Colab |
| 6 | Gemini Notebook 帮助：套餐与用量上限 | https://support.google.com/gemininotebook/answer/16213268 | 笔记本/来源上限、水印、套餐列 |
| 7 | Google Flow 帮助：管理 Flow credits | https://support.google.com/flow/answer/16526234 | Flow credits、4K/15 秒、AI credits 购买冲突 |
| 8 | Google Docs 帮助：Google Pics 可用范围 | https://support.google.com/docs/answer/17256710 | Pics 仅 Pro/Ultra、德国排除、桌面端 |
| 9 | Google One 帮助：Google AI Pro 的 YouTube Premium Lite | https://support.google.com/googleone/answer/17101453 | Lite 国家清单、付费/试用、管理员限制 |
| 10 | Google One 帮助：与家庭共享 | https://support.google.com/googleone/answer/9004015 | 家庭共享范围、不可共享项、5 人、同国家 |
| 11 | Google One 帮助：激活 Home/Health Premium | https://support.google.com/googleone/answer/14674938 | Home/Health 权益、国家清单、设备条件 |
| 12 | Google Health 帮助：Health Premium 订阅 | https://support.google.com/googlehealth/answer/14237941 | Health Premium 订阅与设备要求 |
| 13 | Google One 优惠条款（2026-11-17） | https://one.google.com/offer/freetrial | 试用、学生、YouTube 附加包、Ultra 个人/家庭版 |
| 14 | Gemini 帮助：套餐国家/地区可用范围 | https://support.google.com/gemini/answer/16275805 | 三套餐国家/地区与年龄说明 |
| 15 | Google One 帮助：获取 Google AI Plus | https://support.google.com/googleone/answer/16548195 | Plus 套餐购买与子档背景 |

> 所有 `sources[].verifiedAt` 均为 `2026-12-08`。`entryUrl` 只使用 HTTPS 的 `google.com` 及其子域名；`flowmusic.app`、`notebook.google`、`antigravity.google` 等不合规入口改用 `flow.google.com`、`notebook.google.com`、`antigravity.google.com` 或官方帮助页。`playground.google` 无合规直达入口，使用 `confirm` 指向官方帮助页。

## 7. 未决事项与冲突

1. **Plus 是否能购买 AI credits**：Plus 帮助页称「AI credits aren't available for purchase to Google AI Plus members」；Flow 帮助页称「Plus, Pro, and Ultra subscribers can purchase AI credits」（日本除外）。当前把 Plus 规则标为 `verifyStatus: "unknown"`，并在 `limitText`/`extraRequirements` 记录冲突；需要以购买页实际显示为准。
2. **Ultra 的 YouTube Premium 是家庭版还是个人版**：套餐页写家庭版，2026-11-17 条款写「取决于国家，可能是个人版或家庭版」。当前保留家庭版表述并加 `extraRequirements`，未猜测国家映射。
3. **Plus 400 GB / 2 TB 与 Pro 5 TB / 10 TB 的子档触发条件**：官方只说「based on your specific plan」，没有说明由地区、购买渠道还是历史套餐决定。数据用 `variants` 表达，不默认任何一个子档。
4. **Pro 的 Google 相册生成式 AI 地区**：Plus/Ultra 写美国，Pro 写「select countries」但未列名单；当前只确认美国，其他国家会显示不匹配而非需确认。
5. **Google Pics 德国排除**：契约没有「排除地区」字段；已用 `extraRequirements` 记录，代价是 Pics 对所有用户都可能显示需确认。
6. **Tasks 的 EEA/尼日利亚/瑞士/英国排除**：同上，无法用 `regions` 表达排除；已用 `extraRequirements`。
7. **搜索 AI 模式 Carbon/Nano Banana、Meet 笔记、Playground 的「部分国家」**：官方未给完整名单，未写 `regions`，避免伪造。
8. **`variants` 取值没有契约定义**：本数据约定 Plus 用 `400gb`/`2tb`，Pro 用 `5tb`/`10tb`，Ultra 用 `5x`/`20x`；应用需按同一约定通过用户资料字段 `subTier` 传入子档。
9. **额度语义**：没有公开数字额度的权益 `limitText` 写 `null`，不写「无限」；「More/Expanded/Higher/Highest」是官方相对档位，不是绝对次数。
10. **价格未收录**：$4.99 / $19.99 / $99.99 / $199.99 是价格信息，不是权益；页面会随地区变化，未写入权益库。

## 8. 实际执行的校验与结果

### 8.1 数据契约校验

直接调用应用侧实际使用的契约校验器（`app/shared/eligibility.js` 的 `validateBenefitData` + `app/shared/url-policy.js` 的 `validate`），并辅以静态检查：

```bash
node -e "const fs=require('fs');const {validateBenefitData}=require('./app/shared/eligibility.js');const u=require('./app/shared/url-policy.js');const d=JSON.parse(fs.readFileSync('data/benefits.json','utf8'));console.log(validateBenefitData(d,{validateUrl:u.validate}));"
```

结果：**dataOk=true，0 错误**。

- `schemaVersion=1`、`dataVersion` 为字符串、顶层只有三个字段；
- 40 条权益 ID 唯一，全部为 kebab-case；
- 每条必填字段齐全，`category` 属于第 5 节 8 个分类；
- 114 条 offers 的 `plan`/`verifyStatus`/`sourceIndexes`/`limitText` 合法；
- `sourceIndexes` 均在范围、无重复；
- 132 条 sources 的 `url`/`label`/`verifiedAt` 齐全，日期格式合法且不晚于 2026-12-08；
- 所有 `entryUrl` 和 `sources[].url` 均为 HTTPS 且域名为 `google.com` 或其子域名；
- `variants` 只使用约定的 6 个值；`regions` 均为两个大写字母且无重复；`billing`/`roles` 取值合法；
- 同一权益内没有重复的 `plan + variants` 组合；
- plus/pro/ultra 三个套餐均至少有一条规则；114 条规则按套餐分布为 Plus 25、Pro 37、Ultra 52。

### 8.2 资格夹具校验

直接调用应用侧实际使用的资格判断器（`app/shared/eligibility.js` 的 `evaluateBenefit`），把夹具中的 `matched` / `needsConfirmation` / `hidden` 分别映射到应用返回值 `match` / `confirm` / `hidden`：

```bash
node -e "..."   # 逐个 case 调用 evaluateBenefit(benefit, profile, asOf)
```

结果：**47 个用例全部通过（47/47），dataOk=true**。

用例覆盖：
- **子档**：Plus 400GB/2TB、Pro 5TB/10TB、Ultra 5x/20x；子档不确定 → 需确认；子档冲突 → 不匹配；
- **地区**：美国专属、美国+印度、无地区限制、地区不确定；日本/印度冲突；
- **付费/试用**：Pro 试用不匹配 YouTube Lite、Colab；付费匹配；付费不确定 → 需确认；
- **家庭成员**：YouTube Lite、Colab、Store 返现、Home Premium、家庭共享对家庭组成员不匹配；Health Premium 对家庭组可共享但需确认；
- **同权益不同额度**：Gemini 应用 Plus/Pro/Ultra、Flow 200/25,000、GDP $40/$100、存储 400GB/2TB/5TB/10TB/20TB/30TB；
- **逾期来源**：以 2027-02-10 运行时，正常可匹配的存储规则变为需确认（超过 30 天），而地区冲突仍是隐藏；
- **未知/冲突**：Plus AI credits 来源冲突 → 需确认；Pics/Home/Health/Chrome 等额外条件 → 需确认；
- **未设置套餐**：不进入「我的权益」，不默认任何套餐、容量或资格；界面引导先设置订阅。

### 8.3 人工复核

- 逐一对照 Gemini 订阅页的 5 列矩阵，确认没有把 Free 行误写成付费权益；
- 逐一核对 YouTube Lite / Colab / Health / Home 的国家清单与代码映射（61/66/37/20 条；YouTube Family 107 条，含 USVI）；
- 核对 Plus 2 TB 的两个附加权益（Meet/Calendar、Store 返现）没有写到 400 GB 子档；
- 核对 Pro 10 TB 只有存储差异，没有虚构额外权益；
- 核对 Ultra 5x/20x 的 Cloud credits、Flow credits、Colab 计算单元、存储、Notebook 来源数分别映射；
- 核对每个 `entryUrl` 可访问且域名合规。

## 9. 后续复核建议

- **下次复核日期**：不晚于 2027-01-07（30 天规则）；建议每月一次。
- **优先复核项**：AI credits Plus 冲突、Ultra YouTube 个人/家庭版、Pro 5/10 TB 与 Plus 400GB/2TB 子档条件、Photos Pro 地区名单。
- **数据更新方式**：只替换 `data/benefits.json` 并更新 `verifiedAt` 与 `dataVersion`；不修改界面代码；新增/删除条目时同步更新本清单和资格夹具。
- **契约层面建议**：若要精确表达「除德国外」「EEA 除外」这类排除地区，需要在 v1.2 契约中增加 `excludeRegions` 或允许 `regions` 使用否定语义；当前只能用 `extraRequirements` 降级为需确认。
- **应用接入提醒**：Qoder 侧需按本文件的 `variants` 约定接收 `profile.subTier`；对 `extraRequirements` 与 `verifyStatus=unknown` 的规则显示「需确认」；对超过 30 天的来源显示「待复核」，不能计入「匹配」。
- **子档输入**：当前应用把 `subTier` 做成自由文本框（占位示例为 `pro、pro-student`）。用户不会自然知道要输入 `400gb`/`2tb`/`5tb`/`10tb`/`5x`/`20x`；建议 Qoder 改成与套餐联动的下拉选项，否则子档相关权益会长期落入「需确认」或「不匹配」。这是数据与界面的接口约定，不是数据本身能修复的。
- **地区选择**：当前应用只暴露 10 个地区代码（CN/US/JP/GB/CA/IN/BR/DE/FR/AU），而本数据为 YouTube、Colab、Health、Home 等使用了 100 多个代码。若用户所在地区不在下拉中，只能留空，相关规则会显示「需确认」而不是按真实地区判断；建议扩展地区选项，或允许输入两位地区代码。
- **额度标签**：部分非配额权益（如 YouTube Lite、Meet/Calendar 高级功能、Home Premium）把官方限制写在 `limitText`，因为没有其他按 offer 展示限制的字段；Qoder 当前卡片标签是「额度：」，建议改为「额度/限制：」，避免把「个人版、仅管理员」误读成用量额度。
- **入口按钮**：`entryType` 为 `confirm` 的条目（Playground、Project Genie、Dreambeans、Flow Music 等）没有合规的 google.com 功能直达页，按钮文案应保持「查看资格」，不要伪装成「打开功能」。
