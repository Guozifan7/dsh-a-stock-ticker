# A-Share Quote Ticker · DSH Windows Desktop Plugin

> **Supports DSH for Windows (DeepSeek Harness Windows Desktop)** and also works with the `dsh web` browser build.
>
> A compact real-time A-share quote ticker for the [DeepSeek Harness](https://github.com/deepseek-ai) Web UI. It sits in the title-bar strip, rotates **one symbol at a time**, expands into a full quote panel with **whole A-share market turnover and real-time fund flow**, major overseas indices (US, Japan, Korea and more) and industry boards on hover, and opens a **Tonghuashun-style intraday chart** when you click a row.

[中文](README.md) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md)

[![test](https://github.com/Guozifan7/dsh-a-stock-ticker/actions/workflows/test.yml/badge.svg)](https://github.com/Guozifan7/dsh-a-stock-ticker/actions/workflows/test.yml)
![license](https://img.shields.io/badge/license-MIT-blue)
![DSH Windows](https://img.shields.io/badge/DSH-Windows%20Desktop%20supported-6eea78)

**Platform: DSH Windows Desktop (Windows 10/11) · also works with `dsh web` · DSH ≥ 0.2.2-rc.3**

![Ticker](docs/ticker.png)

## Features

- **Compact ticker pill**
  - Docks in the title-bar strip (four corners available) and rotates vertically: one symbol for 1–15 s, then the next slides up; the last row repeats the first for a seamless loop.
  - Shows `name price change%` on a single line, red for up / green for down (A-share convention), tabular numerals so digits never jitter. Before the open it falls back to the previous close and tags the row.
  - Pulsing green dot while the market is live, red dot on request failure. Turning it off hides the pill and stops all background requests.
- **Hover panel**
  - Left column: every field of every monitored quote — last, change, change %, open, high, low, previous close, volume, amount, amplitude, turnover.
  - Right column, top to bottom: **A-share market** (today's Shanghai + Shenzhen volume / amount and real-time fund flow), **Overseas indices** (19 curated indices / futures you can toggle, including Nasdaq futures), **industry indices** (Eastmoney industry boards, top 10 gainers and losers with a magnitude bar).
  - A 7px hover buffer keeps the panel open while the pointer crosses from pill to panel; clicking the pill pins it (`Esc` closes).

![Hover panel](docs/panel.png)

- **Intraday chart (Tonghuashun style)**
  - Click any row to expand the session chart below it; click again to collapse, click another row to switch.
  - Symmetric percent grid **centred on the previous close** (0.5%–20% steps picked automatically), price labels on the left, percent labels on the right, a white price line, an orange VWAP line and a volume pane.
  - The time axis is fixed to 09:30–15:00, so the rest of the session stays blank; `1m / 5m` candlestick views are one click away.
  - **Day / week / month K**: forward-adjusted candles with MA5 / MA10 / MA20 lines and a volume pane, round price grid on the right, date ticks along the bottom; 120 daily, 100 weekly and 60 monthly bars, refreshed every 60 s while open and available even when the market is closed.

![Intraday chart](docs/chart.png)

- **Name search**
  - The settings page and the panel each have a search box that matches by **name or code**, instantly and offline, using an embedded catalogue of A-shares, indices and ETFs.
  - Picking from the settings box adds a permanent watch entry; picking in the panel opens a temporary "quick look" row that is polled but never persisted.
- **A-share market (top of the right-hand column)**
  - Today's whole-market volume / amount: Shanghai Composite plus Shenzhen Component, i.e. the whole Shanghai + Shenzhen market (Beijing excluded).
  - Real-time fund flow: main net inflow, super-large · institutions, large · big players, medium, small · retail (today's cumulative net amounts, red positive / green negative); refreshed every 10 s while the panel is open.
  - This is one whole-market summary at the top of the right-hand column, not a per-industry or per-stock figure; industry indices and monitored rows stay as compact as before.
- **Overseas indices (right-hand column, above industry boards)**
  - 19 built-in indices / futures: Dow Jones, Nasdaq, S&P 500 and Nasdaq 100 (US); **Nasdaq futures** (CME E-mini Nasdaq-100 front-month continuous, `103.NQ00Y`); Nikkei 225 (Japan); KOSPI (Korea); Hang Seng (Hong Kong); TAIEX (Taiwan); plus major indices in the UK, Germany, France, Australia, India, Singapore, Malaysia, Thailand, New Zealand and Canada.
  - Tick indices in Settings → A-Share Quotes → **Overseas indices** to choose what appears in the right-hand block. They are not added to the watch list and never rotate in the ticker reel. Defaults: Dow, Nasdaq, S&P 500, Nasdaq futures, Nikkei 225, KOSPI and Hang Seng.
  - Each row shows last price, change % and today's volume (amount too when supplied; futures show `--` when no volume is returned). Eastmoney does not provide per-order (retail / institution) fund-flow data for overseas indices.
  - Venue sessions are only used for status: while A-shares are closed and a selected overseas venue is open the header shows "Overseas open"; the reel still drops to 60 s outside A-share hours.
- **Settings page (Settings → A-Share Quotes)**
  - Show/hide switch, watch-list editing, overseas block toggles, refresh rate (2–60 s), rotation interval (1–15 s), docked corner, live status and a manual refresh.

<img src="docs/settings.png" width="440" alt="Settings page">

## Platform support (DSH Windows)

- **DSH Windows Desktop** (DeepSeek Harness for Windows / DSH Desktop): supported and verified on Windows 11. The default title-bar dock offsets are tuned for the Windows desktop window layout.
- **`dsh web` browser build**: also works; if your layout differs, switch the docked corner in Settings or adjust the offsets in `client.js`.
- **Version requirement**: DeepSeek Harness **≥ 0.2.2-rc.3** (`engines.dsh` is declared; older releases refuse the install).

## Install

Pick one (on DSH Windows Desktop use `--profile desktop`, which is the usual setup).

### 1. One command (recommended)

```powershell
dsh plugin --profile desktop add github:Guozifan7/dsh-a-stock-ticker
```

Replace `desktop` with your profile name (on DSH Windows Desktop it is usually `desktop`; for the web build it is usually `web`), then refresh the page.

### 2. Through DSH's Discover tab

DSH's built-in plugin market is **index driven**: Plugins → More → Experimental plugins → enable **Custom plugin indexes**, then open **Discover** → **Add index source** and paste:

```
https://cdn.jsdelivr.net/gh/Guozifan7/dsh-a-stock-ticker@main/docs/market/index.json
```

Search "A-share" there to install it in one click (the index lives at [docs/market/index.json](docs/market/index.json) and anyone may add it).

### 3. Local directory (development)

```powershell
git clone https://github.com/Guozifan7/dsh-a-stock-ticker.git
```

Then, in a DSH session, install the local directory:

```
plugin_manager(action: "install_bundle", target: "<absolute-path>/dsh-a-stock-ticker")
```

Afterwards open **Settings → A-Share Quotes** to configure it; refresh the page with `Ctrl+R` if the UI has not picked up the new bundle.

## Usage

1. Settings → **A-Share Quotes**: type a name or code (`茅台`, `600519`, `沪深300`), pick with `↑↓` + `Enter`, or paste several six-digit codes. Tick indices under **Overseas indices** to choose what the hover panel shows on its right; they are not part of the watch list or the reel. Adjust the refresh rate (2–60 s), rotation interval (1–15 s) and docked corner.
2. Hover the pill to open the panel. Its right-hand column shows, top to bottom, the whole **A-share market** summary (turnover and fund-flow split), **Overseas indices**, then **industry indices**. Click an A-share row for its intraday chart and day/week/month candles.
3. Use the panel search box for a temporary A-share / index / ETF lookup — clear it with one click.

### Symbol formats

| Input | Resolved as |
| --- | --- |
| `600519` | Shanghai (6/7 prefix inferred) |
| `000001` / `300750` | Shenzhen (0/3 prefix) |
| `430047` / `920002` | Beijing (4/8/92 prefix) |
| `sh600519` / `600519.SH` | explicit prefix, any case |
| `sh000001` / `sz399001` | indices need the prefix (`000001` means the Shenzhen stock) |

## Data & requests

| Purpose | Upstream | Refresh |
| --- | --- | --- |
| Monitored A-share quotes | `push2.eastmoney.com/api/qt/ulist.np/get` | configured (default 5 s) during A-share sessions; 60 s when A-shares are closed; paused while the tab is hidden |
| Whole-market turnover | `push2.eastmoney.com/api/qt/ulist.np/get` (Shanghai Composite `1.000001` + Shenzhen Component `0.399001`) | every 10 s while the panel is open |
| Whole-market fund flow | `push2.eastmoney.com/api/qt/stock/fflow/kline/get?klt=1&secid=1.000001&secid2=0.399001` (combined Shanghai + Shenzhen minute series) | every 10 s while the panel is open |
| Overseas indices / futures | `push2.eastmoney.com/api/qt/ulist.np/get` (`secid=100.DJIA` etc.; Nasdaq futures `103.NQ00Y`) | every 10 s while the panel is open |
| Industry boards | `push2.eastmoney.com/api/qt/clist/get?fs=m:90+t:2` | every 15 s while the panel is open |
| Intraday candles | `push2his.eastmoney.com/api/qt/stock/kline/get?klt=1` | every 15 s while a chart is open |
| Day / week / month candles | `push2his.eastmoney.com/api/qt/stock/kline/get?klt=101/102/103` | every 60 s while a chart is open |

- The browser tries the bundle's **same-origin proxy first** (`/api/stockTicker/{quotes,sectors,kline,history,flow}`, registered on DSH's Fetch registry behind the Host/Origin fence and the browser-session cookie, accepting `100.*` global-index ids) and falls back to a direct call, since the upstream allows CORS.
- A-share phases use `Asia/Shanghai`: 09:15–09:30 call auction, 09:30–11:30 and 13:00–15:00 trading, otherwise closed. Selected overseas venues use their local clock and regular trading window only for status (e.g. New York 09:30–16:00, Tokyo 09:00–11:30 / 12:30–15:30, Seoul 09:00–15:30); sessions are approximate and ignore local holidays. The overseas and market blocks are fetched only while the hover panel is open, every 10 s.
- Whole-market order flow uses Eastmoney's order-size buckets: super-large / large orders are commonly read as institutions / big players and small orders as retail; that mapping is a convention, not a fact about who traded. It covers Shanghai + Shenzhen only (Beijing excluded).
- Settings live in `localStorage` under `dsh-a-stock-ticker/settings/v1`, per browser.

> Quotes come from public, unofficial Eastmoney endpoints, for personal study only — **not investment advice**. If those endpoints change, the field tables in `client.js` / `index.js` need updating.

## Layout

```
dsh-a-stock-ticker/
├─ index.js            # Host half: five same-origin proxy routes (quotes / boards / intraday / history / market flow)
├─ client.js           # Client half: ticker + hover panel + settings page (embedded catalogue)
├─ cordis.patch.yml    # bundle layer: inserts the plugin row
├─ locale/{zh,en}.json # plugin-manager title and description
├─ icon.svg            # plugin icon
├─ scripts/build-symbols.mjs  # regenerates the embedded catalogue
├─ test/harness.mjs    # test suite (ships a tiny React runtime)
└─ docs/               # screenshots and release notes
```

- The client mounts two slots: `shell.overlay` (frame-wide floating layer, the ticker, `order: 60`) and `settings.section` (settings page, `order: 26`).
- `client.js` is a **build-free classic script** (`window.__ModuleLoader__.load`) that only needs `react` from the browser module table; every timer, listener and injected stylesheet is registered inside `ctx.effect` or component effects and disposed with them.

## Development

```bash
# regenerate the embedded catalogue (SH/SZ/BJ A-shares + indices + ETFs, ~7,700 entries)
node scripts/build-symbols.mjs

# local test suite (ships a tiny React runtime; covers parsing, polling, rendering, row switching, charts)
node test/harness.mjs      # 395 checks
```

Editing `client.js` only needs a page refresh; editing `index.js` (the Host half) needs a DSH restart.

## Known limitations

- A-shares cover SH/SZ/BJ stocks, indices and ETFs. The 19 curated overseas indices / futures appear only in the hover panel's right-hand block (not the watch list or ticker reel); Eastmoney does not publish per-order retail / institution fund-flow data for them. Nasdaq futures are the CME E-mini Nasdaq-100 front-month continuous contract (Eastmoney market `103`), not the spot index; the contract rolls monthly.
- Whole-market fund flow is the combined Shanghai Composite + Shenzhen Component series (Shanghai + Shenzhen only, Beijing excluded). Order-size buckets are Eastmoney's classification, not investment advice.
- The title-bar dock offsets (left 158px / right 152px) are tuned for the DSH Windows desktop window layout; switch corners in settings or adjust the `.ast-layer[data-corner=...]` values if another locale or theme overlaps them.
- The intraday chart is drawn from minute closes; a sealed limit session renders as a flat line tagged "flat", which is the real quote rather than a rendering error.
- The upstream endpoints may rate-limit or change; there is no local cache or retry backoff (failures are surfaced in the UI).

## License

[MIT](LICENSE). Market data belongs to Eastmoney; this project only displays it.
