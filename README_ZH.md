# ZenoChart Terminal（开源多屏看盘终端）

基于 **React 18 + TypeScript + TradingView Lightweight Charts** 构建的**开源 TradingView 风格多屏 Web 看盘终端**——支持 **4格 / 2格同步多屏**、**跨屏时间光标同步**，并内置 **5 套 100% 因果零重绘经典技术指标**（纯 TypeScript 实现，零后端依赖）。

[English](./README.md) | [简体中文](./README_ZH.md)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB.svg)](https://react.dev/)

> **不想自己本地折腾环境？** 欢迎直接体验完整云端版 **[ZenoView (`zenoview.app`)](https://zenoview.app)** —— 独家内置 **250+ 美股币安 24H 夜盘无缝拼 K 线**、**期权 Gamma 墙**、**撑压天梯与猎杀区**、**AI 自动画交易计划框 & 实盘数据 AI 问答**、以及 **A 股 1 分钟 / 韩国海力士 24H 永续**。

![ZenoChart Terminal 四宫格多屏实盘预览](./docs/preview.png)

---

## 核心亮点

- **免费四宫格多屏（`单图` / `4格 2×2` / `左右 1×2` / `上下 2×1`）**：支持单格一键临时全屏放大（`Esc` 还原）。
- **同票多周期共振 vs 自由多标的同屏**：
  - **同票多周期模式**：一屏同步盯 `1分 / 5分 / 15分 / 45分`（内置严格因果 `15m → 45m` 聚合器），改代码四格联动。
  - **自由多标的模式**：4 格独立盯 `BTC / ETH / SOL / ZEC` 或美股自选。
- **跨屏时间光标同步（`光标同步`）**：鼠标悬停任意一格 K 线，其余 3 格实时投射同一时刻的虚线时间线，零闪烁、不重建画布、丝滑缩放拖拽。
- **内置 5 大高人气零重绘因果指标（纯 TypeScript）**：
  | 指标 | 位置 | 核心逻辑（100% 无未来函数） |
  | :--- | :---: | :--- |
  | **VPVR 可视筹码分布** | 主图叠加 | 36 档可视区筹码量能柱 + 控制点 POC + 70% 价值区（VAH / VAL） |
  | **SMC 聪明钱结构** | 主图叠加 | 因果摆动结构（BOS / CHoCH）、多空订单块（Order Block）与 FVG 缺口 |
  | **SuperTrend 超级趋势** | 主图叠加 | ATR(10, 3.0) 动态趋势彩带 + `▲多 / ▼空` 翻转标记 |
  | **TTM Squeeze 变盘挤压** | 副图 | 布林带(20, 2.0) vs 肯特纳通道(20, 1.5) 挤压红绿点 + 线性回归动能柱 |
  | **WaveTrend (Cipher B 风格)** | 副图 | 双蓝波浪震荡 + 资金流色带 + 超买超卖拐点圆点 |
- **经典指标与画线**：内置 `EMA / SMA / BOLL / VWAP / MACD / RSI / KDJ / ATR`，支持一键水平支撑阻力画线、深浅色主题、**绿涨红跌 / 红涨绿跌**与 **中/英双语** 切换。
- **开箱即看 7×24 实时行情**：
  - **加密货币（零配置直连）**：前端直连币安公开行情接口（`data-api.binance.vision`），无需任何 API Key，秒开即看实时 K 线与 8 秒跳价。
  - **美股（可选本地代理）**：仓库自带 90 行零第三方依赖的 Python 代理脚本（`server/yahoo_proxy.py`），一行命令即可本地拉取 `QQQ / NVDA / TSLA / AAPL / IBIT` 等美股行情。

---

## 30 秒快速启动

```bash
git clone https://github.com/2827173579/zenochart-terminal.git
cd zenochart-terminal
npm install
npm run dev
```

浏览器打开 **http://localhost:5178**，立即看到 `BTC-USD` 四宫格多周期（`1分 / 5分 / 15分 / 45分`）+ `VPVR / SuperTrend / TTM Squeeze` 实时看盘！

### 可选：开启美股行情（`QQQ`、`NVDA`、`TSLA`、`IBIT` 等）
新开一个终端运行（只需 Python 3.9+，无需 `pip install` 任何依赖）：

```bash
python server/yahoo_proxy.py
```

随后在顶部搜索框或任意窗格标题栏输入 `QQQ`、`NVDA`、`TSLA` 等代码即可实时看盘。

---

## 开源版 vs ZenoView 云端完整版对比

| 功能特性 | ZenoChart Terminal（开源版） | [ZenoView 云端版 (`zenoview.app`)](https://zenoview.app) |
| :--- | :---: | :---: |
| 四宫格多屏 (`2×2 / 1×2 / 2×1`) 与跨屏光标同步 | ✅ 内置 | ✅ 内置 |
| 5 大零重绘经典指标（VPVR / SMC / SuperTrend / TTM / WaveTrend） | ✅ 内置 | ✅ 内置 |
| 币圈 7×24 实时行情（`BTC / ETH / SOL / ZEC` 等） | ✅ 零配置直连 | ✅ 零配置直连 |
| 美股 `1分–日K` 行情 | ✅ 本地可选代理 | ✅ 云端免部署 |
| **250+ 美股币安 24H 夜盘无缝拼 K 线** | — | ✅ 云端独家 |
| **美股期权墙（Call/Put Wall 与本周预期波动）** | — | ✅ 云端独家 |
| **全市场动量/紧度选股器 + 撑压天梯与多空猎杀区** | — | ✅ 云端独家 |
| **实盘数据 AI 自动画计划框 & AI 实盘问答** | — | ✅ 云端独家 |
| **A 股（含 1 分钟）与韩国芯片（`SKHYNIX / SAMSUNG` 24H）** | — | ✅ 云端独家 |

---

## 开源协议

本项目采用 **GNU AGPL-3.0** 协议开源（详见 [LICENSE](./LICENSE)）。
欢迎免费学习、自用与本地部署；若基于本项目修改后对外提供网络服务，需按 AGPL-3.0 协议开源修改后的源码并保留署名。

*免责声明：本项目仅用于技术图表可视化与量化学习研究，不构成任何投资建议。*
