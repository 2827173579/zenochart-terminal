import { useMemo } from "react";
import type { ChartV2Bar } from "../types/market";
import {
  calcSmcStructure,
  calcSuperTrend,
  calcVisibleVpvr,
} from "../utils/tvPublicIndicators";

export interface TvPublicMainOverlayProps {
  bars: ChartV2Bar[];
  showVpvr: boolean;
  showSmc: boolean;
  showSuperTrend: boolean;
  visibleFrom: number;
  visibleTo: number;
  plotWidth: number;
  paneHeight: number;
  decimals: number;
  currencyPrefix: string;
  projectX: (idx: number) => number | null;
  projectY: (price: number) => number | null;
  theme: "dark" | "light";
}

export function TvPublicMainOverlay({
  bars,
  showVpvr,
  showSmc,
  showSuperTrend,
  visibleFrom,
  visibleTo,
  plotWidth,
  paneHeight,
  decimals,
  currencyPrefix,
  projectX,
  projectY,
  theme,
}: TvPublicMainOverlayProps) {
  const start = Math.max(0, Math.floor(Number.isFinite(visibleFrom) ? visibleFrom : 0));
  const end = Math.min(
    Math.max(0, bars.length - 1),
    Math.ceil(Number.isFinite(visibleTo) ? visibleTo : Math.max(0, bars.length - 1))
  );

  const superTrendData = useMemo(
    () => (showSuperTrend && bars.length >= 12 ? calcSuperTrend(bars, 10, 3.0) : null),
    [showSuperTrend, bars]
  );

  const smcData = useMemo(
    () => (showSmc && bars.length >= 16 ? calcSmcStructure(bars, 5) : null),
    [showSmc, bars]
  );

  const vpvrData = useMemo(
    () => (showVpvr && bars.length >= 3 ? calcVisibleVpvr(bars, start, end, 36) : null),
    [showVpvr, bars, start, end]
  );

  if ((!showVpvr && !showSmc && !showSuperTrend) || bars.length < 3 || plotWidth < 50 || paneHeight < 50) {
    return null;
  }

  const fmtPx = (v: number) => `${currencyPrefix}${v.toFixed(decimals)}`;
  const textShadow = theme === "dark" ? "rgba(9,13,20,0.92)" : "rgba(255,255,255,0.94)";
  const lastX = Math.min(plotWidth - 4, (projectX(bars.length - 1) ?? plotWidth - 20) + 18);

  // Build SuperTrend contiguous colored segments
  const stSegments: Array<{ dir: 1 | -1; d: string; fillD: string }> = [];
  if (superTrendData) {
    const extStart = Math.max(0, start - 2);
    const extEnd = Math.min(bars.length - 1, end + 2);
    let curDir: 1 | -1 | 0 = 0;
    let linePts: Array<[number, number]> = [];
    let bodyPts: Array<[number, number]> = [];

    const flush = () => {
      if (curDir !== 0 && linePts.length >= 2) {
        const d = linePts
          .map(([x, y], idx) => `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`)
          .join(" ");
        const revBody = [...bodyPts].reverse();
        const fillD = `${d} ${revBody.map(([x, y]) => `L${x.toFixed(1)},${y.toFixed(1)}`).join(" ")} Z`;
        stSegments.push({ dir: curDir, d, fillD });
      }
      curDir = 0;
      linePts = [];
      bodyPts = [];
    };

    for (let i = extStart; i <= extEnd; i += 1) {
      const lv = superTrendData.line[i];
      const dir = superTrendData.direction[i];
      if (lv === null || dir === 0) {
        flush();
        continue;
      }
      const x = projectX(i);
      const y = projectY(lv);
      const midPrice = (bars[i].open + bars[i].close) * 0.5;
      const yMid = projectY(midPrice);
      if (x === null || y === null || yMid === null) {
        flush();
        continue;
      }
      if (curDir !== 0 && curDir !== dir) {
        flush();
      }
      curDir = dir;
      linePts.push([x, y]);
      bodyPts.push([x, yMid]);
    }
    flush();
  }

  const lastIdx = bars.length - 1;
  const lastStVal = superTrendData?.line[lastIdx] ?? null;
  const lastStDir = superTrendData?.direction[lastIdx] ?? 0;
  const lastStY = lastStVal !== null ? projectY(lastStVal) : null;

  // VPVR horizontal bar geometry anchored cleanly to right edge of plot
  const maxVpvrW = Math.min(165, Math.max(64, plotWidth * 0.21));
  const vpvrRightX = plotWidth - 2;

  return (
    <svg
      data-testid="tv-public-main-overlay"
      className="pointer-events-none absolute inset-0 z-[4] overflow-hidden"
      width={plotWidth}
      height={paneHeight}
    >
      {/* ====================================================================
       * 1. VPVR 可视区间筹码分布峰 (Right-aligned, translucent, non-blocking)
       * ==================================================================== */}
      {showVpvr && vpvrData && vpvrData.bins.length > 0 && (
        <g data-testid="vpvr-overlay-group">
          {vpvrData.bins.map((bin, idx) => {
            if (bin.totalVol <= 0 || vpvrData.maxBinVol <= 0) return null;
            const yTop = projectY(bin.priceHigh);
            const yBot = projectY(bin.priceLow);
            if (yTop === null || yBot === null) return null;
            const y = Math.min(yTop, yBot);
            const h = Math.max(1.5, Math.abs(yBot - yTop) - 1);
            if (y + h < 0 || y > paneHeight) return null;

            const totalW = (bin.totalVol / vpvrData.maxBinVol) * maxVpvrW;
            const upW = totalW * (bin.upVol / bin.totalVol);
            const downW = Math.max(0, totalW - upW);
            const upFill = bin.isPoc
              ? "rgba(250, 204, 21, 0.56)"
              : bin.inValueArea
              ? theme === "dark"
                ? "rgba(56, 189, 248, 0.36)"
                : "rgba(2, 132, 199, 0.30)"
              : theme === "dark"
              ? "rgba(56, 189, 248, 0.14)"
              : "rgba(2, 132, 199, 0.12)";
            const downFill = bin.isPoc
              ? "rgba(245, 158, 11, 0.54)"
              : bin.inValueArea
              ? theme === "dark"
                ? "rgba(251, 146, 60, 0.34)"
                : "rgba(234, 88, 12, 0.26)"
              : theme === "dark"
              ? "rgba(251, 146, 60, 0.13)"
              : "rgba(234, 88, 12, 0.11)";

            return (
              <g key={`vpvr-${idx}`}>
                {downW > 0.4 && (
                  <rect
                    x={vpvrRightX - totalW}
                    y={y}
                    width={downW}
                    height={h}
                    rx={1}
                    fill={downFill}
                  />
                )}
                {upW > 0.4 && (
                  <rect
                    x={vpvrRightX - upW}
                    y={y}
                    width={upW}
                    height={h}
                    rx={1}
                    fill={upFill}
                  />
                )}
              </g>
            );
          })}

          {/* POC Line */}
          {vpvrData.pocPrice !== null && (() => {
            const py = projectY(vpvrData.pocPrice);
            if (py === null || py < 8 || py > paneHeight - 8) return null;
            return (
              <g>
                <line
                  x1={0}
                  y1={py}
                  x2={vpvrRightX}
                  y2={py}
                  stroke="#F59E0B"
                  strokeWidth={1.3}
                  strokeDasharray="5 3"
                  opacity={0.85}
                />
                <rect
                  x={Math.max(4, vpvrRightX - 96)}
                  y={py - 16}
                  width={92}
                  height={14}
                  rx={3}
                  fill={theme === "dark" ? "rgba(245,158,11,0.90)" : "rgba(217,119,6,0.92)"}
                />
                <text
                  x={Math.max(50, vpvrRightX - 50)}
                  y={py - 6}
                  textAnchor="middle"
                  fontSize={9}
                  fontWeight={800}
                  fill="#0B1117"
                  fontFamily="JetBrains Mono, Consolas, monospace"
                >
                  POC {fmtPx(vpvrData.pocPrice)}
                </text>
              </g>
            );
          })()}

          {/* VAH / VAL subtle bounds */}
          {[
            { label: "VAH", px: vpvrData.vahPrice },
            { label: "VAL", px: vpvrData.valPrice },
          ].map((va) => {
            if (va.px === null) return null;
            const vy = projectY(va.px);
            if (vy === null || vy < 10 || vy > paneHeight - 10) return null;
            return (
              <g key={va.label}>
                <line
                  x1={vpvrRightX - maxVpvrW}
                  y1={vy}
                  x2={vpvrRightX}
                  y2={vy}
                  stroke={theme === "dark" ? "rgba(148,163,184,0.45)" : "rgba(71,85,105,0.45)"}
                  strokeWidth={0.9}
                  strokeDasharray="2 2"
                />
                <text
                  x={vpvrRightX - maxVpvrW - 3}
                  y={vy + 3}
                  textAnchor="end"
                  fontSize={8.5}
                  fontWeight={700}
                  fill={theme === "dark" ? "#94A3B8" : "#475569"}
                  style={{ paintOrder: "stroke", stroke: textShadow, strokeWidth: 2 }}
                >
                  {va.label}
                </text>
              </g>
            );
          })}
        </g>
      )}

      {showVpvr && vpvrData && vpvrData.totalVol <= 0 && (
        <g>
          <rect
            x={Math.max(8, plotWidth - 150)}
            y={paneHeight - 26}
            width={142}
            height={18}
            rx={4}
            fill={theme === "dark" ? "rgba(15,23,42,0.82)" : "rgba(255,255,255,0.88)"}
            stroke="rgba(148,163,184,0.3)"
          />
          <text
            x={Math.max(79, plotWidth - 79)}
            y={paneHeight - 14}
            textAnchor="middle"
            fontSize={9}
            fill={theme === "dark" ? "#94A3B8" : "#475569"}
          >
            VPVR：当前无成交量数据
          </text>
        </g>
      )}

      {/* ====================================================================
       * 2. SMC / ICT 聪明钱结构 (Order Blocks + Unmitigated FVG + BOS/CHoCH)
       * ==================================================================== */}
      {showSmc && smcData && (
        <g data-testid="smc-overlay-group">
          {/* Unmitigated FVGs */}
          {smcData.fvgs.map((f, idx) => {
            const x1 = Math.max(0, projectX(f.startIdx) ?? 0);
            const yTop = projectY(f.top);
            const yBot = projectY(f.bottom);
            if (yTop === null || yBot === null || lastX <= x1 + 4) return null;
            const y = Math.min(yTop, yBot);
            const h = Math.max(3, Math.abs(yBot - yTop));
            if (y + h < 0 || y > paneHeight) return null;
            const isBull = f.dir === 1;
            return (
              <g key={`smc-fvg-${idx}`}>
                <rect
                  x={x1}
                  y={y}
                  width={Math.max(12, lastX - x1)}
                  height={h}
                  fill={isBull ? "rgba(56, 189, 248, 0.11)" : "rgba(251, 146, 60, 0.11)"}
                  stroke={isBull ? "rgba(56, 189, 248, 0.48)" : "rgba(251, 146, 60, 0.48)"}
                  strokeWidth={0.9}
                  strokeDasharray="3 2"
                />
                {h >= 10 && (
                  <text
                    x={lastX - 4}
                    y={y + h / 2 + 3}
                    textAnchor="end"
                    fontSize={8.5}
                    fontWeight={700}
                    fill={isBull ? "#38BDF8" : "#FB923C"}
                    style={{ paintOrder: "stroke", stroke: textShadow, strokeWidth: 2 }}
                  >
                    {isBull ? "看涨 FVG" : "看跌 FVG"}
                  </text>
                )}
              </g>
            );
          })}

          {/* Active Order Blocks */}
          {smcData.orderBlocks.map((ob, idx) => {
            const x1 = Math.max(0, projectX(ob.startIdx) ?? 0);
            const yTop = projectY(ob.top);
            const yBot = projectY(ob.bottom);
            if (yTop === null || yBot === null || lastX <= x1 + 4) return null;
            const y = Math.min(yTop, yBot);
            const h = Math.max(4, Math.abs(yBot - yTop));
            if (y + h < 0 || y > paneHeight) return null;
            const isBull = ob.dir === 1;
            return (
              <g key={`smc-ob-${idx}`}>
                <rect
                  x={x1}
                  y={y}
                  width={Math.max(16, lastX - x1)}
                  height={h}
                  rx={2}
                  fill={isBull ? "rgba(16, 185, 129, 0.16)" : "rgba(244, 63, 94, 0.16)"}
                  stroke={isBull ? "rgba(16, 185, 129, 0.65)" : "rgba(244, 63, 94, 0.65)"}
                  strokeWidth={1}
                />
                <text
                  x={x1 + 5}
                  y={y + Math.min(h - 2, 10)}
                  fontSize={8.5}
                  fontWeight={800}
                  fill={isBull ? "#34D399" : "#FB7185"}
                  style={{ paintOrder: "stroke", stroke: textShadow, strokeWidth: 2 }}
                >
                  {isBull ? "多头 OB" : "空头 OB"}
                </text>
              </g>
            );
          })}

          {/* BOS / CHoCH Structure Break Lines */}
          {smcData.breaks.map((br, idx) => {
            if (br.toIdx < start - 5 || br.fromIdx > end + 5) return null;
            const x1 = projectX(Math.max(start, br.fromIdx));
            const x2 = projectX(Math.min(end, br.toIdx));
            const y = projectY(br.price);
            if (x1 === null || x2 === null || y === null || y < 8 || y > paneHeight - 8) return null;
            const leftX = Math.min(x1, x2);
            const rightX = Math.max(x1, x2);
            if (rightX - leftX < 8) return null;
            const isBull = br.dir === 1;
            const color = br.kind === "CHoCH" ? (isBull ? "#22D3EE" : "#F59E0B") : isBull ? "#10B981" : "#F43F5E";
            const midX = (leftX + rightX) * 0.5;
            return (
              <g key={`smc-br-${idx}`}>
                <line
                  x1={leftX}
                  y1={y}
                  x2={rightX}
                  y2={y}
                  stroke={color}
                  strokeWidth={br.kind === "CHoCH" ? 1.3 : 1}
                  strokeDasharray={br.kind === "CHoCH" ? "4 2" : "2 2"}
                />
                <text
                  x={midX}
                  y={isBull ? y - 4 : y + 11}
                  textAnchor="middle"
                  fontSize={8.5}
                  fontWeight={800}
                  fill={color}
                  style={{ paintOrder: "stroke", stroke: textShadow, strokeWidth: 3.0 }}
                >
                  {br.kind}
                </text>
              </g>
            );
          })}
        </g>
      )}

      {/* ====================================================================
       * 3. SuperTrend 阶梯追踪止损 (ATR 10, Mult 3.0)
       * ==================================================================== */}
      {showSuperTrend && superTrendData && (
        <g data-testid="supertrend-overlay-group">
          {stSegments.map((seg, idx) => (
            <g key={`st-seg-${idx}`}>
              <path
                d={seg.fillD}
                fill={seg.dir === 1 ? "rgba(16, 185, 129, 0.08)" : "rgba(244, 63, 94, 0.08)"}
              />
              <path
                d={seg.d}
                fill="none"
                stroke={seg.dir === 1 ? "#10B981" : "#F43F5E"}
                strokeWidth={2}
                strokeLinejoin="round"
              />
            </g>
          ))}

          {/* Flip signals */}
          {superTrendData.flipSignals.map((sig, idx) => {
            if (sig.idx < start || sig.idx > end) return null;
            const x = projectX(sig.idx);
            const y = projectY(sig.price);
            if (x === null || y === null || y < 12 || y > paneHeight - 12) return null;
            const isBull = sig.dir === 1;
            return (
              <g key={`st-flip-${idx}`}>
                <circle
                  cx={x}
                  cy={y}
                  r={3.5}
                  fill={isBull ? "#10B981" : "#F43F5E"}
                  stroke={theme === "dark" ? "#0B1117" : "#FFFFFF"}
                  strokeWidth={1.2}
                />
                <text
                  x={x}
                  y={isBull ? y + 17 : y - 10}
                  textAnchor="middle"
                  fontSize={9}
                  fontWeight={800}
                  fill={isBull ? "#34D399" : "#FB7185"}
                  style={{ paintOrder: "stroke", stroke: textShadow, strokeWidth: 3.2 }}
                >
                  {isBull ? "▲ST多" : "▼ST空"}
                </text>
              </g>
            );
          })}

          {/* Current Trailing Stop Price Tag */}
          {lastStVal !== null && lastStY !== null && lastStY > 10 && lastStY < paneHeight - 10 && (() => {
            const pillW = 74;
            const pillX =
              lastX + pillW + 4 <= plotWidth
                ? Math.max(4, lastX - 2)
                : Math.max(4, plotWidth - pillW - 4);
            return (
              <g>
                <rect
                  x={pillX}
                  y={lastStY - 8}
                  width={pillW}
                  height={15}
                  rx={3}
                  fill={lastStDir === 1 ? "#10B981" : "#F43F5E"}
                />
                <text
                  x={pillX + pillW / 2}
                  y={lastStY + 3}
                  textAnchor="middle"
                  fontSize={8.5}
                  fontWeight={800}
                  fill="#05120C"
                  fontFamily="JetBrains Mono, Consolas, monospace"
                >
                  ST {fmtPx(lastStVal)}
                </text>
              </g>
            );
          })()}
        </g>
      )}
    </svg>
  );
}
