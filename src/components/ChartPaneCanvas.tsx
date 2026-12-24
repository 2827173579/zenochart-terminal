import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ColorType,
  CrosshairMode,
  createChart,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type LogicalRange,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import type { ChartV2Bar, PriceColorScheme } from "../types/market";
import { getDecimalsForPrice } from "../services/marketFeed";
import {
  calcBOLL,
  calcEMA,
  calcSMA,
  calcVWAP,
  type IndicatorSettings,
} from "../utils/technicalIndicators";
import { SubIndicatorPane } from "./SubIndicatorPane";
import { TvPublicMainOverlay } from "./TvPublicMainOverlay";

interface ChartPaneCanvasProps {
  symbol: string;
  timeframeLabel: string;
  bars: ChartV2Bar[];
  livePrice: number | null;
  indicatorSettings: IndicatorSettings;
  theme: "dark" | "light";
  priceScheme: PriceColorScheme;
  compact: boolean;
  drawHLineMode: boolean;
  drawAvwapMode: boolean;
  clearLinesNonce: number;
  syncedTimeSec: number | null;
  onHoverBar: (bar: ChartV2Bar | null) => void;
}

function toChartTime(raw: string): Time {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw as Time;
  const iso = raw.includes("T") ? raw : raw.replace(" ", "T");
  const ms = Date.parse(iso.endsWith("Z") ? iso : `${iso}Z`);
  return Math.floor(ms / 1000) as UTCTimestamp;
}

function toEpochSec(raw: string): number | null {
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const ms = Date.parse(`${raw}T00:00:00Z`);
    return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
  }
  const iso = raw.includes("T") ? raw : raw.replace(" ", "T");
  const ms = Date.parse(iso.endsWith("Z") ? iso : `${iso}Z`);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}

function formatVol(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return "0";
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return v.toFixed(2);
}

interface NormalizedBarItem {
  bar: ChartV2Bar;
  t: Time;
  sec: number;
}

interface ViewportAnchor {
  pinnedLatest: boolean;
  span: number;
  rightPad: number;
  anchorSec: number;
  offsetFromAnchor: number;
}

function captureViewportAnchor(
  lr: LogicalRange | null,
  items: NormalizedBarItem[]
): ViewportAnchor | null {
  if (!lr || !Number.isFinite(lr.from) || !Number.isFinite(lr.to) || items.length === 0) {
    return null;
  }
  const lastIdx = items.length - 1;
  const span = Math.max(5, lr.to - lr.from);
  const pinnedLatest = lr.to >= lastIdx - 1.5;
  const rightPad = Math.max(0, lr.to - lastIdx);

  // Anchor on an in-bounds bar timestamp so sliding-window evictions keep exact history range
  const rawAnchorIdx = lr.from >= 0 ? Math.floor(lr.from) : Math.floor(lr.to);
  const anchorIdx = Math.max(0, Math.min(lastIdx, rawAnchorIdx));
  return {
    pinnedLatest,
    span,
    rightPad,
    anchorSec: items[anchorIdx].sec,
    offsetFromAnchor: lr.from - anchorIdx,
  };
}

function resolveViewportRange(
  anchor: ViewportAnchor,
  nextItems: NormalizedBarItem[]
): LogicalRange | null {
  if (nextItems.length === 0) return null;
  const lastIdx = nextItems.length - 1;
  if (anchor.pinnedLatest) {
    const to = lastIdx + anchor.rightPad;
    const from = to - anchor.span;
    return { from, to } as LogicalRange;
  }

  // Binary search first bar with sec >= anchor.anchorSec
  let lo = 0;
  let hi = lastIdx;
  let foundIdx = lastIdx;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (nextItems[mid].sec >= anchor.anchorSec) {
      foundIdx = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }

  const from = foundIdx + anchor.offsetFromAnchor;
  const to = from + anchor.span;
  return { from, to } as LogicalRange;
}

