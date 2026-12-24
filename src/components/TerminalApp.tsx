import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Anchor,
  Cloud,
  Columns2,
  Crosshair,
  ExternalLink,
  Globe,
  Grid2x2,
  Link2,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  RefreshCw,
  Rows2,
  Search,
  Square,
  Sun,
  Trash2,
  Unlink2,
} from "lucide-react";
import type {
  ChartTimeframe,
  ChartV2Bar,
  LiveTickerQuote,
  MultiLayoutMode,
  PriceColorScheme,
  UiLang,
} from "../types/market";
import {
  fetchBars,
  fetchLiveTickQuote,
  getDecimalsForPrice,
  isCryptoPair,
  normalizeSymbolInput,
} from "../services/marketFeed";
import {
  DEFAULT_INDICATOR_SETTINGS,
  loadIndicatorSettings,
  saveIndicatorSettings,
  type IndicatorSettings,
} from "../utils/technicalIndicators";
import { ChartPaneCanvas } from "./ChartPaneCanvas";
import { IndicatorPopover } from "./IndicatorPopover";

interface PaneSlot {
  symbol: string;
  tf: ChartTimeframe;
}

interface StoredTerminalState {
  layout: MultiLayoutMode;
  syncSymbol: boolean;
  syncCrosshair: boolean;
  sharedSymbol: string;
  panes: [PaneSlot, PaneSlot, PaneSlot, PaneSlot];
  theme: "dark" | "light";
  priceScheme: PriceColorScheme;
  lang: UiLang;
}

const STORAGE_KEY = "zenochart_terminal_state_v1";

const DEFAULT_SYNC_PANES: [PaneSlot, PaneSlot, PaneSlot, PaneSlot] = [
  { symbol: "BTC-USD", tf: "1m" },
  { symbol: "BTC-USD", tf: "5m" },
  { symbol: "BTC-USD", tf: "15m" },
  { symbol: "BTC-USD", tf: "45m" },
];

const FREE_MULTI_PRESET: [PaneSlot, PaneSlot, PaneSlot, PaneSlot] = [
  { symbol: "BTC-USD", tf: "15m" },
  { symbol: "ETH-USD", tf: "15m" },
  { symbol: "SOL-USD", tf: "15m" },
  { symbol: "ZEC-USD", tf: "15m" },
];

const QUICK_TICKERS = ["BTC-USD", "ETH-USD", "SOL-USD", "ZEC-USD", "BNB-USD", "QQQ", "NVDA", "TSLA"];

const TF_LIST: ReadonlyArray<{ id: ChartTimeframe; zh: string; en: string }> = [
  { id: "1d", zh: "日K", en: "1D" },
  { id: "4h", zh: "4H", en: "4H" },
  { id: "1h", zh: "1H", en: "1H" },
  { id: "45m", zh: "45分", en: "45m" },
  { id: "15m", zh: "15分", en: "15m" },
  { id: "5m", zh: "5分", en: "5m" },
  { id: "1m", zh: "1分", en: "1m" },
];

function loadInitialIndicators(): IndicatorSettings {
  try {
    const raw = localStorage.getItem("zenochart_indicators_v1");
    if (!raw) {
      // Showcase defaults on first visit: SuperTrend + VPVR + TTM Squeeze
      return {
        ...DEFAULT_INDICATOR_SETTINGS,
        vpvr: true,
        supertrend: true,
        subPane: "ttm_squeeze",
      };
    }
  } catch {
    // ignore
  }
  return loadIndicatorSettings();
}

