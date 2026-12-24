import { useMemo } from "react";
import type { ChartV2Bar } from "../types/market";
import { calcATR, calcKDJ, calcMACD, calcRSI, type IndicatorSettings } from "../utils/technicalIndicators";
import { calcTtmSqueeze, calcWaveTrendCipher } from "../utils/tvPublicIndicators";

interface SubIndicatorPaneProps {
  mode: IndicatorSettings["subPane"];
  bars: ChartV2Bar[];
  visibleFrom: number;
  visibleTo: number;
  rightOffsetPx: number;
  theme: "dark" | "light";
}

function buildPolyline(
  vals: Array<number | null>,
  start: number,
  end: number,
  xOf: (idx: number) => number,
  h: number,
  minV: number,
  maxV: number
): string {
  const span = Math.max(1e-9, maxV - minV);
  const pts: string[] = [];
  for (let i = start; i <= end; i += 1) {
    const v = vals[i];
    if (v === null || !Number.isFinite(v)) continue;
    const x = xOf(i);
    const y = h - 6 - ((v - minV) / span) * (h - 16);
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(" ");
}

function buildAreaPolygon(
  vals: Array<number | null>,
  start: number,
  end: number,
  xOf: (idx: number) => number,
  h: number,
  minV: number,
  maxV: number,
  baselineVal = 0
): string {
  const span = Math.max(1e-9, maxV - minV);
  const yBase = h - 6 - ((baselineVal - minV) / span) * (h - 16);
  const pts: Array<[number, number]> = [];
  for (let i = start; i <= end; i += 1) {
    const v = vals[i];
    if (v === null || !Number.isFinite(v)) continue;
    const x = xOf(i);
    const y = h - 6 - ((v - minV) / span) * (h - 16);
    pts.push([x, y]);
  }
  if (pts.length < 2) return "";
  const firstX = pts[0][0];
  const lastX = pts[pts.length - 1][0];
  const lineStr = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return `${firstX.toFixed(1)},${yBase.toFixed(1)} ${lineStr} ${lastX.toFixed(1)},${yBase.toFixed(1)}`;
}

export function SubIndicatorPane({
  mode,
  bars,
  visibleFrom,
  visibleTo,
  rightOffsetPx,
  theme,
}: SubIndicatorPaneProps) {
  const computed = useMemo(() => {
    if (mode === "none" || bars.length < 3) return null;
    const closes = bars.map((b) => b.close);
    if (mode === "macd") return { kind: "macd" as const, data: calcMACD(closes) };
    if (mode === "rsi") return { kind: "rsi" as const, data: calcRSI(closes, 14) };
    if (mode === "kdj") return { kind: "kdj" as const, data: calcKDJ(bars, 9) };
    if (mode === "ttm_squeeze") return { kind: "ttm_squeeze" as const, data: calcTtmSqueeze(bars) };
    if (mode === "wavetrend") return { kind: "wavetrend" as const, data: calcWaveTrendCipher(bars) };
    return { kind: "atr" as const, data: calcATR(bars, 14) };
  }, [mode, bars]);

  if (!computed || bars.length < 3) return null;

  // Match Lightweight Charts un-clamped logical coordinate mapping so bars align 1:1 with candles & right whitespace
  const rawFrom = Number.isFinite(visibleFrom) ? visibleFrom : 0;
  const rawTo = Number.isFinite(visibleTo) ? visibleTo : Math.max(1, bars.length - 1);
  const visibleSpan = Math.max(1, rawTo - rawFrom);
  const start = Math.max(0, Math.floor(rawFrom));
  const end = Math.min(bars.length - 1, Math.ceil(rawTo));
  if (end < start) return null;

  const isRichPane = computed.kind === "ttm_squeeze" || computed.kind === "wavetrend";
  const W = 1000;
  const H = isRichPane ? 96 : 82;
  const xOf = (idx: number) => ((idx - rawFrom + 0.5) / visibleSpan) * W;
  const stepPx = W / visibleSpan;
  const lastIdx = end;
  const fmtVal = (v: number | null | undefined, digits: number): string =>
    typeof v === "number" && Number.isFinite(v) ? v.toFixed(digits) : "--";

  let minV = Infinity;
  let maxV = -Infinity;
  const pushVal = (v: number | null | undefined) => {
    if (v !== null && v !== undefined && Number.isFinite(v)) {
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
  };

  if (computed.kind === "macd") {
    for (let i = start; i <= end; i += 1) {
      pushVal(computed.data.dif[i]);
      pushVal(computed.data.dea[i]);
      pushVal(computed.data.hist[i]);
    }
    pushVal(0);
  } else if (computed.kind === "rsi") {
    minV = 0;
    maxV = 100;
  } else if (computed.kind === "kdj") {
    minV = 0;
    maxV = 100;
    for (let i = start; i <= end; i += 1) {
      pushVal(computed.data.j[i]);
    }
  } else if (computed.kind === "ttm_squeeze") {
    for (let i = start; i <= end; i += 1) {
      pushVal(computed.data.momentum[i]);
    }
    pushVal(0);
  } else if (computed.kind === "wavetrend") {
    minV = -80;
    maxV = 80;
    for (let i = start; i <= end; i += 1) {
      pushVal(computed.data.wt1[i]);
      pushVal(computed.data.wt2[i]);
    }
  } else {
    for (let i = start; i <= end; i += 1) {
      pushVal(computed.data[i]);
    }
  }

  if (!Number.isFinite(minV) || !Number.isFinite(maxV) || maxV <= minV) {
    minV = -1;
    maxV = 1;
  }
  const topPad = isRichPane ? 20 : 10;
  const botPad = 6;
  const span = Math.max(1e-9, maxV - minV);
  const yOf = (v: number) => H - botPad - ((v - minV) / span) * (H - topPad - botPad);

  const visibleIndices: number[] = [];
  for (let i = start; i <= end; i += 1) visibleIndices.push(i);

  return (
    <div
      data-testid="sub-indicator-pane"
      className={`relative shrink-0 border-t border-[var(--border-subtle)]/80 ${
        isRichPane ? "h-[104px]" : "h-[90px]"
      } w-full bg-[var(--bg-surface)]/40`}
    >
      {/* Legend */}
      <div className="pointer-events-none absolute left-2 top-1 z-10 flex flex-wrap items-center gap-2 rounded bg-[var(--bg-surface)]/85 px-1.5 py-0.5 text-[10px] font-mono tabular-nums">
        {computed.kind === "macd" && (
          <>
            <span className="font-sans font-semibold text-[var(--text-muted)]">MACD (12,26,9)</span>
            <span className="text-sky-400">DIF {fmtVal(computed.data.dif[lastIdx], 2)}</span>
            <span className="text-amber-400">DEA {fmtVal(computed.data.dea[lastIdx], 2)}</span>
            <span
              className={
                (computed.data.hist[lastIdx] ?? 0) >= 0 ? "text-emerald-400" : "text-rose-400"
              }
            >
              HIST {fmtVal(computed.data.hist[lastIdx], 2)}
            </span>
          </>
        )}
        {computed.kind === "rsi" && (
          <>
            <span className="font-sans font-semibold text-[var(--text-muted)]">RSI (14)</span>
            <span className="text-violet-400">{fmtVal(computed.data[lastIdx], 1)}</span>
            <span className="text-[var(--text-muted)]">70/30</span>
          </>
        )}
        {computed.kind === "kdj" && (
          <>
            <span className="font-sans font-semibold text-[var(--text-muted)]">KDJ (9,3,3)</span>
            <span className="text-sky-400">K {fmtVal(computed.data.k[lastIdx], 1)}</span>
            <span className="text-amber-400">D {fmtVal(computed.data.d[lastIdx], 1)}</span>
            <span className="text-fuchsia-400">J {fmtVal(computed.data.j[lastIdx], 1)}</span>
          </>
        )}
        {computed.kind === "atr" && (
          <>
            <span className="font-sans font-semibold text-[var(--text-muted)]">ATR (14)</span>
            <span className="text-amber-400">{fmtVal(computed.data[lastIdx], 3)}</span>
          </>
        )}
        {computed.kind === "ttm_squeeze" && (
          <>
            <span className="font-sans font-semibold text-[var(--text-muted)]">TTM Squeeze 变盘挤压</span>
            <span
              className={`font-sans font-bold ${
                computed.data.squeezeOn[lastIdx]
                  ? "text-rose-400"
                  : computed.data.squeezeOff[lastIdx]
                  ? "text-emerald-400"
                  : "text-slate-400"
              }`}
            >
              {computed.data.squeezeOn[lastIdx]
                ? "● 挤压蓄力"
                : computed.data.squeezeOff[lastIdx]
                ? "● 变盘释放"
                : "○ 常规波动"}
            </span>
            <span
              className={
                (computed.data.momentum[lastIdx] ?? 0) >= 0 ? "text-cyan-400" : "text-rose-400"
              }
            >
              动能 {fmtVal(computed.data.momentum[lastIdx], 2)}
            </span>
          </>
        )}
        {computed.kind === "wavetrend" && (
          <>
            <span className="font-sans font-semibold text-[var(--text-muted)]">WaveTrend 蓝波资金流</span>
            <span className="text-sky-400">WT1 {fmtVal(computed.data.wt1[lastIdx], 1)}</span>
            <span className="text-blue-400">WT2 {fmtVal(computed.data.wt2[lastIdx], 1)}</span>
            <span
              className={
                (computed.data.mfi[lastIdx] ?? 0) >= 0 ? "text-emerald-400" : "text-rose-400"
              }
            >
              流 {fmtVal(computed.data.mfi[lastIdx], 1)}
            </span>
          </>
        )}
      </div>

      <div className="w-full h-full" style={{ paddingRight: `${rightOffsetPx}px` }}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-full">
          {computed.kind === "macd" && (
            <>
              <line
                x1={0}
                y1={yOf(0)}
                x2={W}
                y2={yOf(0)}
                stroke={theme === "dark" ? "rgba(148,163,184,0.22)" : "rgba(100,116,139,0.25)"}
                strokeDasharray="3 3"
              />
              {visibleIndices.map((idx) => {
                const v = computed.data.hist[idx] ?? 0;
                const y0 = yOf(0);
                const yv = yOf(v);
                const bw = Math.max(1.2, stepPx * 0.62);
                const x = xOf(idx) - bw / 2;
                return (
                  <rect
                    key={idx}
                    x={x}
                    y={Math.min(y0, yv)}
                    width={bw}
                    height={Math.max(1, Math.abs(yv - y0))}
                    fill={v >= 0 ? "rgba(52,211,153,0.65)" : "rgba(248,113,113,0.65)"}
                  />
                );
              })}
              <polyline
                fill="none"
                stroke="#38BDF8"
                strokeWidth={1.6}
                points={buildPolyline(computed.data.dif, start, end, xOf, H, minV, maxV)}
              />
              <polyline
                fill="none"
                stroke="#FBBF24"
                strokeWidth={1.4}
                points={buildPolyline(computed.data.dea, start, end, xOf, H, minV, maxV)}
              />
            </>
          )}

          {computed.kind === "rsi" && (
            <>
              {[70, 50, 30].map((lv) => (
                <line
                  key={lv}
                  x1={0}
                  y1={yOf(lv)}
                  x2={W}
                  y2={yOf(lv)}
                  stroke={
                    lv === 70
                      ? "rgba(248,113,113,0.35)"
                      : lv === 30
                      ? "rgba(52,211,153,0.35)"
                      : "rgba(148,163,184,0.2)"
                  }
                  strokeDasharray="4 3"
                />
              ))}
              <polyline
                fill="none"
                stroke="#A78BFA"
                strokeWidth={1.8}
                points={buildPolyline(computed.data, start, end, xOf, H, minV, maxV)}
              />
            </>
          )}

          {computed.kind === "kdj" && (
            <>
              {[80, 20].map((lv) => (
                <line
                  key={lv}
                  x1={0}
                  y1={yOf(lv)}
                  x2={W}
                  y2={yOf(lv)}
                  stroke="rgba(148,163,184,0.25)"
                  strokeDasharray="4 3"
                />
              ))}
              <polyline
                fill="none"
                stroke="#38BDF8"
                strokeWidth={1.5}
                points={buildPolyline(computed.data.k, start, end, xOf, H, minV, maxV)}
              />
              <polyline
                fill="none"
                stroke="#FBBF24"
                strokeWidth={1.5}
                points={buildPolyline(computed.data.d, start, end, xOf, H, minV, maxV)}
              />
              <polyline
                fill="none"
                stroke="#E879F9"
                strokeWidth={1.4}
                points={buildPolyline(computed.data.j, start, end, xOf, H, minV, maxV)}
              />
            </>
          )}

          {computed.kind === "atr" && (
            <polyline
              fill="none"
              stroke="#F59E0B"
              strokeWidth={1.8}
              points={buildPolyline(computed.data, start, end, xOf, H, minV, maxV)}
            />
          )}

          {computed.kind === "ttm_squeeze" && (
            <>
              <line
                x1={0}
                y1={yOf(0)}
                x2={W}
                y2={yOf(0)}
                stroke={theme === "dark" ? "rgba(148,163,184,0.25)" : "rgba(100,116,139,0.28)"}
                strokeWidth={1}
              />
              {visibleIndices.map((idx) => {
                const v = computed.data.momentum[idx];
                const prev = idx > 0 ? computed.data.momentum[idx - 1] : null;
                const y0 = yOf(0);
                const bw = Math.max(1.4, stepPx * 0.65);
                const cx = xOf(idx);
                const x = cx - bw / 2;

                let barFill = "rgba(148,163,184,0.4)";
                if (v !== null && Number.isFinite(v)) {
                  const rising = prev === null || v >= prev;
                  if (v > 0) {
                    barFill = rising ? "#22D3EE" : "#0284C7";
                  } else {
                    barFill = rising ? "#F59E0B" : "#F43F5E";
                  }
                }
                const dotColor = computed.data.squeezeOn[idx]
                  ? "#EF4444"
                  : computed.data.squeezeOff[idx]
                  ? "#10B981"
                  : "rgba(148,163,184,0.5)";

                return (
                  <g key={idx}>
                    {v !== null && Number.isFinite(v) && (
                      <rect
                        x={x}
                        y={Math.min(y0, yOf(v))}
                        width={bw}
                        height={Math.max(1, Math.abs(yOf(v) - y0))}
                        fill={barFill}
                        opacity={0.85}
                      />
                    )}
                    <ellipse
                      cx={cx}
                      cy={y0}
                      rx={Math.max(1.2, Math.min(3.0, stepPx * 0.25))}
                      ry={2.1}
                      fill={dotColor}
                    />
                  </g>
                );
              })}
            </>
          )}

          {computed.kind === "wavetrend" && (
            <>
              {[60, 0, -60].map((lv) => (
                <line
                  key={lv}
                  x1={0}
                  y1={yOf(lv)}
                  x2={W}
                  y2={yOf(lv)}
                  stroke={
                    lv === 60
                      ? "rgba(244,63,94,0.35)"
                      : lv === -60
                      ? "rgba(16,185,129,0.35)"
                      : "rgba(148,163,184,0.22)"
                  }
                  strokeDasharray={lv === 0 ? "2 2" : "4 3"}
                />
              ))}

              {/* Subtle Money Flow Cloud */}
              {(() => {
                const posMfi = computed.data.mfi.map((v) => (v !== null && v > 0 ? v : 0));
                const negMfi = computed.data.mfi.map((v) => (v !== null && v < 0 ? v : 0));
                const posPoly = buildAreaPolygon(posMfi, start, end, xOf, H, minV, maxV, 0);
                const negPoly = buildAreaPolygon(negMfi, start, end, xOf, H, minV, maxV, 0);
                return (
                  <>
                    {posPoly && <polygon points={posPoly} fill="rgba(16, 185, 129, 0.20)" />}
                    {negPoly && <polygon points={negPoly} fill="rgba(244, 63, 94, 0.20)" />}
                  </>
                );
              })()}

              {/* Dual Blue Cipher Waves */}
              {(() => {
                const wt1Poly = buildAreaPolygon(computed.data.wt1, start, end, xOf, H, minV, maxV, 0);
                const wt2Poly = buildAreaPolygon(computed.data.wt2, start, end, xOf, H, minV, maxV, 0);
                return (
                  <>
                    {wt1Poly && <polygon points={wt1Poly} fill="rgba(96, 165, 250, 0.32)" />}
                    {wt2Poly && <polygon points={wt2Poly} fill="rgba(37, 99, 235, 0.42)" />}
                  </>
                );
              })()}

              <polyline
                fill="none"
                stroke="#60A5FA"
                strokeWidth={1.6}
                points={buildPolyline(computed.data.wt1, start, end, xOf, H, minV, maxV)}
              />
              <polyline
                fill="none"
                stroke="#2563EB"
                strokeWidth={1.4}
                points={buildPolyline(computed.data.wt2, start, end, xOf, H, minV, maxV)}
              />
              <polyline
                fill="none"
                stroke="rgba(250, 204, 21, 0.65)"
                strokeWidth={1}
                points={buildPolyline(computed.data.vwapDiff, start, end, xOf, H, minV, maxV)}
              />

              {/* Green Buy Dots & Red Sell Dots */}
              {computed.data.buyDots
                .filter((d) => d.idx >= start && d.idx <= end)
                .map((d) => {
                  const cx = xOf(d.idx);
                  const cy = yOf(d.val);
                  return (
                    <ellipse
                      key={`wt-buy-${d.idx}`}
                      cx={cx}
                      cy={cy}
                      rx={d.strong ? 4.0 : 3.0}
                      ry={d.strong ? 3.0 : 2.3}
                      fill="#10B981"
                      stroke="#ECFDF5"
                      strokeWidth={0.9}
                    />
                  );
                })}
              {computed.data.sellDots
                .filter((d) => d.idx >= start && d.idx <= end)
                .map((d) => {
                  const cx = xOf(d.idx);
                  const cy = yOf(d.val);
                  return (
                    <ellipse
                      key={`wt-sell-${d.idx}`}
                      cx={cx}
                      cy={cy}
                      rx={d.strong ? 4.0 : 3.0}
                      ry={d.strong ? 3.0 : 2.3}
                      fill="#F43F5E"
                      stroke="#FFF1F2"
                      strokeWidth={0.9}
                    />
                  );
                })}
            </>
          )}
        </svg>
      </div>
    </div>
  );
}
