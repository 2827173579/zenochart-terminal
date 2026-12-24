<div align="center">

# ZenoChart Terminal（开源多屏量化看盘终端）

**基于 React 18 + TypeScript + TradingView Lightweight Charts 构建的开源 TradingView 风格多屏看盘终端**

*免费四宫格多屏（2×2 / 1×2 / 2×1）· 跨屏 60fps 光标同步 · 5 大 100% 因果零重绘经典指标 · 零 API Key 秒开即看*

[English](./README.md) · [简体中文](./README_ZH.md) · [**免费体验完整云端版 (`zenoview.app`) ↗**](https://zenoview.app/?lang=zh)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB.svg)](https://react.dev/)
[![Lightweight Charts](https://img.shields.io/badge/Lightweight_Charts-4.2-2962FF.svg)](https://github.com/tradingview/lightweight-charts)
[![零重绘](https://img.shields.io/badge/指标引擎-100%25_因果零重绘-10B981.svg)](#5-大零重绘因果指标深度拆解)
[![在线体验](https://img.shields.io/badge/云端完整版-zenoview.app-0EA5E9.svg)](https://zenoview.app/?lang=zh)

<br />

<img src="./docs/preview.png" alt="ZenoChart Terminal 中文四宫格多屏实盘预览（BTC-USD 1分/5分/15分/45分 + VPVR + SuperTrend + TTM Squeeze + 跨屏光标同步）" width="100%" />

*实盘四宫格（`1分 / 5分 / 15分 / 45分`）BTC-USD 多周期共振看盘，内置 VPVR 筹码峰、SuperTrend 趋势彩带、TTM Squeeze 与零闪烁跨屏光标同步。*

</div>

---

## 为什么做 ZenoChart Terminal？

市面上的开源看盘项目大多停留在单图 Demo 或卡顿的 Python 脚本，很多指标甚至暗含未来函数（事后重绘）；而商业看盘软件又把 **四宫格多屏**、**VPVR 筹码分布**、**多指标同开** 锁在 **\$35–\$99 / 月** 的高价会员墙后面。

**ZenoChart Terminal** 把我们在实战中打磨出的 **60fps 纯浏览器多屏引擎 + 5 套严格因果零重绘指标** 独立开源出来：30 秒本地跑起，加密货币无需任何 API Key 开箱即看，美股自带零依赖本地代理脚本。

| 能力对比 | **ZenoChart Terminal**（开源） | TradingView 免费版 | TradingView Plus (\$34.95/月) | 本地 Python / Streamlit |
| :--- | :---: | :---: | :---: | :---: |
| **使用成本** | **\$0（AGPL-3.0）** | \$0（带广告弹窗） | 约 \$420 / 年 | \$0 |
| **2×2 / 1×2 / 2×1 多屏网格** | ✅ 免费无限制 | ❌ 仅限单图 | ⚠️ 最多 4 格 | ❌ 交互卡顿 |
| **跨屏时间光标同步** | ✅ 60fps 零闪烁 | ❌ | ✅ | ❌ |
| **VPVR + SMC + SuperTrend + TTM + WaveTrend** | ✅ 5 大经典全内置 | ⚠️ 最多挂 2 个指标 | ✅ | ⚠️ 极少严格因果 |
| **100% 因果零重绘保证** | ✅ 纯 TS 源码可审计 | ⚠️ 社区脚本质量参差 | ⚠️ 社区脚本质量参差 | ⚠️ 常含未来函数 |
| **因果 `15m → 45m` 自定义周期聚合** | ✅ 内置 | ❌ 仅付费会员 | ✅ | 需手写 |
| **上手部署耗时** | **30 秒（`npm run dev`）** | 即开即用 | 即开即用 | 15 分钟以上配环境 |
| **中英双语 + 绿涨/红涨一键切换** | ✅ 原生内置 | ✅ | ✅ | 极少支持 |

---

## 实盘画面：SMC 聪明钱结构 + WaveTrend 蓝波流

除了 4 格共振，随时一键切到 `单图` 深度拆解结构，自由组合任意叠加层与副图（切换指标**零重建画布、不重置缩放视角**）：

<div align="center">
  <img src="./docs/preview-smc-en.png" alt="ZenoChart Terminal 单图 15m 展示 SMC 订单块、FVG、BOS/CHoCH、VPVR 与 WaveTrend 蓝波流" width="100%" />
  <em>单图 15 分钟实拍：严格因果 SMC（BOS / CHoCH 结构突破、多空订单块 OB、未回补 FVG 缺口）+ 36 档 VPVR（POC / VAH / VAL）+ WaveTrend 蓝波资金流副图。</em>
</div>

---

## 5 大零重绘因果指标深度拆解

[`src/utils/tvPublicIndicators.ts`](./src/utils/tvPublicIndicators.ts) 与 [`src/utils/technicalIndicators.ts`](./src/utils/technicalIndicators.ts) 中全部算法均用 **零第三方依赖纯 TypeScript** 编写，严格遵守因果律（计算第 `i` 根 K 线时只读取 `0..i`，**绝不偷看未来、绝不事后改箭头**）：

| 指标名称 | 展示位置 | 核心数学实现与工程亮点 |
| :--- | :---: | :--- |
| **1. VPVR 可视区间筹码分布** | 主图 SVG 叠加 | 按当前可视区（`visibleFrom..visibleTo`）实时将成交量切分为 **36 档水平筹码峰**，随缩放拖拽即时重算 **POC 控制点** 与 **70% 价值区（VAH / VAL）**。 |
| **2. SMC 聪明钱结构** | 主图 SVG 叠加 | 严格滞后确认摆动高低点（`left=5, right=5` 满右侧 5 根收盘才落标，绝不重绘历史结构），自动绘制 **BOS / CHoCH**、未回补 **多空订单块（Order Block）** 与 **FVG 失衡缺口**。 |
| **3. SuperTrend 超级趋势 `(10, 3.0)`** | 主图 SVG 叠加 | Wilder ATR 动态阶梯追踪止损带，自动标出 `▲多 / ▼空` 翻转点与最新实时止损价签。 |
| **4. TTM Squeeze 变盘挤压** | 1:1 对齐副图 | 对比 **布林带 `(20, 2.0)`** 与 **肯特纳通道 `(20, 1.5)`** 识别低波蓄力点（红点挤压蓄力 / 绿点爆发释放），配 **OLS 线性回归** 四色动能柱。 |
| **5. WaveTrend（Cipher B 风格）** | 1:1 对齐副图 | 双蓝波震荡曲线（`WT1 / WT2`）+ 资金流色带 + 超买超卖区（`±53 / ±60`）与红绿拐点圆点。 |

> **同时内置 8 大基础指标与画线**：`EMA 三均线组`、`SMA 双均线`、`BOLL 布林带`、`VWAP`、`MACD`、`RSI(14)`、`KDJ(9,3,3)`、`ATR(14)`，以及一键水平支撑阻力画线（`水平线`）。

### 两项关键前端工程优化
1. **Ref 隔离跨屏光标同步（零闪烁、不卡拖拽）**：将跨屏悬停回调放入稳定 `useRef`，彻底踢出 Lightweight Charts 主创建 `useEffect` 依赖数组——鼠标在任意一格滑动时，其余 3 格以 60fps 投射虚线时间线，绝不销毁重建画布，缩放拖拽丝滑顺手。
2. **副图 1:1 逻辑坐标对齐**：副图 SVG 直接对齐 Lightweight Charts 未截断逻辑坐标区间（`rawFrom..rawTo`），避免在右侧留白区被错误拉伸，确保每根动能柱与上方 K 线**像素级垂直对齐**。

---

## 系统架构

```mermaid
flowchart LR
    subgraph Feeds["零成本公开行情源"]
        BN["币安公开行情接口<br/>7×24 加密 K 线 & 8秒跳价"]
        YF["可选本地 Yahoo 代理<br/>server/yahoo_proxy.py (美股)"]
    end

    subgraph DataLayer["src/services/marketFeed.ts"]
        DEDUP["并发请求去重<br/>+ 周期分级缓存"]
        AGG["严格因果 15m → 45m<br/>K 线聚合器"]
    end

    subgraph Engine["纯 TS 因果零重绘指标引擎"]
        TV["VPVR · SMC · SuperTrend<br/>TTM Squeeze · WaveTrend"]
        STD["EMA · SMA · BOLL · VWAP<br/>MACD · RSI · KDJ · ATR"]
    end

    subgraph UI["React + Lightweight Charts 多屏工作台"]
        GRID["2×2 / 1×2 / 2×1 / 1×1 网格<br/>同票多周期 vs 自由多标的"]
        SYNC["Ref 隔离 60fps<br/>跨屏时间线同步"]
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

## 30 秒快速启动

### 环境要求
- **Node.js 18+**
- **Python 3.9+** *（可选，纯标准库零依赖——仅在需要本地看美股时使用）*

### 1. 立即启动（币圈 7×24 行情零配置直连）
```bash
git clone https://github.com/2827173579/zenochart-terminal.git
cd zenochart-terminal
npm install
npm run dev
```

打开 **http://localhost:5178**，立刻进入 `BTC-USD` 四宫格（`1分 / 5分 / 15分 / 45分`）+ `VPVR + SuperTrend + TTM Squeeze` 实时看盘，**无需任何 API Key**。

### 2. 可选：开启美股实时/盘后行情（`QQQ`、`NVDA`、`TSLA`、`IBIT` 等）
新开一个终端窗口运行（无需 `pip install` 任何依赖）：
```bash
python server/yahoo_proxy.py
```

在顶部搜索框或任意窗格标题栏输入 `QQQ`、`NVDA`、`TSLA`、`AAPL`、`IBIT` 回车即可看盘。

---

## 二次开发指南（20 行接入自定义指标 / 数据源）

- **新增自定义指标**：在 [`src/utils/tvPublicIndicators.ts`](./src/utils/tvPublicIndicators.ts) 中新增纯函数（输入 `ChartV2Bar[]`，返回等长数组），再到 `TvPublicMainOverlay.tsx` 或 `SubIndicatorPane.tsx` 渲染并在 `IndicatorPopover.tsx` 加一个开关即可。
- **替换或接入你自己的数据源**：只需修改 [`src/services/marketFeed.ts`](./src/services/marketFeed.ts) 中的 `fetchBars(symbol, tf)` 返回标准 `ChartV2Bar[]`（`time / open / high / low / close / volume`），请求去重、`15m→45m` 聚合、5 大指标和跨屏同步全部自动生效（可无缝接 Polygon / Alpaca / IBKR / OKX / Bybit / 本地数据库）。

---

## 开源版 vs ZenoView 云端完整版

如果你不想自己本地部署，或者需要 **美股 24H 夜盘拼图、期权 Gamma 墙、撑压天梯与 AI 实盘问答**，欢迎直接免费使用云端完整版 **[zenoview.app](https://zenoview.app/?lang=zh)**：

<div align="center">
  <a href="https://zenoview.app/?lang=zh" target="_blank">
    <img src="./docs/cloud-preview-en.png" alt="ZenoView 云端版实拍：NVDA 日线信号 + 期权 Gamma 墙 + 撑压天梯 + 宏观脉冲栏" width="100%" />
  </a>
  <em>ZenoView 云端版（<a href="https://zenoview.app/?lang=zh">zenoview.app</a>）实拍：支持中英双语切换，内置期权 Gamma 墙、撑压天梯与猎杀区、宏观流动性脉冲与实盘 AI 问答。</em>
</div>

<br />

| 功能对比 | ZenoChart Terminal（开源版） | [**ZenoView 云端版 (`zenoview.app`)**](https://zenoview.app/?lang=zh) |
| :--- | :---: | :---: |
| 四宫格多屏（`2×2 / 1×2 / 2×1`）与跨屏光标同步 | ✅ 内置 | ✅ 内置 |
| 5 大零重绘指标（VPVR / SMC / SuperTrend / TTM / WaveTrend） | ✅ 内置 | ✅ 内置 |
| 币圈 7×24 实时行情（`BTC / ETH / SOL / ZEC` 等） | ✅ 零配置直连 | ✅ 零配置直连 |
| 美股 `1分–日K` 看盘 | ✅ 需启动本地代理 | ✅ 云端免部署 |
| **250+ 美股币安 24H 夜盘无缝拼 K 线** | — | ✅ 云端独家 |
| **美股期权 Gamma 墙（Call/Put 墙、PCR 与本周预期波动）** | — | ✅ 云端独家 |
| **自动撑压天梯、多空猎杀区与全市场紧度筛选器** | — | ✅ 云端独家 |
| **行业 RRG 轮动 + 宏观 VIX / 信用利差 / 防御因子护盾** | — | ✅ 云端独家 |
| **实盘数据 AI 自动画交易计划框 & AI 市场问答（支持 BYOK）** | — | ✅ 云端独家 |
| **沪深京 A 股（7,200+ 只，含 1 分钟）& 韩国芯片（SK海力士/三星 24H）** | — | ✅ 云端独家 |

---

## 路线图（Roadmap）

- [x] `1×1 / 1×2 / 2×1 / 2×2` 多屏切换 + 单格临时全屏（`Esc` 还原）
- [x] Ref 隔离 60fps 跨屏时间光标同步
- [x] 5 套严格因果零重绘经典指标（`VPVR / SMC / SuperTrend / TTM Squeeze / WaveTrend`）
- [x] 零配置币安公开 7×24 行情 + 因果 `15m → 45m` 聚合 + 可选零依赖本地美股代理
- [x] 中英双语切换、深浅色主题、绿涨红跌 / 红涨绿跌切换
- [ ] WebSocket 毫秒级实时推送适配（币安 / Bybit）
- [ ] 趋势线、斐波那契回撤与盈亏比计划框手动画图工具
- [ ] 本地 CSV / JSON 历史 K 线拖拽回放模式
- [ ] 面向 5 大零重绘指标的浏览器端快速回测器

---

## 常见问题（FAQ）

**Q：为什么选用 AGPL-3.0 而不是 MIT？**
AGPL-3.0 允许所有人免费学习、二次开发与个人本地部署；同时从法律层面防止他人把代码改个 Logo 套壳做成闭源收费网站却不回馈社区。

**Q：开源版会偷偷连你的私有服务器或上报数据吗？**
完全不会。加密货币行情由浏览器直连币安公开只读接口（`data-api.binance.vision`），美股行情仅走你本机的 `127.0.0.1:8799`（`server/yahoo_proxy.py`），无任何统计埋点、无登录墙。

---

## 参与贡献与开源协议

欢迎提 Issue、PR 或贡献更多严格因果零重绘技术指标！提交 PR 前请确保 `npm run build` 零报错且不含任何未来函数。

本项目采用 **GNU AGPL-3.0** 协议开源（详见 [LICENSE](./LICENSE)）。

*免责声明：本项目仅用于技术图表可视化与量化学习研究，不构成任何投资或交易建议。*