function loadInitialState(): StoredTerminalState {
  const def: StoredTerminalState = {
    layout: "2x2",
    syncSymbol: true,
    syncCrosshair: true,
    sharedSymbol: "BTC-USD",
    panes: DEFAULT_SYNC_PANES,
    theme: "dark",
    priceScheme: "green_up",
    lang: "zh",
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return def;
    const p = JSON.parse(raw) as Partial<StoredTerminalState>;
    return {
      layout: p.layout === "1x1" || p.layout === "1x2" || p.layout === "2x1" || p.layout === "2x2" ? p.layout : "2x2",
      syncSymbol: typeof p.syncSymbol === "boolean" ? p.syncSymbol : true,
      syncCrosshair: typeof p.syncCrosshair === "boolean" ? p.syncCrosshair : true,
      sharedSymbol: typeof p.sharedSymbol === "string" && p.sharedSymbol ? normalizeSymbolInput(p.sharedSymbol) : "BTC-USD",
      panes:
        Array.isArray(p.panes) && p.panes.length === 4
          ? (p.panes as [PaneSlot, PaneSlot, PaneSlot, PaneSlot])
          : DEFAULT_SYNC_PANES,
      theme: p.theme === "light" ? "light" : "dark",
      priceScheme: p.priceScheme === "red_up" ? "red_up" : "green_up",
      lang: p.lang === "en" ? "en" : "zh",
    };
  } catch {
    return def;
  }
}

function parseEpochSec(rawTime: string): number | null {
  if (!rawTime) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(rawTime)) {
    const ms = Date.parse(`${rawTime}T00:00:00Z`);
    return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
  }
  const iso = rawTime.includes("T") ? rawTime : rawTime.replace(" ", "T");
  const ms = Date.parse(iso.endsWith("Z") ? iso : `${iso}Z`);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}

interface ChartPaneCardProps {
  paneIndex: number;
  symbol: string;
  timeframe: ChartTimeframe;
  isActive: boolean;
  isMaximized: boolean;
  compact: boolean;
  indicatorSettings: IndicatorSettings;
  liveQuote: LiveTickerQuote | null;
  theme: "dark" | "light";
  priceScheme: PriceColorScheme;
  lang: UiLang;
  drawHLineMode: boolean;
  drawAvwapMode: boolean;
  clearLinesNonce: number;
  syncedTimeSec: number | null;
  onFocus: () => void;
  onHoverTimeSec: (paneIdx: number, sec: number | null) => void;
  onChangeSymbol: (nextSym: string) => void;
  onChangeTf: (nextTf: ChartTimeframe) => void;
  onToggleMaximize: () => void;
}

