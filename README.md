<div align="center">

# ZenoChart Terminal

**Open-Source TradingView-Style Multi-Chart Web Terminal with 5 Zero-Repaint Causal Indicators**

*2×2 / 1×2 / 2×1 Multi-Chart Grid · Cross-Pane Synchronized Crosshair · Pure TypeScript VPVR, SMC, SuperTrend, TTM Squeeze & WaveTrend · Zero API Keys Required*

[English](./README.md) · [简体中文](./README_ZH.md) · [**Try Cloud Edition (`zenoview.app`) ↗**](https://zenoview.app/?lang=en)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB.svg)](https://react.dev/)
[![Lightweight Charts](https://img.shields.io/badge/Lightweight_Charts-4.2-2962FF.svg)](https://github.com/tradingview/lightweight-charts)
[![Zero Repaint](https://img.shields.io/badge/Indicators-100%25_Causal_Zero_Repaint-10B981.svg)](#5-zero-repaint-causal-indicators-deep-dive)
[![Live Demo](https://img.shields.io/badge/Cloud_Demo-zenoview.app-0EA5E9.svg)](https://zenoview.app/?lang=en)

<br />

<img src="./docs/preview-en.png" alt="ZenoChart Terminal 4-Pane Live Preview (BTC-USD 1m/5m/15m/45m with VPVR, SuperTrend, TTM Squeeze & Sync Crosshair)" width="100%" />

*Live 4-pane (`1m / 5m / 15m / 45m`) BTC-USD terminal with VPVR, SuperTrend, TTM Squeeze & zero-flicker cross-pane synced crosshair.*

</div>

---

## Why ZenoChart Terminal?

Most open-source financial charting repos are either single-chart demos, laggy Python desktop scripts, or indicators that secretly peek at future bars (`repaint`). On the other hand, commercial web platforms lock **multi-chart grids**, **VPVR**, and **4+ simultaneous indicators** behind **$35–$99/month** paywalls.

**ZenoChart Terminal** gives traders and frontend/quant developers a **60fps, browser-native, strictly causal** charting workspace you can run locally in 30 seconds — with **zero API keys** for 7×24 crypto and an optional zero-dependency local proxy for US stocks.

| Feature | **ZenoChart Terminal** (Open Source) | TradingView Free | TradingView Plus ($34.95/mo) | Python / Streamlit Scripts |
| :--- | :---: | :---: | :---: | :---: |
| **Cost** | **$0 (AGPL-3.0)** | $0 (with ads) | ~$420 / year | $0 |
| **2×2 / 1×2 / 2×1 Multi-Chart Grid** | ✅ Unlimited | ❌ 1 chart only | ⚠️ 4 charts | ❌ Clunky / slow |
| **Cross-Pane Time Crosshair Sync** | ✅ Zero-flicker | ❌ | ✅ | ❌ |
| **VPVR + SMC + SuperTrend + TTM + WaveTrend** | ✅ All 5 built-in | ⚠️ Max 2 indicators | ✅ | ⚠️ Rarely causal |
| **100% Causal / Zero-Repaint Guarantee** | ✅ Pure TS, auditable | ⚠️ Community scripts vary | ⚠️ Community scripts vary | ⚠️ Often lookahead |
| **Custom `45m` Causal Aggregator** | ✅ `15m → 45m` | ❌ Paid only | ✅ | Manual |
| **Setup Time** | **30 sec (`npm run dev`)** | Instant | Instant | 15+ min env setup |
| **Bilingual (`EN / 中文`) + `G/R` & `R/G` Colors** | ✅ Built-in | ✅ | ✅ | Rare |

---

## Visual Showcase: Smart Money Concepts (SMC) + WaveTrend (Cipher B)

Switch to `1×1` single-pane mode or toggle any combination of overlays & oscillators in real time without rebuilding the chart canvas:

<div align="center">
  <img src="./docs/preview-smc-en.png" alt="ZenoChart Terminal 1x1 BTC-USD 15m with SMC Order Blocks, FVG, BOS/CHoCH, VPVR and WaveTrend Cipher B" width="100%" />
  <em>Single-pane 15m view showcasing causal SMC (BOS / CHoCH, Bullish & Bearish Order Blocks, Fair Value Gaps), 36-bin VPVR (POC / VAH / VAL), and WaveTrend (Cipher B) oscillator.</em>
</div>

---

## 5 Zero-Repaint Causal Indicators (Deep Dive)

Every indicator in [`src/utils/tvPublicIndicators.ts`](./src/utils/tvPublicIndicators.ts) and [`src/utils/technicalIndicators.ts`](./src/utils/technicalIndicators.ts) is written in **dependency-free TypeScript** and strictly obeys causal evaluation (**bar `i` only ever reads indices `0..i`** — zero future peeking, zero retroactive signal deletion).

| Indicator | Layer | Core Math & Engineering Guarantees |
| :--- | :--- | :--- |
| **1. VPVR (Visible Range Volume Profile)** | Main SVG Overlay | Dynamically bins volume across **36 horizontal price levels** strictly within the currently visible viewport (`visibleFrom..visibleTo`), computing **POC** (Point of Control) and **70% Value Area (`VAH` / `VAL`)** in real time as you zoom or pan. |
| **2. SMC (Smart Money Concepts)** | Main SVG Overlay | Strictly causal pivot detection (`left=5, right=5` confirmed only after `i + 5` closes — never repaints historical pivots), plotting **BOS** (Break of Structure), **CHoCH** (Change of Character), unmitigated **Bullish/Bearish Order Blocks (OB)**, and **Fair Value Gaps (FVG)**. |
| **3. SuperTrend `(10, 3.0)`** | Main SVG Overlay | Wilder ATR trailing bands with non-repainting trend state transitions and `▲ Long / ▼ Short` flip markers plus live dynamic stop-level pills. |
| **4. TTM Squeeze** | 1:1 Aligned Sub-Pane | Compares **Bollinger Bands `(20, 2.0)`** against **Keltner Channels `(20, 1.5)`** to flag low-volatility compression dots (red = squeeze on, green = squeeze fired) paired with an **OLS Linear Regression** momentum histogram (4-color acceleration/deceleration shading). |
| **5. WaveTrend (Cipher B Style)** | 1:1 Aligned Sub-Pane | Dual EMA-smoothed oscillator waves (`WT1 / WT2`), shaded **Money Flow** ribbon, overbought/oversold thresholds (`±53 / ±60`), and confirmed green/red cross dots. |

> **Plus 8 Classic Indicators & Drawing Tools**: `EMA (custom 3-ribbon)`, `SMA (custom 2-ribbon)`, `Bollinger Bands (20, 2)`, `VWAP`, `MACD (12, 26, 9)`, `RSI (14)`, `KDJ (9, 3, 3)`, `ATR (14)`, and one-click horizontal support/resistance lines (`H-Line`).

### Why Zero-Flicker Matters
Two subtle Lightweight Charts bugs break most React multi-chart implementations — both are solved cleanly in [`ChartPaneCanvas.tsx`](./src/components/ChartPaneCanvas.tsx) and [`SubIndicatorPane.tsx`](./src/components/SubIndicatorPane.tsx):
1. **Ref-Isolated Crosshair Sync**: Cross-pane hover callbacks (`onHoverBarRef`) are stored in stable refs rather than inside the chart creation `useEffect` dependency array — so hovering pane 1 projects a synchronized vertical line across panes 2–4 at **60fps without ever destroying/recreating canvases** or breaking drag/zoom.
2. **Un-clamped Logical X-Axis Alignment**: Sub-pane SVG oscillators map directly to Lightweight Charts' un-clamped logical range (`rawFrom..rawTo`) instead of stretching across the right-hand whitespace — guaranteeing **1:1 pixel alignment** with every candlestick at any zoom level.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Feeds["Public Market Feeds (Zero Server Cost)"]
        BN["Binance Vision REST<br/>7×24 Crypto Klines & 8s Ticks"]
        YF["Optional Local Yahoo Proxy<br/>server/yahoo_proxy.py (US Stocks)"]
    end

    subgraph DataLayer["src/services/marketFeed.ts"]
        DEDUP["In-Flight Request Deduplication<br/>+ TTL Cache"]
        AGG["Causal 15m → 45m<br/>Bar Aggregator"]
    end

    subgraph Engine["Pure TS Zero-Repaint Engine"]
        TV["VPVR · SMC · SuperTrend<br/>TTM Squeeze · WaveTrend"]
        STD["EMA · SMA · BOLL · VWAP<br/>MACD · RSI · KDJ · ATR"]
    end

    subgraph UI["React + Lightweight Charts Multi-Pane UI"]
        GRID["2×2 / 1×2 / 2×1 / 1×1 Grid<br/>Sync Ticker vs Multi-Asset"]
        SYNC["Ref-Based 60fps<br/>Cross-Pane Time Crosshair"]
    end

    BN --> DEDUP
    YF --> DEDUP
    DEDUP --> AGG
    AGG --> TV
    AGG --> STD
    TV --> GRID
    STD --> GRID
    GRID <--> SYNC
```

---

## Quick Start (30 Seconds)

### Prerequisites
- **Node.js 18+** (for the web terminal)
- **Python 3.9+** *(optional, stdlib only — only needed if you want US stocks via Yahoo Finance)*

### 1. Run Immediately (7×24 Crypto Works Out of the Box)
```bash
git clone https://github.com/2827173579/zenochart-terminal.git
cd zenochart-terminal
npm install
npm run dev
```

Open **http://localhost:5178** — live `BTC-USD` 4-pane (`1m / 5m / 15m / 45m`) with `VPVR + SuperTrend + TTM Squeeze` starts immediately with **zero API keys**.

### 2. Optional: Enable US Stocks (`QQQ`, `NVDA`, `TSLA`, `AAPL`, `IBIT`...)
In a second terminal (zero `pip install` needed — uses Python standard library only):
```bash
python server/yahoo_proxy.py
```

Now type any US stock or ETF ticker (`QQQ`, `NVDA`, `TSLA`, `AAPL`, `SPY`, `IBIT`) into the top search bar or click any pane's ticker header.

### 3. Production Build
```bash
npm run build
npm run preview
```

---

## Extending ZenoChart (Developer Guide)

### Add a New Causal Indicator in ~20 Lines
1. Add your pure calculation function in `src/utils/tvPublicIndicators.ts` (input: `bars: ChartV2Bar[]`, output: array of same length `bars.length`).
2. Render it as a line series in `ChartPaneCanvas.tsx`, an SVG overlay in `TvPublicMainOverlay.tsx`, or a sub-pane in `SubIndicatorPane.tsx`.
3. Expose a toggle in `src/components/IndicatorPopover.tsx`.

### Plug In Your Own Market Data Feed
Open [`src/services/marketFeed.ts`](./src/services/marketFeed.ts) and replace or add a branch inside `fetchBars(symbol, tf)` returning standard `ChartV2Bar[]`:
```ts
export interface ChartV2Bar {
  time: string;   // "YYYY-MM-DD" for daily, or "YYYY-MM-DD HH:mm" UTC for intraday
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}
```
The in-flight deduplicator, `15m → 45m` aggregator, all 5 causal indicators, and cross-pane crosshair sync work automatically with any data provider (Polygon, Alpaca, IBKR, Bybit, OKX, custom Parquet/SQLite backend).

---

## Open Source vs. ZenoView Cloud Edition

Want **zero local setup** plus institutional-grade multi-market analytics? Check out the hosted cloud platform **[zenoview.app](https://zenoview.app/?lang=en)**:

<div align="center">
  <a href="https://zenoview.app/?lang=en" target="_blank">
    <img src="./docs/cloud-preview-en.png" alt="ZenoView Cloud Edition — NVDA Daily with Zero-Repaint Signals, Options Gamma Wall, S/R Ladder & Macro Pulse" width="100%" />
  </a>
  <em>Hosted ZenoView Cloud (<a href="https://zenoview.app/?lang=en">zenoview.app</a>) showing NVDA with Options Gamma Wall ($140 Call / $125 Put), Weekly Expected Move, S/R Ladder & Hunt Zones, Daily Checkup, and Macro Liquidity Pulse.</em>
</div>

<br />

| Capability | ZenoChart Terminal (Open Source) | [**ZenoView Cloud (`zenoview.app`)**](https://zenoview.app/?lang=en) |
| :--- | :---: | :---: |
| Multi-Chart Grid (`2×2` / `1×2` / `2×1`) & Sync Cursor | ✅ Included | ✅ Included |
| 5 Zero-Repaint Indicators (`VPVR`, `SMC`, `SuperTrend`, `TTM`, `WaveTrend`) | ✅ Included | ✅ Included |
| 7×24 Real-Time Crypto (`BTC`, `ETH`, `SOL`, `ZEC`...) | ✅ Built-in | ✅ Built-in |
| US Stocks (`1m–1D`) | ✅ Local Python Proxy | ✅ Hosted Zero-Setup |
| **250+ US Stocks 24H Overnight Seamless Stitched K-Lines** | — | ✅ Cloud Exclusive |
| **Options Gamma Wall (Call/Put Wall, PCR & Expected Move)** | — | ✅ Cloud Exclusive |
| **Automated S/R Ladder, Long/Short Hunt Zones & Tightness Screener** | — | ✅ Cloud Exclusive |
| **Sector RRG Rotation + Macro VIX / Credit Spread / Defensive Shield** | — | ✅ Cloud Exclusive |
| **Live-Data AI Chart Copilot (Auto Trade Plans) & AI Market Chat** | — | ✅ Cloud Exclusive |
| **A-Shares (`7,200+` tickers, `1m–1D`) & Korean Chips (`SKHYNIX / SAMSUNG` 24H)** | — | ✅ Cloud Exclusive |

---

## Roadmap

- [x] `1×1` / `1×2` / `2×1` / `2×2` multi-chart layouts with single-pane maximize (`Esc` restore)
- [x] Zero-flicker ref-based cross-pane time crosshair sync
- [x] 5 strictly causal TradingView classic indicators (`VPVR`, `SMC`, `SuperTrend`, `TTM Squeeze`, `WaveTrend`)
- [x] Zero-config Binance Vision 7×24 crypto feed + causal `15m → 45m` aggregator
- [x] Optional stdlib-only local Yahoo Finance proxy for US stocks
- [x] Bilingual UI (`EN / 中文`), Dark/Light themes, Green-Up / Red-Up schemes
- [ ] WebSocket real-time streaming adapter (sub-second candle updates for Binance/Bybit)
- [ ] Trendline, Fibonacci retracement & Risk/Reward box drawing tools
- [ ] CSV / JSON custom OHLCV file drag-and-drop replay mode
- [ ] Browser-side strategy backtest runner for the 5 built-in causal indicators

---

## FAQ

**Q: Why AGPL-3.0 instead of MIT?**
AGPL-3.0 lets anyone freely use, study, modify, and self-host ZenoChart Terminal for personal or research use, while ensuring that anyone hosting a modified public SaaS commercial clone must contribute their modifications back under the same open license.

**Q: Does ZenoChart Terminal send any requests to external private servers?**
No. Crypto requests go straight from your browser to Binance's public market data endpoint (`data-api.binance.vision`), and US stock requests go strictly to your own local `server/yahoo_proxy.py` (`127.0.0.1:8799`). No telemetry, no tracking, no accounts required.

**Q: Why don't US stocks load until I run `server/yahoo_proxy.py`?**
Yahoo Finance blocks direct browser CORS requests. The included 120-line Python script runs locally on your machine with zero pip dependencies to cleanly proxy Yahoo v8 chart JSON to Vite.

---

## Contributing & License

Pull requests, bug reports, and new causal indicator PRs are very welcome!
1. Fork the repository & create your feature branch (`git checkout -b feat/my-indicator`)
2. Ensure `npm run build` passes with zero TypeScript errors and zero lookahead/repainting
3. Open a Pull Request with a screenshot of your changes

Licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0)** — see [LICENSE](./LICENSE).

*Disclaimer: This project is provided strictly for technical charting, visualization, and educational research. Nothing herein constitutes financial or investment advice.*
