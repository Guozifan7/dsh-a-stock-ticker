# GitHub 发布信息

把下面几段直接复制到 GitHub 仓库设置里即可。

## 仓库名

```
dsh-a-stock-ticker
```

## About / Description（仓库右上角那行简述）

```
DSH Windows 插件｜支持 DSH Windows 桌面版（DeepSeek Harness for Windows）｜左上角竖向轮播的 A 股实时行情条，悬浮看 A 股大盘成交与实时资金流向、外围指数与纳指期货、行业指数，点个股看同花顺式盘中分时图与日K/周K/月K，支持名称搜索与刷新频率设置
```

英文（如果仓库主语言设成 English）：

```
DSH Windows plugin — an A-share quote ticker for DSH for Windows (DeepSeek Harness Windows Desktop) and `dsh web`: compact rotating quotes, a hover panel (whole-market turnover and fund flow, overseas indices including Nasdaq futures, industry boards), Tonghuashun-style intraday charts, day/week/month candlesticks, and offline name search.
```

## Topics（标签，逗号分隔，GitHub 最多 20 个）

```
dsh-plugin, dsh-windows, dsh-desktop, windows-desktop, windows, deepseek-harness, a-share, stock-ticker, eastmoney, intraday-chart, fund-flow, overseas-indices, nasdaq-futures, stock-market, finance, typescript-free, web-ui
```

## Release 说明（v1.4.0）

```markdown
## A股实时行情 v1.4.0

### 平台支持
- 明确支持 **DSH Windows 桌面版（DeepSeek Harness for Windows / DSH Desktop）**，也适用于 `dsh web` 网页版；默认标题栏停靠偏移按 DSH Windows 桌面版调校

### 新增
- **外围指标新增「纳指期货」**：CME 小型纳指当月连续（主连，东方财富 `103.NQ00Y`），显示在悬浮面板右侧「外围指标」中，含最新价、涨跌幅；上游未返回成交量时显示 `--`
- 外围指标共 19 项（18 个指数 + 纳指期货）；默认选择加入纳指期货，已安装 1.3.0 的非空外围选择会自动补上，之后可手动取消
- 纳指期货按美东工作日近乎 24 小时的近似时段参与「外围交易中」状态判断
- Host 行情代理接受 `103.*` 期货标识（不影响 A 股与 `100.*` 全球指数）

### 上手指南
- 设置 → A股行情 →「外围指标」勾选「纳指期货」即可在悬浮面板右侧显示；默认已勾选
- 纳指期货是期货主连，不是纳指现货，合约会按月换月；分单资金流向仍只提供 A 股大盘口径，外围不提供
- 已安装 1.3.0（及更早版本）的用户：只刷新页面不会装上 1.4.0。请先在原配置（profile）里更新到 1.4.0：打开「插件 → 发现」→ 本插件 → 在「版本」里对 `1.4.0` 点「更新」；确认已安装版本为 1.4.0（「插件 → 已安装」→ 本插件 →「当前版本」）后，按需重启 DSH Host，再刷新页面
- 若通过 `git pull` 本地更新：重启 DSH Host 后再刷新页面；旧 Host 未重启前，纳指期货行情会由浏览器直连东方财富兜底

### 兼容性
DSH ≥ 0.2.2-rc.3（`engines.dsh`）
```

## Release 说明（v1.3.0）

```markdown
## A股实时行情 v1.3.0

### 新增
- 悬浮面板右侧新增 **A股大盘**：今日沪深两市成交量 / 成交额，以及实时资金流向——主力、超大单·机构、大单·大户、中单·中户、小单·散户（净流入，正红负绿），面板展开时每 10 秒刷新
- **外围指标** 改为悬浮面板右侧独立区块（位于 A股大盘 与 行业指数之间），不再加入监控股票或参与行情条轮播；每行显示最新价、涨跌幅、今日成交量（有成交额时一并显示）
- 设置 → A股行情 →「外围指标」可勾选右侧显示的指数，18 个全部可选；默认显示美国三大（道琼斯、纳斯达克、标普500）、日经225、韩国KOSPI、恒生指数
- 1.2.0 曾把外围指数加入监控列表的选择会自动迁移到右侧显示，不会重复出现在监控股票或行情条
- Host 新增 `/api/stockTicker/flow` 同源路由，代理东方财富沪深两市大盘资金流分钟序列（`secid=1.000001&secid2=0.399001`），客户端保留直连兜底

### 上手指南
- 悬停行情条展开面板：右侧从上到下依次为 A股大盘、外围指标、行业指数；行业指数与个股行情行保持原样，不显示成交量或分单资金
- 大盘成交与资金流为整个 A 股（沪深两市，不含北交所）口径；外围指数上游暂不提供散户/机构分单资金数据
- 已安装 1.2.0（及更早版本）的用户：只刷新页面不会装上 1.3.0。请先在原配置（profile）里更新到 1.3.0：打开「插件 → 发现」→ 本插件 → 在「版本」里对 `1.3.0` 点「更新」；确认已安装版本为 1.3.0（「插件 → 已安装」→ 本插件 →「当前版本」）后，按需重启 DSH Host，再刷新页面
- 若通过 `git pull` 本地更新：重启 DSH Host 后再刷新页面；旧 Host 未重启前，大盘资金流会由浏览器直连东方财富兜底

### 兼容性
DSH ≥ 0.2.2-rc.3（`engines.dsh`）
```