function ChartPaneCard({
  paneIndex,
  symbol,
  timeframe,
  isActive,
  isMaximized,
  compact,
  indicatorSettings,
  liveQuote,
  theme,
  priceScheme,
  lang,
  drawHLineMode,
  drawAvwapMode,
  clearLinesNonce,
  syncedTimeSec,
  onFocus,
  onHoverTimeSec,
  onChangeSymbol,
  onChangeTf,
  onToggleMaximize,
}: ChartPaneCardProps) {
  const zh = lang === "zh";
  const currentKey = `${symbol}::${timeframe}`;
  const [barsState, setBarsState] = useState<{ key: string; bars: ChartV2Bar[] }>({
    key: "",
    bars: [],
  });
  const bars = barsState.key === currentKey ? barsState.bars : [];
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [editingSym, setEditingSym] = useState(false);
  const [draftSym, setDraftSym] = useState(symbol);
  const symInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftSym(symbol);
  }, [symbol]);

  useEffect(() => {
    if (editingSym) {
      symInputRef.current?.focus();
      symInputRef.current?.select();
    }
  }, [editingSym]);

  // Fetch bars + keep live auto-polling active for intraday timeframes
  useEffect(() => {
    let alive = true;
    const isManual = reloadNonce > 0;
    const fetchKey = `${symbol}::${timeframe}`;

    const load = async (force = false, silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const nextBars = await fetchBars(symbol, timeframe, force);
        if (!alive) return;
        setBarsState((prev) => {
          const prevBars = prev.key === fetchKey ? prev.bars : [];
          const pLast = prevBars[prevBars.length - 1];
          const nLast = nextBars[nextBars.length - 1];
          if (
            prev.key === fetchKey &&
            prevBars.length === nextBars.length &&
            pLast &&
            nLast &&
            pLast.time === nLast.time &&
            pLast.close === nLast.close &&
            pLast.high === nLast.high &&
            pLast.low === nLast.low &&
            pLast.volume === nLast.volume
          ) {
            return prev;
          }
          return { key: fetchKey, bars: nextBars };
        });
        setError(null);
      } catch (err) {
        if (!alive) return;
        if (!silent) {
          setError(err instanceof Error ? err.message : "Failed to fetch bars");
        }
      } finally {
        if (alive && !silent) setLoading(false);
      }
    };

    void load(isManual, false);

    const pollMs =
      timeframe === "1m"
        ? 10_000
        : timeframe === "5m"
        ? 15_000
        : timeframe === "15m" || timeframe === "45m"
        ? 30_000
        : 60_000;
    const timer = window.setInterval(() => {
      if (alive && document.visibilityState === "visible") {
        void load(false, true);
      }
    }, pollMs);

    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [symbol, timeframe, reloadNonce]);

  const handleHoverBar = useCallback(
    (bar: ChartV2Bar | null) => {
      onHoverTimeSec(paneIndex, bar ? parseEpochSec(bar.time) : null);
    },
    [onHoverTimeSec, paneIndex]
  );

  const commitSymbol = (e?: React.FormEvent) => {
    e?.preventDefault();
    setEditingSym(false);
    const norm = normalizeSymbolInput(draftSym);
    if (norm && norm !== symbol) onChangeSymbol(norm);
    else setDraftSym(symbol);
  };

  const lastBar = bars.length > 0 ? bars[bars.length - 1] : null;
  const displayPrice = liveQuote?.price ?? lastBar?.close ?? null;
  const displayChg = liveQuote?.changePct ?? null;
  const decimals = getDecimalsForPrice(displayPrice);
  const tfMeta = TF_LIST.find((t) => t.id === timeframe);
  const tfLabel = tfMeta ? (zh ? tfMeta.zh : tfMeta.en) : timeframe;

  const isUp = (displayChg ?? 0) >= 0;
  const chgCls =
    priceScheme === "red_up"
      ? isUp
        ? "text-rose-400"
        : "text-emerald-400"
      : isUp
      ? "text-emerald-400"
      : "text-rose-400";

  return (
    <div
      onMouseDown={onFocus}
      className={`flex flex-col min-w-0 min-h-0 rounded-lg border overflow-hidden bg-[var(--bg-surface)] transition-colors ${
        isActive
          ? "border-sky-500/65 shadow-[0_0_0_1px_rgba(14,165,233,0.22)]"
          : "border-[var(--border-default)]"
      }`}
    >
      {/* Pane Header */}
      <div className="px-2 py-1 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/65 flex items-center justify-between gap-1.5 shrink-0 min-h-[30px]">
        <div className="flex items-center gap-1.5 min-w-0">
          {editingSym ? (
            <form onSubmit={commitSymbol}>
              <input
                ref={symInputRef}
                value={draftSym}
                onChange={(e) => setDraftSym(e.target.value)}
                onBlur={() => commitSymbol()}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setDraftSym(symbol);
                    setEditingSym(false);
                  }
                }}
                className="w-24 px-1.5 py-0.5 rounded border border-sky-500 bg-[var(--bg-surface)] text-[11px] font-mono font-bold uppercase focus:outline-none"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setEditingSym(true)}
              className="px-1.5 py-0.5 rounded hover:bg-[var(--bg-surface)] text-xs font-mono font-extrabold text-[var(--text-primary)] shrink-0"
              title={zh ? "点击输入代码（如 BTC-USD / ETH-USD / QQQ）" : "Click to edit ticker"}
            >
              {symbol}
            </button>
          )}

          {displayPrice !== null && (
            <span className="text-[11px] font-mono font-semibold tabular-nums text-[var(--text-primary)] shrink-0">
              ${displayPrice.toFixed(decimals)}
            </span>
          )}
          {displayChg !== null && (
            <span className={`text-[10px] font-mono font-semibold tabular-nums shrink-0 ${chgCls}`}>
              {displayChg >= 0 ? "+" : ""}
              {displayChg.toFixed(2)}%
            </span>
          )}
          <span className="hidden xl:inline px-1 rounded bg-sky-500/12 text-sky-400 text-[9px] font-mono shrink-0">
            {isCryptoPair(symbol) ? "24H" : "US"}
          </span>
        </div>

        {/* Timeframe Selector + Actions */}
        <div className="flex items-center gap-1 shrink-0">
          <div className="inline-flex items-center rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-0.5">
            {TF_LIST.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeTf(opt.id)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold transition-colors ${
                  timeframe === opt.id
                    ? "bg-sky-500 text-slate-950"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {zh ? opt.zh : opt.en}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            title={zh ? "强制刷新本格行情" : "Force refresh pane"}
            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin text-sky-400" : ""}`} />
          </button>

          <button
            type="button"
            onClick={onToggleMaximize}
            title={isMaximized ? (zh ? "还原多屏 (Esc)" : "Restore grid (Esc)") : zh ? "放大此格" : "Maximize pane"}
            className={`p-1 rounded transition-colors ${
              isMaximized
                ? "text-sky-400 bg-sky-500/15"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
            }`}
          >
            {isMaximized ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="relative flex-1 min-h-0 flex flex-col">
        {loading && bars.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
            <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
            <span>
              {zh ? `正在加载 ${symbol} · ${tfLabel}...` : `Loading ${symbol} · ${tfLabel}...`}
            </span>
          </div>
        ) : error && bars.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-2 p-4 text-center text-xs text-rose-400 max-w-md mx-auto">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="px-2.5 py-1 rounded-md border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-[11px] font-semibold"
            >
              {zh ? "重试" : "Retry"}
            </button>
          </div>
        ) : (
          <ChartPaneCanvas
            symbol={symbol}
            timeframeLabel={tfLabel}
            bars={bars}
            livePrice={displayPrice}
            indicatorSettings={indicatorSettings}
            theme={theme}
            priceScheme={priceScheme}
            compact={compact}
            drawHLineMode={drawHLineMode}
            drawAvwapMode={drawAvwapMode}
            clearLinesNonce={clearLinesNonce}
            syncedTimeSec={syncedTimeSec}
            onHoverBar={handleHoverBar}
          />
        )}
      </div>
    </div>
  );
}

