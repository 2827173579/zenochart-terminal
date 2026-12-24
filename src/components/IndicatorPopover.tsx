import { useEffect, useRef, useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import type { UiLang } from "../types/market";
import {
  countActiveIndicators,
  DEFAULT_INDICATOR_SETTINGS,
  type IndicatorSettings,
  type SubIndicatorMode,
} from "../utils/technicalIndicators";

interface IndicatorPopoverProps {
  settings: IndicatorSettings;
  onChange: (next: IndicatorSettings) => void;
  lang: UiLang;
}

export function IndicatorPopover({ settings, onChange, lang }: IndicatorPopoverProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const count = countActiveIndicators(settings);
  const zh = lang === "zh";

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const setSub = (mode: SubIndicatorMode) => {
    onChange({ ...settings, subPane: settings.subPane === mode ? "none" : mode });
  };

  const tvMainItems: Array<{
    key: "vpvr" | "smc" | "supertrend";
    title: string;
    desc: string;
    badge: string;
  }> = [
    {
      key: "vpvr",
      title: zh ? "VPVR 可视筹码分布" : "VPVR Volume Profile",
      desc: zh ? "右侧36档量能柱 + POC + 70%价值区" : "36-bin profile + POC + 70% VAH/VAL",
      badge: "POC",
    },
    {
      key: "smc",
      title: zh ? "SMC 聪明钱结构" : "SMC Smart Money",
      desc: zh ? "Order Block 订单块 + FVG + BOS/CHoCH" : "Order Blocks + FVG + BOS / CHoCH",
      badge: "OB/FVG",
    },
    {
      key: "supertrend",
      title: zh ? "SuperTrend 超级趋势" : "SuperTrend (10, 3.0)",
      desc: zh ? "ATR 趋势彩带 + ▲多 / ▼空 翻转" : "Causal ATR trend ribbon + flip tags",
      badge: "ATR",
    },
  ];

  const subItems: Array<{ id: Exclude<SubIndicatorMode, "none">; label: string; hot?: boolean }> = [
    { id: "ttm_squeeze", label: "TTM Squeeze", hot: true },
    { id: "wavetrend", label: "WaveTrend", hot: true },
    { id: "macd", label: "MACD" },
    { id: "rsi", label: "RSI(14)" },
    { id: "kdj", label: "KDJ(9,3,3)" },
    { id: "atr", label: "ATR(14)" },
  ];

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
          count > 0 || open
            ? "border-sky-500/50 bg-sky-500/15 text-sky-500 dark:text-sky-300"
            : "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        }`}
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
        <span>{zh ? "指标" : "Indicators"}</span>
        {count > 0 && (
          <span className="px-1 rounded bg-sky-500/25 text-[10px] font-mono">{count}</span>
        )}
        <ChevronDown className={`w-3 h-3 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute right-0 mt-1.5 w-[330px] rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl p-3 z-50 space-y-3">
          {/* Header */}
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--text-primary)]">
              {zh ? "零重绘因果指标引擎" : "Zero-Repaint Causal Indicators"}
            </span>
            <button
              type="button"
              onClick={() => onChange({ ...DEFAULT_INDICATOR_SETTINGS })}
              className="text-[10px] text-[var(--text-muted)] hover:text-rose-400 transition-colors"
            >
              {zh ? "全部重置" : "Reset All"}
            </button>
          </div>

          {/* TradingView 5 Classics (Main Overlays) */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-500 dark:text-sky-400">
              {zh ? "高人气主图叠加（100% 因果无未来）" : "Featured Main Overlays (Causal)"}
            </div>
            {tvMainItems.map((it) => {
              const active = settings[it.key];
              return (
                <button
                  key={it.key}
                  type="button"
                  onClick={() => onChange({ ...settings, [it.key]: !active })}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                    active
                      ? "border-sky-500/50 bg-sky-500/12 text-[var(--text-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 text-[var(--text-secondary)] hover:border-[var(--border-default)]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold truncate">{it.title}</div>
                    <div className="text-[10px] text-[var(--text-muted)] truncate">{it.desc}</div>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold shrink-0 ${
                      active
                        ? "bg-sky-500 text-slate-950"
                        : "bg-[var(--bg-surface)] text-[var(--text-muted)] border border-[var(--border-default)]"
                    }`}
                  >
                    {it.badge}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Standard Overlays */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {zh ? "经典均线与通道" : "Classic Overlays"}
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  ["ema", "EMA"],
                  ["sma", "SMA"],
                  ["boll", "BOLL"],
                  ["vwap", "VWAP"],
                ] as const
              ).map(([k, lbl]) => {
                const active = settings[k];
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => onChange({ ...settings, [k]: !active })}
                    className={`py-1 rounded-md border text-[11px] font-mono font-semibold transition-colors ${
                      active
                        ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-500 dark:text-emerald-300"
                        : "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sub-pane 3x2 Grid */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {zh ? "副图动能指标（单选）" : "Sub-Pane Oscillators"}
              </span>
              {settings.subPane !== "none" && (
                <button
                  type="button"
                  onClick={() => onChange({ ...settings, subPane: "none" })}
                  className="text-[10px] text-rose-400 hover:underline"
                >
                  {zh ? "关闭副图" : "Hide Sub-pane"}
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {subItems.map((item) => {
                const active = settings.subPane === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSub(item.id)}
                    className={`px-2 py-1.5 rounded-md border text-[10px] font-mono font-semibold transition-colors truncate ${
                      active
                        ? "border-sky-500 bg-sky-500 text-slate-950"
                        : item.hot
                        ? "border-sky-500/30 bg-sky-500/5 text-[var(--text-primary)] hover:border-sky-500/60"
                        : "border-[var(--border-default)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