## Release 说明（v1.2.0）

```markdown
## A股实时行情 v1.2.0

### 新增
- 新增 **外围指标**：内置 18 个主要海外指数，点选即可加入/移出监控，与 A 股一起轮播和查看明细
  - 美国：道琼斯、纳斯达克、标普500、纳斯达克100
  - 日本：日经225；韩国：韩国KOSPI
  - 中国香港：恒生指数；中国台湾：台湾加权
  - 其他：英国富时100、德国DAX30、法国CAC40、澳大利亚标普200、印度孟买SENSEX、富时新加坡海峡时报、富时马来西亚KLCI、泰国SET、新西兰50、加拿大S&P/TSX
- 名称搜索支持按国家/地区、名称或代码查找（如「美国」「日经」「N225」「100.KS11」）
- 外围指数按各自交易时段刷新：任一监控市场开市时按设定频率，全部休市时降到 60 秒；A 股休市而外围开市时显示「外围交易中」
- 外围指数图表支持 日K / 周K / 月K（默认日K），不提供 分时 / 1分 / 5分
- Host 同源代理支持 `100.*` 全球指数标识（行情、分钟线、历史 K 线）

### 上手指南
- 设置 → A股行情 → **外围指标**：点选 美国 / 日本 / 韩国 / 香港 的主要指数即可加入监控；搜索框输入「美国」「日经」「韩国」或 `N225` 可添加更多
- 悬停行情条展开面板；点外围指数行可看 日K / 周K / 月K
- 已安装 1.1.0（及更早版本）的用户：只刷新页面不会装上 1.2.0。请先在原配置（profile）里更新到 1.2.0：打开「插件 → 发现」→ 本插件 → 在「版本」里对 `1.2.0` 点「更新」；确认已安装版本为 1.2.0（「插件 → 已安装」→ 本插件 →「当前版本」）后，按需重启 DSH Host，再刷新页面
- 若通过 `git pull` 本地更新：重启 DSH Host 后再刷新页面；旧 Host 未重启前，外围行情会由浏览器直连东方财富兜底

### 兼容性
DSH ≥ 0.2.2-rc.3（`engines.dsh`）
```

## Release 说明（v1.1.0）

```markdown
## A股实时行情 v1.1.0

### 新增
- 个股图表新增 **日K / 周K / 月K**（前复权）：蜡烛图 + MA5 / MA10 / MA20 均线 + 成交量柱
- 日K 120 根、周K 100 根、月K 60 根；右侧圆整价格刻度、底部日期刻度
- 展开时每 60 秒刷新一次，休市照常显示
- Host 新增 `/api/stockTicker/history` 同源路由，客户端保留直连兜底

### 上手指南
- 悬停行情条 → 点任意个股 → 图表右上角切 `分时 / 1分 / 5分 / 日K / 周K / 月K`
- 已安装 1.0.0 的用户：只刷新页面不会装上 1.1.0，也看不到新增的日K / 周K / 月K。请先在原配置（profile）里安装或更新到 1.1.0：打开「插件 → 发现」→ 本插件 → 在「版本」里对 `1.1.0` 点「更新」（未安装则点「安装」）；确认已安装版本为 1.1.0（「插件 → 已安装」→ 本插件 →「当前版本」）后，按需重启 DSH Host，再刷新页面
- Host 新增的 `/api/stockTicker/history` 路由需重启 DSH Host 后生效，重启前客户端走直连兜底

### 兼容性
DSH ≥ 0.2.2-rc.3（`engines.dsh`）
```

