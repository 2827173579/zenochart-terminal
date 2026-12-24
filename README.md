# ZenoChart Terminal

**Open-source TradingView-style multi-chart web terminal** built with **React 18 + TypeScript + TradingView Lightweight Charts** — featuring **2×2 / 1×2 / 2×1 synchronized multi-chart layouts**, **cross-pane time crosshair sync**, and **5 strictly causal (zero-repaint) TradingView classic indicators** in pure TypeScript.

[English](./README.md) | [简体中文](./README_ZH.md)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB.svg)](https://react.dev/)
[![Lightweight Charts](https://img.shields.io/badge/Lightweight_Charts-4.2-2962FF.svg)](https://github.com/tradingview/lightweight-charts)

> **Don't want to self-host?** Try the full hosted cloud edition at **[zenoview.app](https://zenoview.app/?lang=en)** — with 250+ US Stocks 24H Overnight Stitched Charts, Options Gamma Wall, S/R Hunt Zones, Multi-Market Screener (US / A-Shares / KR Chips / Crypto), and Live-Data AI Chart Copilot & Market Chat.

![ZenoChart Terminal 4-Pane Live Preview](./docs/preview.png)

---

## Key Features

- **Multi-Chart Layouts (`1×1`, `2×2`, `1×2`, `2×1`)**: Switch seamlessly between single-pane deep dive and 4-pane grid with one-click pane maximize (`Esc` to restore).
- **Same-Ticker Multi-Timeframe Sync vs. Free Multi-Asset**:
  - **Sync Ticker Mode**: Watch `1m / 5m / 15m / 45m` (with built-in causal `15m → 45m` aggregator) of one asset simultaneously.
  - **Free Multi-Asset Mode**: Monitor 4 independent symbols (`BTC-USD`, `ETH-USD`, `SOL-USD`, `ZEC-USD` or US stocks) side-by-side.
- **Cross-Pane Synchronized Crosshair (`Sync Cursor`)**: Hover any candle in one pane to project a live dashed time line across all sibling panes at the exact corresponding timestamp — with zero canvas rebuild or flicker.
- **5 Zero-Repaint, Strictly Causal Classic Indicators (Pure TypeScript)**:
  | Indicator | Type | Implementation Details |
  | :--- | :--- | :--- |
  | **VPVR (Visible Volume Profile)** | Main Overlay | 36-bin visible volume histogram, Point of Control (POC), and 70% Value Area (VAH / VAL) |
  | **SMC (Smart Money Concepts)** | Main Overlay | Causal swing structure (BOS / CHoCH), Bullish/Bearish Order Blocks (OB), and Fair Value Gaps (FVG) |
  | **SuperTrend (10, 3.0)** | Main Overlay | Wilder ATR trailing trend ribbon with non-repainting `▲ Long / ▼ Short` flip tags |
  | **TTM Squeeze** | Sub-Pane | Bollinger Bands (20, 2.0) vs. Keltner Channels (20, 1.5) squeeze dots + OLS Linear Regression momentum histogram |
  | **WaveTrend (Cipher B Style)** | Sub-Pane | Dual blue wave oscillators, Money Flow shading, and causal overbought/oversold reversal dots |
- **Classic Indicators & Drawing**: `EMA`, `SMA`, `BOLL`, `VWAP`, `MACD`, `RSI(14)`, `KDJ(9,3,3)`, `ATR(14)`, plus quick horizontal support/resistance line drawing.
- **Zero-Config Real-Time Crypto + Optional Local US Stock Proxy**:
  - **Crypto (Out of the Box)**: Connects directly to Binance public market data (`data-api.binance.vision`) for 7×24 real-time klines and 8s live ticks — **zero API keys required**.
  - **US Stocks (Optional)**: Run the included zero-dependency 90-line Python proxy (`server/yahoo_proxy.py`) locally to chart `QQQ`, `NVDA`, `TSLA`, `AAPL`, `IBIT`, etc.
- **Bilingual & Trader-Friendly**: Built-in `EN / 中文` switcher, Dark/Light themes, and `Green-Up / Red-Up` candle color schemes.

---

## Quick Start (30 Seconds)

```bash
git clone https://github.com/2827173579/zenochart-terminal.git
cd zenochart-terminal
npm install
npm run dev
```

Open **http://localhost:5178** — live `BTC-USD` 4-pane (`1m / 5m / 15m / 45m`) with `VPVR + SuperTrend + TTM Squeeze` starts immediately!

### Optional: Enable US Stocks (`QQQ`, `NVDA`, `TSLA`, `IBIT`...)
In a second terminal (requires Python 3.9+, zero pip installs needed):

```bash
python server/yahoo_proxy.py
```

Now type any US ticker (`QQQ`, `NVDA`, `TSLA`, `AAPL`, `IBIT`) into the search bar or pane header.

---

## Open Source vs. ZenoView Cloud

| Capability | ZenoChart Terminal (Open Source) | [ZenoView Cloud (`zenoview.app`)](https://zenoview.app/?lang=en) |
| :--- | :---: | :---: |
| Multi-Chart Grid (`2×2` / `1×2` / `2×1`) & Crosshair Sync | ✅ Included | ✅ Included |
| 5 Zero-Repaint Indicators (`VPVR`, `SMC`, `SuperTrend`, `TTM`, `WaveTrend`) | ✅ Included | ✅ Included |
| 7×24 Real-Time Crypto (`BTC`, `ETH`, `SOL`, `ZEC`...) | ✅ Built-in | ✅ Built-in |
| Local US Stocks (`1m–1D` via local Python proxy) | ✅ Optional Proxy | ✅ Hosted Zero-Setup |
| **250+ US Stocks 24H Overnight Seamless Stitched K-Lines** | — | ✅ Cloud Exclusive |
| **Options Gamma Wall (Call/Put Wall & Expected Move)** | — | ✅ Cloud Exclusive |
| **Automated S/R Ladder, Hunt Zones & Tightness Screener** | — | ✅ Cloud Exclusive |
| **Live-Data AI Chart Copilot (Auto Trade Plans) & AI Market Chat** | — | ✅ Cloud Exclusive |
| **A-Shares (1m–1D) & Korean Chips (`SKHYNIX` / `SAMSUNG` 24H)** | — | ✅ Cloud Exclusive |

---

## Project Structure

```text
zenochart-terminal/
├── server/
│   └── yahoo_proxy.py             # Optional zero-dep local Yahoo Finance proxy for US stocks
└── src/
    ├── types/market.ts            # Core OHLCV & terminal types
    ├── services/marketFeed.ts     # Binance 7x24 public API + 15m->45m aggregator + local proxy client
    ├── utils/
    │   ├── technicalIndicators.ts # Causal EMA, SMA, BOLL, VWAP, MACD, RSI, KDJ, ATR
    │   └── tvPublicIndicators.ts  # Causal VPVR, SMC (OB/FVG/BOS/CHoCH), SuperTrend, TTM Squeeze, WaveTrend
    └── components/
        ├── TerminalApp.tsx        # Multi-chart toolbar, state persistence & 8s deduplicated quote poller
        ├── ChartPaneCanvas.tsx    # Lightweight Charts wrapper with zero-flicker ref-based crosshair sync
        ├── TvPublicMainOverlay.tsx# Crisp SVG overlay for VPVR, SMC & SuperTrend
        ├── SubIndicatorPane.tsx   # 1:1 logical X-axis aligned oscillator sub-pane
        └── IndicatorPopover.tsx   # Clean bilingual indicator selector
```

---

## License

Licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0)** — see [LICENSE](./LICENSE).
Free to use, study, modify, and self-host. If you host a modified version as a network service, you must share your modifications under AGPL-3.0.

*Disclaimer: For technical analysis, visualization, and educational purposes only. Not financial advice.*