export function ChartPaneCanvas({
  symbol,
  timeframeLabel,
  bars,
  livePrice,
  indicatorSettings,
  theme,
  priceScheme,
  compact,
  drawHLineMode,
  drawAvwapMode,
  clearLinesNonce,
  syncedTimeSec,
  onHoverBar,
}: ChartPaneCanvasProps) {
  const mainElRef = useRef<HTMLDivElement>(null);
  const volElRef = useRef<HTMLDivElement>(null);
  const mainChartRef = useRef<IChartApi | null>(null);
  const volChartRef = useRef<IChartApi | null>(null);
  const candleRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const overlaySeriesRef = useRef<Array<ISeriesApi<"Line">>>([]);
  const avwapSeriesRef = useRef<Array<ISeriesApi<"Line">>>([]);
  const hLinesRef = useRef<IPriceLine[]>([]);
  const barByTimeRef = useRef<Map<string, ChartV2Bar>>(new Map());
  const prevNormalizedRef = useRef<NormalizedBarItem[]>([]);
  const hasInitRangeRef = useRef(false);
  const savedAnchorByKeyRef = useRef<{ key: string; anchor: ViewportAnchor } | null>(null);
  const syncProjectionRef = useRef<(() => void) | null>(null);
  const onHoverBarRef = useRef(onHoverBar);
  onHoverBarRef.current = onHoverBar;
  const drawHLineRef = useRef(drawHLineMode);
  drawHLineRef.current = drawHLineMode;
  const drawAvwapRef = useRef(drawAvwapMode);
  drawAvwapRef.current = drawAvwapMode;

  const [avwapAnchors, setAvwapAnchors] = useState<Array<{ sec: number; color: string }>>([]);
  const [hoveredBar, setHoveredBar] = useState<ChartV2Bar | null>(null);
  const [chartReadyRev, setChartReadyRev] = useState(0);
  const [projState, setProjState] = useState({
    from: 0,
    to: 0,
    plotW: 600,
    paneH: 260,
    rightAxisW: 66,
    rev: 0,
  });

  const normalized = useMemo<NormalizedBarItem[]>(() => {
    const seen = new Map<string, NormalizedBarItem>();
    for (const b of bars) {
      const t = toChartTime(b.time);
      const sec = toEpochSec(b.time) ?? 0;
      seen.set(String(t), { bar: b, t, sec });
    }
    return Array.from(seen.values()).sort((a, b) => a.sec - b.sec);
  }, [bars]);

  const rawBars = useMemo(() => normalized.map((x) => x.bar), [normalized]);
  const lastBar = rawBars.length > 0 ? rawBars[rawBars.length - 1] : null;
  const decimals = getDecimalsForPrice(livePrice ?? lastBar?.close);
  const decimalsRef = useRef(decimals);
  decimalsRef.current = decimals;

  const upColor = priceScheme === "red_up" ? "#EF4444" : "#10B981";
  const dnColor = priceScheme === "red_up" ? "#10B981" : "#EF4444";

  // 1. Chart instance lifecycle — NEVER depends on bar data (`normalized`) or `livePrice`
  //    so background polling reuses existing chart instances without resetting user zoom/pan.
  useEffect(() => {
    const mainEl = mainElRef.current;
    const volEl = volElRef.current;
    if (!mainEl || !volEl) return;

    const viewKey = `${symbol}::${timeframeLabel}`;
    const dark = theme === "dark";
    const bg = dark ? "#0D131F" : "#FFFFFF";
    const text = dark ? "#94A3B8" : "#475569";
    const grid = dark ? "rgba(30, 41, 59, 0.55)" : "rgba(226, 232, 240, 0.85)";
    const border = dark ? "#1E293B" : "#CBD5E1";
    const volH = compact ? 38 : 54;

    const mainChart = createChart(mainEl, {
      width: Math.max(200, mainEl.clientWidth || 400),
      height: Math.max(140, mainEl.clientHeight || 240),
      layout: {
        background: { type: ColorType.Solid, color: bg },
        textColor: text,
        fontSize: compact ? 10 : 11,
      },
      grid: {
        vertLines: { color: grid },
        horzLines: { color: grid },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: {
        borderColor: border,
        scaleMargins: { top: 0.08, bottom: 0.06 },
      },
      timeScale: {
        borderColor: border,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 6,
        barSpacing: compact ? 6 : 8,
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: true },
      handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: true },
    });

    const volChart = createChart(volEl, {
      width: Math.max(200, volEl.clientWidth || 400),
      height: volH,
      layout: {
        background: { type: ColorType.Solid, color: bg },
        textColor: text,
        fontSize: 10,
      },
      grid: {
        vertLines: { color: grid },
        horzLines: { visible: false },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: {
        borderColor: border,
        scaleMargins: { top: 0.15, bottom: 0.02 },
      },
      timeScale: {
        visible: false,
        borderColor: border,
        rightOffset: 6,
      },
      handleScroll: false,
      handleScale: false,
    });

    const initDecimals = decimalsRef.current;
    const candles = mainChart.addCandlestickSeries({
      upColor,
      downColor: dnColor,
      borderUpColor: upColor,
      borderDownColor: dnColor,
      wickUpColor: upColor,
      wickDownColor: dnColor,
      priceFormat: {
        type: "price",
        precision: initDecimals,
        minMove: Number((1 / Math.pow(10, initDecimals)).toFixed(initDecimals)),
      },
    });

    const volSeries = volChart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceLineVisible: false,
      lastValueVisible: false,
    });

    mainChartRef.current = mainChart;
    volChartRef.current = volChart;
    candleRef.current = candles;
    volSeriesRef.current = volSeries;
    hLinesRef.current = [];
    hasInitRangeRef.current = false;
    prevNormalizedRef.current = [];

    // Sync visible range & project overlays via RAF
    let rafId = 0;
    let disposed = false;
    const syncProjection = () => {
      if (disposed) return;
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        if (disposed || !mainElRef.current) return;
        try {
          const lr = mainChart.timeScale().getVisibleLogicalRange();
          const rightW = Math.max(54, Math.round(mainChart.priceScale("right").width() || 66));
          const fullW = mainElRef.current.clientWidth || 400;
          const paneH = mainElRef.current.clientHeight || 240;
          const fallbackTo = Math.max(0, prevNormalizedRef.current.length - 1);
          setProjState((prev) => ({
            from: lr ? lr.from : 0,
            to: lr ? lr.to : fallbackTo,
            plotW: Math.max(120, fullW - rightW),
            paneH,
            rightAxisW: rightW,
            rev: prev.rev + 1,
          }));
        } catch {
          // ignore if disposed
        }
      });
    };
    syncProjectionRef.current = syncProjection;

    const onRangeChange = (lr: LogicalRange | null) => {
      if (disposed || !lr) return;
      try {
        volChart.timeScale().setVisibleLogicalRange(lr);
      } catch {
        // ignore
      }
      syncProjection();
    };
    mainChart.timeScale().subscribeVisibleLogicalRangeChange(onRangeChange);

    // Crosshair hover sync (reads latest lookup ref without recreating chart)
    mainChart.subscribeCrosshairMove((param) => {
      if (disposed) return;
      if (!param.time) {
        setHoveredBar(null);
        onHoverBarRef.current(null);
        return;
      }
      const b = barByTimeRef.current.get(String(param.time)) ?? null;
      setHoveredBar(b);
      onHoverBarRef.current(b);
    });

    // Click to place quick horizontal price line or Anchored VWAP
    mainChart.subscribeClick((param) => {
      if (disposed || !param.point) return;

      if (drawAvwapRef.current) {
        const items = prevNormalizedRef.current;
        if (!items.length) return;
        let anchorItem: NormalizedBarItem | undefined;
        if (param.time !== undefined && param.time !== null) {
          const key = String(param.time);
          anchorItem = items.find((x) => String(x.t) === key);
        }
        if (!anchorItem && typeof param.logical === "number" && Number.isFinite(param.logical)) {
          const idx = Math.max(0, Math.min(items.length - 1, Math.round(param.logical)));
          anchorItem = items[idx];
        }
        if (!anchorItem) return;
        const sec = anchorItem.sec;
        const palette = ["#E879F9", "#38BDF8", "#F59E0B", "#34D399"];
        setAvwapAnchors((prev) => {
          if (prev.some((a) => a.sec === sec)) return prev;
          return [...prev, { sec, color: palette[prev.length % palette.length] }];
        });
        return;
      }

      if (!drawHLineRef.current) return;
      const px = candles.coordinateToPrice(param.point.y);
      if (px === null || !Number.isFinite(px) || px <= 0) return;
      const dec = decimalsRef.current;
      const pl = candles.createPriceLine({
        price: Number(px.toFixed(dec)),
        color: "#38BDF8",
        lineWidth: 1,
        lineStyle: 2,
        axisLabelVisible: true,
        title: "H-Line",
      });
      hLinesRef.current.push(pl);
    });

    const syncSize = () => {
      if (disposed || !mainElRef.current || !volElRef.current) return;
      try {
        const w = Math.max(200, mainElRef.current.clientWidth);
        const h = Math.max(140, mainElRef.current.clientHeight);
        mainChart.applyOptions({ width: w, height: h });
        volChart.applyOptions({ width: Math.max(200, volElRef.current.clientWidth), height: volH });
        syncProjection();
      } catch {
        // ignore
      }
    };
    const ro = new ResizeObserver(syncSize);
    ro.observe(mainEl);
    const t1 = window.setTimeout(syncSize, 60);
    setChartReadyRev((v) => v + 1);

    return () => {
      // Preserve viewport anchor if re-mounting for same symbol+timeframe (e.g. theme/layout toggle)
      try {
        const lr = mainChart.timeScale().getVisibleLogicalRange();
        const anchor = captureViewportAnchor(lr, prevNormalizedRef.current);
        if (anchor) {
          savedAnchorByKeyRef.current = { key: viewKey, anchor };
        }
      } catch {
        // ignore
      }
      disposed = true;
      window.clearTimeout(t1);
      if (rafId) window.cancelAnimationFrame(rafId);
      ro.disconnect();
      syncProjectionRef.current = null;
      overlaySeriesRef.current = [];
      avwapSeriesRef.current = [];
      hLinesRef.current = [];
      candleRef.current = null;
      volSeriesRef.current = null;
      volChartRef.current = null;
      mainChartRef.current = null;
      mainChart.remove();
      volChart.remove();
    };
  }, [symbol, timeframeLabel, theme, priceScheme, compact, upColor, dnColor]);

  // 2. Data update in place — preserves user's historical scroll & zoom across polls
  useEffect(() => {
    const mainChart = mainChartRef.current;
    const volChart = volChartRef.current;
    const candles = candleRef.current;
    const volSeries = volSeriesRef.current;
    if (!mainChart || !volChart || !candles || !volSeries || normalized.length === 0) return;

    const viewKey = `${symbol}::${timeframeLabel}`;
    const prevItems = prevNormalizedRef.current;

    // Capture current viewport BEFORE replacing series data
    let viewportAnchor: ViewportAnchor | null = null;
    if (hasInitRangeRef.current && prevItems.length > 0) {
      try {
        const currentLr = mainChart.timeScale().getVisibleLogicalRange();
        viewportAnchor = captureViewportAnchor(currentLr, prevItems);
      } catch {
        // ignore
      }
    } else if (savedAnchorByKeyRef.current?.key === viewKey) {
      viewportAnchor = savedAnchorByKeyRef.current.anchor;
    }

    const isIntraday = normalized.some((x) => !/^\d{4}-\d{2}-\d{2}$/.test(x.bar.time));
    mainChart.timeScale().applyOptions({ timeVisible: isIntraday });
    candles.applyOptions({
      priceFormat: {
        type: "price",
        precision: decimals,
        minMove: Number((1 / Math.pow(10, decimals)).toFixed(decimals)),
      },
    });

    candles.setData(
      normalized.map(({ bar, t }) => ({
        time: t,
        open: bar.open,
        high: bar.high,
        low: bar.low,
        close: bar.close,
      }))
    );

    volSeries.setData(
      normalized.map(({ bar, t }) => ({
        time: t,
        value: bar.volume,
        color:
          bar.close >= bar.open
            ? priceScheme === "red_up"
              ? "rgba(239, 68, 68, 0.42)"
              : "rgba(16, 185, 129, 0.42)"
            : priceScheme === "red_up"
            ? "rgba(16, 185, 129, 0.42)"
            : "rgba(239, 68, 68, 0.42)",
      }))
    );

    const nextLookup = new Map<string, ChartV2Bar>();
    for (const item of normalized) nextLookup.set(String(item.t), item.bar);
    barByTimeRef.current = nextLookup;
    prevNormalizedRef.current = normalized;

    // Restore historical/custom viewport or apply initial default zoom
    let targetRange: LogicalRange | null = null;
    if (viewportAnchor) {
      targetRange = resolveViewportRange(viewportAnchor, normalized);
    }

    if (targetRange) {
      try {
        mainChart.timeScale().setVisibleLogicalRange(targetRange);
        volChart.timeScale().setVisibleLogicalRange(targetRange);
      } catch {
        // ignore
      }
    } else {
      const visibleBars = compact ? 75 : 115;
      if (normalized.length > visibleBars) {
        const initRange = {
          from: normalized.length - visibleBars,
          to: normalized.length + 4,
        } as LogicalRange;
        mainChart.timeScale().setVisibleLogicalRange(initRange);
        volChart.timeScale().setVisibleLogicalRange(initRange);
      } else {
        mainChart.timeScale().fitContent();
        const fitted = mainChart.timeScale().getVisibleLogicalRange();
        if (fitted) {
          try {
            volChart.timeScale().setVisibleLogicalRange(fitted);
          } catch {
            // ignore
          }
        }
      }
    }

    hasInitRangeRef.current = true;
    savedAnchorByKeyRef.current = null;
    syncProjectionRef.current?.();
  }, [symbol, timeframeLabel, normalized, priceScheme, compact, decimals, chartReadyRev]);

  // Reset Anchored VWAPs when switching symbol
  useEffect(() => {
    setAvwapAnchors([]);
  }, [symbol]);

  // Clear horizontal lines & Anchored VWAPs when requested
  useEffect(() => {
    const candles = candleRef.current;
    if (clearLinesNonce === 0) return;
    if (candles) {
      for (const pl of hLinesRef.current) {
        try {
          candles.removePriceLine(pl);
        } catch {
          // ignore
        }
      }
    }
    hLinesRef.current = [];
    setAvwapAnchors([]);
  }, [clearLinesNonce]);

  // Mount causal Anchored VWAP (AVWAP) curves from each user-pinned candle
  useEffect(() => {
    const chart = mainChartRef.current;
    if (!chart) return;
    for (const s of avwapSeriesRef.current) {
      try {
        chart.removeSeries(s);
      } catch {
        // ignore
      }
    }
    avwapSeriesRef.current = [];
    if (!normalized.length || !avwapAnchors.length) return;

    for (const anchor of avwapAnchors) {
      let startIdx = -1;
      for (let i = 0; i < normalized.length; i += 1) {
        if (normalized[i].sec >= anchor.sec) {
          startIdx = i;
          break;
        }
      }
      if (startIdx < 0) continue;

      let cumPV = 0;
      let cumV = 0;
      const pts: Array<{ time: Time; value: number }> = [];
      for (let i = startIdx; i < normalized.length; i += 1) {
        const b = normalized[i].bar;
        const tp = (b.high + b.low + b.close) / 3;
        const vol = b.volume > 0 ? b.volume : 1;
        cumPV += tp * vol;
        cumV += vol;
        if (cumV > 0 && Number.isFinite(cumPV / cumV)) {
          pts.push({ time: normalized[i].t, value: cumPV / cumV });
        }
      }
      if (!pts.length) continue;

      try {
        const ls = chart.addLineSeries({
          color: anchor.color,
          lineWidth: 2,
          lineStyle: 0,
          priceLineVisible: false,
          lastValueVisible: true,
          title: "AVWAP",
          crosshairMarkerVisible: true,
          autoscaleInfoProvider: () => null,
        });
        ls.setData(pts);
        ls.setMarkers([
          {
            time: normalized[startIdx].t,
            position: "belowBar",
            color: anchor.color,
            shape: "circle",
            text: "AVWAP",
          },
        ]);
        avwapSeriesRef.current.push(ls);
      } catch {
        // ignore
      }
    }
  }, [avwapAnchors, normalized, chartReadyRev]);

  // Mount EMA / SMA / BOLL / VWAP without recreating chart
  useEffect(() => {
    const chart = mainChartRef.current;
    if (!chart) return;
    for (const s of overlaySeriesRef.current) {
      try {
        chart.removeSeries(s);
      } catch {
        // ignore
      }
    }
    overlaySeriesRef.current = [];
    if (!normalized.length) return;

    const closes = rawBars.map((b) => b.close);
    const mountLine = (vals: Array<number | null>, color: string, lineStyle = 0, lineWidth: 1 | 2 = 1) => {
      const pts: Array<{ time: Time; value: number }> = [];
      for (let i = 0; i < normalized.length; i += 1) {
        const v = vals[i];
        if (v !== null && Number.isFinite(v) && v > 0) {
          pts.push({ time: normalized[i].t, value: v });
        }
      }
      if (!pts.length) return;
      try {
        const ls = chart.addLineSeries({
          color,
          lineWidth,
          lineStyle,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
          autoscaleInfoProvider: () => null,
        });
        ls.setData(pts);
        overlaySeriesRef.current.push(ls);
      } catch {
        // ignore
      }
    };

    if (indicatorSettings.ema) {
      const cols = ["#F59E0B", "#06B6D4", "#A855F7"];
      indicatorSettings.emaPeriods.forEach((p, idx) => mountLine(calcEMA(closes, p), cols[idx % cols.length]));
    }
    if (indicatorSettings.sma) {
      const cols = ["#EC4899", "#14B8A6"];
      indicatorSettings.smaPeriods.forEach((p, idx) => mountLine(calcSMA(closes, p), cols[idx % cols.length], 2));
    }
    if (indicatorSettings.boll) {
      const b = calcBOLL(closes, indicatorSettings.bollPeriod, indicatorSettings.bollMult);
      mountLine(b.upper, "rgba(56, 189, 248, 0.72)", 2);
      mountLine(b.mid, "rgba(251, 191, 36, 0.75)", 0);
      mountLine(b.lower, "rgba(56, 189, 248, 0.72)", 2);
    }
    if (indicatorSettings.vwap) {
      mountLine(calcVWAP(rawBars), "#E879F9", 0, 2);
    }
  }, [indicatorSettings, normalized, rawBars, chartReadyRev]);

  // Smooth live tick update on last candle
  useEffect(() => {
    const series = candleRef.current;
    const last = normalized[normalized.length - 1];
    if (!series || !last || typeof livePrice !== "number" || !Number.isFinite(livePrice) || livePrice <= 0) {
      return;
    }
    if (last.bar.close > 0 && Math.abs(livePrice - last.bar.close) / last.bar.close > 0.08) return;
    try {
      series.update({
        time: last.t,
        open: last.bar.open,
        high: Math.max(last.bar.high, livePrice),
        low: Math.min(last.bar.low, livePrice),
        close: livePrice,
      });
    } catch {
      // ignore
    }
  }, [livePrice, normalized]);

  const projectX = useCallback(
    (idx: number): number | null => {
      const mc = mainChartRef.current;
      if (!mc || idx < 0 || idx >= normalized.length) return null;
      try {
        const c = mc.timeScale().logicalToCoordinate(idx as never);
        return c !== null && Number.isFinite(c) ? c : null;
      } catch {
        return null;
      }
    },
    [normalized, projState.rev]
  );

  const projectY = useCallback(
    (price: number): number | null => {
      const cs = candleRef.current;
      if (!cs || !Number.isFinite(price)) return null;
      try {
        const y = cs.priceToCoordinate(price);
        return y !== null && Number.isFinite(y) ? y : null;
      } catch {
        return null;
      }
    },
    [projState.rev]
  );

  // Cross-pane synced vertical line X coordinate
  const syncedLineX = useMemo(() => {
    if (syncedTimeSec === null || normalized.length === 0) return null;
    let bestIdx = -1;
    for (let i = normalized.length - 1; i >= 0; i -= 1) {
      if (normalized[i].sec <= syncedTimeSec) {
        bestIdx = i;
        break;
      }
    }
    if (bestIdx < 0) return null;
    const x = projectX(bestIdx);
    if (x === null || x < 0 || x > projState.plotW) return null;
    return x;
  }, [syncedTimeSec, normalized, projectX, projState.plotW]);

  const legend = hoveredBar ?? lastBar;
  const legendChg =
    legend && legend.open > 0 ? ((legend.close - legend.open) / legend.open) * 100 : 0;
  const chgColor =
    legendChg >= 0
      ? priceScheme === "red_up"
        ? "text-rose-400"
        : "text-emerald-400"
      : priceScheme === "red_up"
      ? "text-emerald-400"
      : "text-rose-400";

  const showPublicMain = Boolean(
    indicatorSettings.vpvr || indicatorSettings.smc || indicatorSettings.supertrend
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col relative select-none">
      {/* Main Candle Plot + SVG Overlays */}
      <div className="relative flex-1 min-h-0 overflow-hidden">
        <div ref={mainElRef} className="w-full h-full" />

        {/* Subtle Watermark */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.045] font-mono font-black tracking-tight text-3xl sm:text-5xl text-[var(--text-primary)]">
          {symbol} · {timeframeLabel}
        </div>

        {/* OHLCV Compact Legend */}
        {legend && (
          <div className="pointer-events-none absolute top-1.5 left-2 z-20 flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1.5 py-0.5 rounded bg-[var(--bg-surface)]/80 backdrop-blur-[2px] text-[10px] font-mono tabular-nums text-[var(--text-secondary)]">
            <span className="text-[var(--text-muted)]">{legend.time}</span>
            <span>
              O <b className="text-[var(--text-primary)]">{legend.open.toFixed(decimals)}</b>
            </span>
            <span>
              H <b className="text-[var(--text-primary)]">{legend.high.toFixed(decimals)}</b>
            </span>
            <span>
              L <b className="text-[var(--text-primary)]">{legend.low.toFixed(decimals)}</b>
            </span>
            <span>
              C <b className="text-[var(--text-primary)]">{legend.close.toFixed(decimals)}</b>
            </span>
            <span className={`font-semibold ${chgColor}`}>
              {legendChg >= 0 ? "+" : ""}
              {legendChg.toFixed(2)}%
            </span>
            <span className="text-[var(--text-muted)]">Vol {formatVol(legend.volume)}</span>
          </div>
        )}

        {/* Public Causal Main Overlays: VPVR / SMC / SuperTrend */}
        {showPublicMain && rawBars.length > 0 && (
          <TvPublicMainOverlay
            bars={rawBars}
            showVpvr={indicatorSettings.vpvr}
            showSmc={indicatorSettings.smc}
            showSuperTrend={indicatorSettings.supertrend}
            visibleFrom={projState.from}
            visibleTo={projState.to}
            plotWidth={projState.plotW}
            paneHeight={projState.paneH}
            decimals={decimals}
            currencyPrefix="$"
            projectX={projectX}
            projectY={projectY}
            theme={theme}
          />
        )}

        {/* Synced Crosshair Vertical Line from Sibling Pane */}
        {syncedLineX !== null && (
          <div
            className="pointer-events-none absolute top-0 bottom-0 z-30 border-l border-dashed border-sky-400/80"
            style={{ left: `${syncedLineX}px` }}
          />
        )}
      </div>

      {/* Aligned Volume Strip */}
      <div className="border-t border-[var(--border-subtle)] shrink-0 relative">
        <div ref={volElRef} className="w-full" />
      </div>

      {/* Optional 1:1 Aligned Sub-Indicator Pane (TTM Squeeze / WaveTrend / MACD / RSI / KDJ / ATR) */}
      {indicatorSettings.subPane !== "none" && rawBars.length > 0 && (
        <SubIndicatorPane
          mode={indicatorSettings.subPane}
          bars={rawBars}
          visibleFrom={projState.from}
          visibleTo={projState.to}
          rightOffsetPx={projState.rightAxisW}
          theme={theme}
        />
      )}
    </div>
  );
}