## Release 说明（v1.0.0）

```markdown
## A股实时行情 v1.0.0

首个公开版本，面向 DeepSeek Harness Web 界面的 A 股行情插件。

### 功能
- **行情条**：标题栏空白带常驻，竖向轮播、一次一支，四个角落可停靠
- **悬浮面板**：全部行情字段 + 行业指数右栏（领涨/领跌各 10 个）
- **盘中分时图**：同花顺样式（昨收中轴对称网格、价格线 + VWAP 均价线、成交量柱、09:30–15:00 固定时间轴），另含 1分/5分 蜡烛视图
- **名称搜索**：内置 A 股/指数/ETF 名录（约 7,700 条），离线即时匹配
- **设置页**：开关、监控列表、刷新频率、轮播间隔、停靠角落、运行状态

### 安装
把本仓库目录交给 DSH 的 `plugin_manager`：

plugin_manager(action: "install_bundle", target: "<绝对路径>/dsh-a-stock-ticker")

### 说明
行情来自东方财富公开接口，仅供学习参考，不构成投资建议。
```

## 截图与社交预览

- 仓库首页用的图：`docs/ticker.png`、`docs/panel.png`、`docs/chart.png`、`docs/settings.png`（README 已全部引用）。
- **Social preview**（Settings → General → Social preview，1280×640）：建议用 `docs/panel.png` 居中 + 标题「A股实时行情 · DSH 插件」做一张 1280×640 的图。

## 上架 / 让别人搜到

先说结论：DSH 的「插件市场」是你的安装包内置的**索引阅读器**，官方不提供"提交插件"的入口，也**不内置任何索引源**（官方文档原话）。所以"被搜到"靠三件事：发布索引、发布 npm 包、被社区市场收录。

### A. 社区市场 dsh-plugin.org（实际被搜索的地方）

前置条件（仓库已满足的会打勾）：

- [x] 公开仓库
- [ ] GitHub 仓库 **Topics** 加 `dsh-plugin`（Settings 右上角齿轮 → Topics）
- [x] README 含安装命令 `dsh plugin --profile desktop add github:Guozifan7/dsh-a-stock-ticker`
- [x] 导出 `apply(ctx)`、根目录有 `package.json`
- [ ] 提交 Issue（模板会自动预填）：
      https://github.com/dshplugin/dsh-plugin-hub/issues/new
      按 `docs/github.md` 里的模板填写，能力分类选「界面与体验」
- [ ] 想出现在 DSH 内「插件中心」：**必须发布 npm 包**（见 B）

### B. 发布 npm 包（插件中心与 `dsh plugin add <包名>` 的前提）

```powershell
npm login                     # 需要 npm 账号
cd C:\Users\GUO\Downloads\sound\dsh-a-stock-ticker
npm publish --access public
```

发布前确认：`name` 未被占用（`npm view dsh-a-stock-ticker`）、`version` 已递增、`files` 里没有多余大文件。
发布后把安装命令补成 `dsh plugin --profile desktop add dsh-a-stock-ticker`，并把 `docs/market/index.json` 的版本源改成 `{ "type": "npm" }`（见 `docs/market/README.md`）。

### C. 自己的插件索引（DSH 内置「发现」可直接搜到）

已备好：[`docs/market/index.json`](market/index.json)，用户添加这个 URL 即可搜索安装：

```
https://cdn.jsdelivr.net/gh/Guozifan7/dsh-a-stock-ticker@main/docs/market/index.json
```

每次发版后重新生成并提交：`node scripts/build-market-index.mjs`。

### D. 把索引挂在 GitHub Pages（可选，比 jsDelivr 更稳）

Settings → Pages → Build and deployment → Source: `Deploy from a branch`，Branch 选 `main`、目录 `/docs`，
之后索引 URL 为 `https://Guozifan7.github.io/dsh-a-stock-ticker/market/index.json`。

## 建议勾选

- Releases → 用上面的 `v1.0.0` 说明建一个 Release（打 tag `v1.0.0`）。
- Settings → General → 勾选 **Issues**、**Discussions**（可选）。
- 语言统计：仓库里 JS 占绝对多数（Host/Client 都是 JS，无构建），无需额外配置。
- 仓库 Settings → General → **Topics** 至少加上 `dsh-plugin`（社区市场爬虫按它识别）。