export function TerminalApp() {
  const [state, setState] = useState<StoredTerminalState>(loadInitialState);
  const [indicatorSettings, setIndicatorSettings] = useState<IndicatorSettings>(loadInitialIndicators);
  const [activePaneIdx, setActivePaneIdx] = useState(0);
  const [maximizedIdx, setMaximizedIdx] = useState<number | null>(null);
  const [hoverSync, setHoverSync] = useState<{ paneIdx: number; sec: number } | null>(null);
  const [liveQuotes, setLiveQuotes] = useState<Record<string, LiveTickerQuote>>({});
  const [searchDraft, setSearchDraft] = useState("");
  const [drawHLineMode, setDrawHLineMode] = useState(false);
  const [drawAvwapMode, setDrawAvwapMode] = useState(false);
  const [clearLinesNonce, setClearLinesNonce] = useState(0);

  const zh = state.lang === "zh";

  useEffect(() => {
    document.documentElement.classList.toggle("dark", state.theme === "dark");
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }, [state]);

  useEffect(() => {
    if (maximizedIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMaximizedIdx(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [maximizedIdx]);

  const handleIndicatorChange = useCallback((next: IndicatorSettings) => {
    setIndicatorSettings(next);
    saveIndicatorSettings(next);
  }, []);

  const visibleCount = state.layout === "1x1" ? 1 : state.layout === "2x2" ? 4 : 2;

  const uniqueSymbolsKey = useMemo(() => {
    const syms = new Set<string>();
    for (let i = 0; i < visibleCount; i += 1) {
      if (maximizedIdx !== null && maximizedIdx !== i) continue;
      const sym = state.syncSymbol ? state.sharedSymbol : state.panes[i].symbol;
      if (sym) syms.add(sym);
    }
    return Array.from(syms).sort().join(",");
  }, [state.panes, state.sharedSymbol, state.syncSymbol, visibleCount, maximizedIdx]);

  // Deduplicated 8s live quote polling across all visible panes
  useEffect(() => {
    const symbols = uniqueSymbolsKey ? uniqueSymbolsKey.split(",").filter(Boolean) : [];
    if (!symbols.length) return;
    let alive = true;
    const poll = async () => {
      if (!alive || document.visibilityState !== "visible") return;
      await Promise.all(
        symbols.map(async (sym) => {
          const q = await fetchLiveTickQuote(sym);
          if (q && alive) {
            setLiveQuotes((prev) => ({ ...prev, [sym]: q }));
          }
        })
      );
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 8000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [uniqueSymbolsKey]);

  const applySymbol = useCallback(
    (paneIdx: number, raw: string) => {
      const clean = normalizeSymbolInput(raw);
      if (!clean) return;
      if (state.syncSymbol) {
        setState((prev) => ({
          ...prev,
          sharedSymbol: clean,
          panes: prev.panes.map((slot) => ({ ...slot, symbol: clean })) as [PaneSlot, PaneSlot, PaneSlot, PaneSlot],
        }));
      } else {
        setState((prev) => {
          const next = [...prev.panes] as [PaneSlot, PaneSlot, PaneSlot, PaneSlot];
          next[paneIdx] = { ...next[paneIdx], symbol: clean };
          return { ...prev, panes: next };
        });
      }
    },
    [state.syncSymbol]
  );

  const handleToggleSyncSymbol = useCallback(() => {
    setState((prev) => {
      const nextSync = !prev.syncSymbol;
      if (nextSync) {
        const sym = prev.panes[activePaneIdx]?.symbol || prev.sharedSymbol || "BTC-USD";
        return {
          ...prev,
          syncSymbol: true,
          sharedSymbol: sym,
          panes: [
            { symbol: sym, tf: "1m" },
            { symbol: sym, tf: "5m" },
            { symbol: sym, tf: "15m" },
            { symbol: sym, tf: "45m" },
          ],
        };
      }
      const allSame = prev.panes.every((s) => s.symbol === prev.panes[0].symbol);
      return {
        ...prev,
        syncSymbol: false,
        panes: allSame ? ([...FREE_MULTI_PRESET] as [PaneSlot, PaneSlot, PaneSlot, PaneSlot]) : prev.panes,
      };
    });
  }, [activePaneIdx]);

  const handleHoverTimeSec = useCallback(
    (paneIdx: number, sec: number | null) => {
      if (!state.syncCrosshair) return;
      setHoverSync((cur) => {
        if (sec === null) return cur && cur.paneIdx === paneIdx ? null : cur;
        if (cur && cur.paneIdx === paneIdx && cur.sec === sec) return cur;
        return { paneIdx, sec };
      });
    },
    [state.syncCrosshair]
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchDraft.trim()) return;
    applySymbol(activePaneIdx, searchDraft);
    setSearchDraft("");
  };

  const gridClass =
    maximizedIdx !== null || state.layout === "1x1"
      ? "grid-cols-1 grid-rows-1"
      : state.layout === "2x2"
      ? "grid-cols-1 lg:grid-cols-2 lg:grid-rows-2"
      : state.layout === "1x2"
      ? "grid-cols-1 lg:grid-cols-2 lg:grid-rows-1"
      : "grid-cols-1 lg:grid-cols-1 lg:grid-rows-2";

  return (
    <div className="h-screen w-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden">
      {/* Top Toolbar */}
      <header className="px-3 py-1.5 border-b border-[var(--border-default)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2 shrink-0">
        {/* Brand + Layout + Mode */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 pr-1">
            <div className="w-6 h-6 rounded-md bg-gradient-to-br from-sky-500 to-emerald-400 flex items-center justify-center text-slate-950 font-black">
              <Activity className="w-4 h-4" />
            </div>
            <div className="leading-none">
              <div className="text-xs font-extrabold tracking-tight">ZenoChart</div>
              <div className="text-[9px] text-[var(--text-muted)] font-mono">OPEN TERMINAL</div>
            </div>
          </div>

          {/* Layout Selector */}
          <div className="inline-flex items-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] p-0.5">
            {(
              [
                ["1x1", Square, zh ? "单图" : "1x1"],
                ["2x2", Grid2x2, zh ? "4格" : "2x2"],
                ["1x2", Columns2, zh ? "左右" : "1x2"],
                ["2x1", Rows2, zh ? "上下" : "2x1"],
              ] as const
            ).map(([id, Icon, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setMaximizedIdx(null);
                  setState((p) => ({ ...p, layout: id }));
                }}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  state.layout === id
                    ? "bg-sky-500 text-slate-950"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* Sync Symbol vs Free Multi-Asset */}
          <button
            type="button"
            onClick={handleToggleSyncSymbol}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
              state.syncSymbol
                ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                : "border-amber-500/45 bg-amber-500/15 text-amber-600 dark:text-amber-300"
            }`}
          >
            {state.syncSymbol ? <Link2 className="w-3.5 h-3.5" /> : <Unlink2 className="w-3.5 h-3.5" />}
            <span>
              {state.syncSymbol
                ? zh
                  ? "同票多周期"
                  : "Sync Ticker"
                : zh
                ? "自由多标的"
                : "Multi-Asset"}
            </span>
          </button>

          {/* Crosshair Sync */}
          <button
            type="button"
            onClick={() => {
              setHoverSync(null);
              setState((p) => ({ ...p, syncCrosshair: !p.syncCrosshair }));
            }}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
              state.syncCrosshair
                ? "border-sky-500/45 bg-sky-500/15 text-sky-600 dark:text-sky-300"
                : "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
            }`}
          >
            <Crosshair className="w-3 h-3" />
            <span>{zh ? "光标同步" : "Sync Cursor"}</span>
          </button>

          {/* Quick Search */}
          <form onSubmit={handleSearchSubmit} className="relative flex items-center">
            <Search className="w-3 h-3 text-[var(--text-muted)] absolute left-2 pointer-events-none" />
            <input
              type="text"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder={
                zh
                  ? state.syncSymbol
                    ? `切代码 (${state.sharedSymbol})`
                    : `改第${activePaneIdx + 1}格代码`
                  : "Ticker (BTC, ETH, QQQ...)"
              }
              className="w-36 sm:w-40 pl-6 pr-2 py-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] text-[11px] font-mono placeholder:text-[var(--text-muted)] focus:outline-none focus:border-sky-500"
            />
          </form>

          {/* Quick Chips */}
          <div className="hidden 2xl:flex items-center gap-1">
            {QUICK_TICKERS.map((sym) => {
              const cur = state.syncSymbol && state.sharedSymbol === sym;
              return (
                <button
                  key={sym}
                  type="button"
                  onClick={() => applySymbol(activePaneIdx, sym)}
                  className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold transition-colors ${
                    cur
                      ? "border-sky-500/60 bg-sky-500/15 text-sky-400"
                      : "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {sym.replace("-USD", "")}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Drawing + Indicators + Theme/Lang + Cloud Pro Link */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Quick Horizontal Line Tool */}
          <button
            type="button"
            onClick={() => {
              setDrawHLineMode((v) => {
                if (!v) setDrawAvwapMode(false);
                return !v;
              });
            }}
            title={zh ? "开启后点击任意 K 线画水平支撑阻力线" : "Click chart to draw horizontal price line"}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-semibold transition-colors ${
              drawHLineMode
                ? "border-sky-500 bg-sky-500/20 text-sky-400"
                : "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Minus className="w-3 h-3" />
            <span className="hidden sm:inline">{zh ? "水平线" : "H-Line"}</span>
          </button>

          {/* Anchored VWAP (AVWAP) Tool */}
          <button
            type="button"
            onClick={() => {
              setDrawAvwapMode((v) => {
                if (!v) setDrawHLineMode(false);
                return !v;
              });
            }}
            title={
              zh
                ? "开启后点击任意 K 线放置锚定 VWAP 曲线（支持多条叠加）"
                : "Click any candle to anchor a cumulative VWAP curve (multi-AVWAP supported)"
            }
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-semibold transition-colors ${
              drawAvwapMode
                ? "border-fuchsia-500 bg-fuchsia-500/20 text-fuchsia-400"
                : "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Anchor className="w-3 h-3" />
            <span className="hidden sm:inline">{zh ? "锚定VWAP" : "AVWAP"}</span>
          </button>

          <button
            type="button"
            onClick={() => setClearLinesNonce((n) => n + 1)}
            title={zh ? "清空所有水平线与锚定 VWAP" : "Clear horizontal lines & Anchored VWAPs"}
            className="p-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-rose-400"
          >
            <Trash2 className="w-3 h-3" />
          </button>

          <IndicatorPopover
            settings={indicatorSettings}
            onChange={handleIndicatorChange}
            lang={state.lang}
          />

          {/* Price Color Scheme */}
          <button
            type="button"
            onClick={() =>
              setState((p) => ({ ...p, priceScheme: p.priceScheme === "green_up" ? "red_up" : "green_up" }))
            }
            title={zh ? "切换绿涨红跌 / 红涨绿跌" : "Toggle Green-Up / Red-Up"}
            className="px-2 py-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] text-[10px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            {state.priceScheme === "green_up"
              ? zh
                ? "绿涨"
                : "G/R"
              : zh
              ? "红涨"
              : "R/G"}
          </button>

          {/* Language Toggle */}
          <button
            type="button"
            onClick={() => setState((p) => ({ ...p, lang: p.lang === "zh" ? "en" : "zh" }))}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] text-[10px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <Globe className="w-3 h-3" />
            <span>{zh ? "EN" : "中文"}</span>
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={() => setState((p) => ({ ...p, theme: p.theme === "dark" ? "light" : "dark" }))}
            className="p-1.5 rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            title={zh ? "切换深浅色主题" : "Toggle theme"}
          >
            {state.theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          {/* Soft Open-Core Funnel to ZenoView Cloud */}
          <a
            href={zh ? "https://zenoview.app/?lang=zh" : "https://zenoview.app/?lang=en"}
            target="_blank"
            rel="noopener noreferrer"
            title={
              zh
                ? "体验完整云端版 ZenoView（内置 250+ 美股币安 24H 夜盘拼图、期权墙、撑压天梯与 AI 实盘问答）"
                : "Try ZenoView Cloud: 250+ US 24H overnight charts, Options Wall, S/R Ladder & AI Market Copilot"
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-gradient-to-r from-sky-500 to-emerald-400 text-slate-950 text-[11px] font-bold hover:opacity-90 transition-opacity"
          >
            <Cloud className="w-3.5 h-3.5" />
            <span>{zh ? "云端完整版" : "ZenoView Cloud"}</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </header>

      {/* Multi-Chart Grid */}
      <main className={`flex-1 min-h-0 grid ${gridClass} gap-1.5 p-1.5 overflow-hidden`}>
        {state.panes.slice(0, visibleCount).map((slot, idx) => {
          if (maximizedIdx !== null && maximizedIdx !== idx) return null;
          const sym = state.syncSymbol ? state.sharedSymbol : slot.symbol;
          return (
            <ChartPaneCard
              key={`slot-${idx}`}
              paneIndex={idx}
              symbol={sym}
              timeframe={slot.tf}
              isActive={activePaneIdx === idx}
              isMaximized={maximizedIdx === idx}
              compact={maximizedIdx === null && state.layout === "2x2"}
              indicatorSettings={indicatorSettings}
              liveQuote={liveQuotes[sym] ?? null}
              theme={state.theme}
              priceScheme={state.priceScheme}
              lang={state.lang}
              drawHLineMode={drawHLineMode}
              drawAvwapMode={drawAvwapMode}
              clearLinesNonce={clearLinesNonce}
              syncedTimeSec={
                state.syncCrosshair && hoverSync && hoverSync.paneIdx !== idx ? hoverSync.sec : null
              }
              onFocus={() => setActivePaneIdx(idx)}
              onHoverTimeSec={handleHoverTimeSec}
              onChangeSymbol={(nextSym) => applySymbol(idx, nextSym)}
              onChangeTf={(nextTf) =>
                setState((prev) => {
                  const next = [...prev.panes] as [PaneSlot, PaneSlot, PaneSlot, PaneSlot];
                  next[idx] = { ...next[idx], tf: nextTf };
                  return { ...prev, panes: next };
                })
              }
              onToggleMaximize={() => setMaximizedIdx((cur) => (cur === idx ? null : idx))}
            />
          );
        })}
      </main>
    </div>
  );
}
