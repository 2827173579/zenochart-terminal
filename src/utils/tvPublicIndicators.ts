import type { ChartV2Bar } from "../types/market";
import { calcEMA, calcSMA } from "./technicalIndicators";

/* ============================================================================
 * 1. SuperTrend (ATR 10, Multiplier 3.0) — 100% Causal
 * ========================================================================== */

export interface SuperTrendResult {
  line: Array<number | null>;
  direction: Array<1 | -1 | 0>; // 1 = bullish (below price), -1 = bearish (above price)
  flipSignals: Array<{ idx: number; dir: 1 | -1; price: number }>;
}

function calcWilderATR(bars: ChartV2Bar[], period: number): Array<number | null> {
  const n = bars.length;
  const out: Array<number | null> = new Array(n).fill(null);
  if (n === 0 || period < 1) return out;
  const tr: number[] = new Array(n);
  for (let i = 0; i < n; i += 1) {
    const b = bars[i];
    if (i === 0) {
      tr[i] = Math.max(0, b.high - b.low);
    } else {
      const pc = bars[i - 1].close;
      tr[i] = Math.max(b.high - b.low, Math.abs(b.high - pc), Math.abs(b.low - pc));
    }
  }
  if (n < period) return out;
  let sum = 0;
  for (let i = 0; i < period; i += 1) sum += tr[i];
  let rma = sum / period;
  out[period - 1] = rma;
  for (let i = period; i < n; i += 1) {
    rma = (rma * (period - 1) + tr[i]) / period;
    out[i] = rma;
  }
  return out;
}

export function calcSuperTrend(
  bars: ChartV2Bar[],
  period = 10,
  mult = 3.0
): SuperTrendResult {
  const n = bars.length;
  const line: Array<number | null> = new Array(n).fill(null);
  const direction: Array<1 | -1 | 0> = new Array(n).fill(0);
  const flipSignals: Array<{ idx: number; dir: 1 | -1; price: number }> = [];
  if (n < period + 2) return { line, direction, flipSignals };

  const atr = calcWilderATR(bars, period);
  const finalUpper: number[] = new Array(n).fill(NaN);
  const finalLower: number[] = new Array(n).fill(NaN);

  for (let i = 0; i < n; i += 1) {
    const a = atr[i];
    if (a === null || !Number.isFinite(a)) continue;
    const hl2 = (bars[i].high + bars[i].low) * 0.5;
    const basicUpper = hl2 + mult * a;
    const basicLower = hl2 - mult * a;

    if (!Number.isFinite(finalUpper[i - 1])) {
      finalUpper[i] = basicUpper;
      finalLower[i] = basicLower;
      const initDir: 1 | -1 = bars[i].close >= hl2 ? 1 : -1;
      direction[i] = initDir;
      line[i] = initDir === 1 ? finalLower[i] : finalUpper[i];
      continue;
    }

    const prevClose = bars[i - 1].close;
    finalUpper[i] =
      basicUpper < finalUpper[i - 1] || prevClose > finalUpper[i - 1]
        ? basicUpper
        : finalUpper[i - 1];
    finalLower[i] =
      basicLower > finalLower[i - 1] || prevClose < finalLower[i - 1]
        ? basicLower
        : finalLower[i - 1];

    const prevDir = direction[i - 1] === -1 ? -1 : 1;
    let curDir: 1 | -1 = prevDir;
    if (prevDir === 1 && bars[i].close < finalLower[i]) {
      curDir = -1;
    } else if (prevDir === -1 && bars[i].close > finalUpper[i]) {
      curDir = 1;
    }

    direction[i] = curDir;
    line[i] = curDir === 1 ? finalLower[i] : finalUpper[i];

    if (curDir !== prevDir) {
      flipSignals.push({
        idx: i,
        dir: curDir,
        price: curDir === 1 ? finalLower[i] : finalUpper[i],
      });
    }
  }

  return { line, direction, flipSignals };
}

/* ============================================================================
 * 2. VPVR (Visible Range Volume Profile + POC + 70% Value Area)
 * ========================================================================== */

export interface VpvrBin {
  priceLow: number;
  priceHigh: number;
  priceMid: number;
  upVol: number;
  downVol: number;
  totalVol: number;
  inValueArea: boolean;
  isPoc: boolean;
}

export interface VpvrResult {
  bins: VpvrBin[];
  pocPrice: number | null;
  vahPrice: number | null;
  valPrice: number | null;
  maxBinVol: number;
  totalVol: number;
}

export function calcVisibleVpvr(
  bars: ChartV2Bar[],
  startIdx: number,
  endIdx: number,
  numBins = 36
): VpvrResult {
  const empty: VpvrResult = {
    bins: [],
    pocPrice: null,
    vahPrice: null,
    valPrice: null,
    maxBinVol: 0,
    totalVol: 0,
  };
  if (bars.length === 0) return empty;
  const s = Math.max(0, Math.min(bars.length - 1, Math.floor(startIdx)));
  const e = Math.max(s, Math.min(bars.length - 1, Math.ceil(endIdx)));

  let minP = Infinity;
  let maxP = -Infinity;
  let totalVol = 0;
  for (let i = s; i <= e; i += 1) {
    const b = bars[i];
    const v = Math.max(0, Number(b.volume) || 0);
    if (v <= 0) continue;
    if (b.low < minP) minP = b.low;
    if (b.high > maxP) maxP = b.high;
    totalVol += v;
  }

  if (totalVol <= 0 || !Number.isFinite(minP) || !Number.isFinite(maxP) || maxP <= minP) {
    return empty;
  }

  const count = Math.max(12, Math.min(60, numBins));
  const step = (maxP - minP) / count;
  const upVols = new Array<number>(count).fill(0);
  const downVols = new Array<number>(count).fill(0);

  for (let i = s; i <= e; i += 1) {
    const b = bars[i];
    const v = Math.max(0, Number(b.volume) || 0);
    if (v <= 0) continue;
    const isUp = b.close >= b.open;
    const loIdx = Math.max(0, Math.min(count - 1, Math.floor((b.low - minP) / step)));
    const hiIdx = Math.max(loIdx, Math.min(count - 1, Math.floor((b.high - minP) / step)));
    const spanBins = hiIdx - loIdx + 1;
    const share = v / spanBins;
    for (let k = loIdx; k <= hiIdx; k += 1) {
      if (isUp) upVols[k] += share;
      else downVols[k] += share;
    }
  }

  let pocIdx = 0;
  let maxBinVol = 0;
  const totals = new Array<number>(count).fill(0);
  for (let k = 0; k < count; k += 1) {
    const tv = upVols[k] + downVols[k];
    totals[k] = tv;
    if (tv > maxBinVol) {
      maxBinVol = tv;
      pocIdx = k;
    }
  }
  if (maxBinVol <= 0) return empty;

  // 70% Value Area expansion outward from POC
  const inVa = new Array<boolean>(count).fill(false);
  inVa[pocIdx] = true;
  let accVol = totals[pocIdx];
  const targetVol = totalVol * 0.7;
  let loPtr = pocIdx - 1;
  let hiPtr = pocIdx + 1;
  while (accVol < targetVol && (loPtr >= 0 || hiPtr < count)) {
    const leftVol = loPtr >= 0 ? totals[loPtr] : -1;
    const rightVol = hiPtr < count ? totals[hiPtr] : -1;
    if (rightVol >= leftVol && hiPtr < count) {
      inVa[hiPtr] = true;
      accVol += totals[hiPtr];
      hiPtr += 1;
    } else if (loPtr >= 0) {
      inVa[loPtr] = true;
      accVol += totals[loPtr];
      loPtr -= 1;
    } else {
      break;
    }
  }

  let valIdx = pocIdx;
  let vahIdx = pocIdx;
  for (let k = 0; k < count; k += 1) {
    if (inVa[k]) {
      valIdx = k;
      break;
    }
  }
  for (let k = count - 1; k >= 0; k -= 1) {
    if (inVa[k]) {
      vahIdx = k;
      break;
    }
  }

  const bins: VpvrBin[] = [];
  for (let k = 0; k < count; k += 1) {
    const priceLow = minP + k * step;
    const priceHigh = priceLow + step;
    bins.push({
      priceLow,
      priceHigh,
      priceMid: (priceLow + priceHigh) * 0.5,
      upVol: upVols[k],
      downVol: downVols[k],
      totalVol: totals[k],
      inValueArea: inVa[k],
      isPoc: k === pocIdx,
    });
  }

  return {
    bins,
    pocPrice: bins[pocIdx].priceMid,
    vahPrice: bins[vahIdx].priceHigh,
    valPrice: bins[valIdx].priceLow,
    maxBinVol,
    totalVol,
  };
}

/* ============================================================================
 * 3. SMC / ICT Smart Money Concepts (Order Blocks + FVG + BOS / CHoCH)
 *    Strictly causal: pivot at p = i - swingLen confirmed only once bar i closes.
 * ========================================================================== */

export interface SmcBreakEvent {
  kind: "BOS" | "CHoCH";
  dir: 1 | -1;
  fromIdx: number;
  toIdx: number;
  price: number;
}

export interface SmcOrderBlock {
  dir: 1 | -1;
  startIdx: number;
  top: number;
  bottom: number;
  mitigated: boolean;
}

export interface SmcFvgZone {
  dir: 1 | -1;
  startIdx: number;
  top: number;
  bottom: number;
  mitigated: boolean;
}

export interface SmcResult {
  breaks: SmcBreakEvent[];
  orderBlocks: SmcOrderBlock[];
  fvgs: SmcFvgZone[];
}

export function calcSmcStructure(bars: ChartV2Bar[], swingLen = 5): SmcResult {
  const n = bars.length;
  if (n < swingLen * 2 + 4) {
    return { breaks: [], orderBlocks: [], fvgs: [] };
  }

  const atr = calcWilderATR(bars, 14);
  const breaks: SmcBreakEvent[] = [];
  const rawObs: SmcOrderBlock[] = [];
  const rawFvgs: SmcFvgZone[] = [];

  let lastSwingHigh: { idx: number; price: number; broken: boolean } | null = null;
  let lastSwingLow: { idx: number; price: number; broken: boolean } | null = null;
  let trend: 1 | -1 | 0 = 0;

  for (let i = swingLen * 2; i < n; i += 1) {
    // 1) Check newly confirmed causal pivot at p = i - swingLen
    const p = i - swingLen;
    let isPivotHigh = true;
    let isPivotLow = true;
    const pHi = bars[p].high;
    const pLo = bars[p].low;
    for (let k = p - swingLen; k <= p + swingLen; k += 1) {
      if (k === p) continue;
      if (bars[k].high >= pHi) isPivotHigh = false;
      if (bars[k].low <= pLo) isPivotLow = false;
      if (!isPivotHigh && !isPivotLow) break;
    }
    if (isPivotHigh) {
      lastSwingHigh = { idx: p, price: pHi, broken: false };
    }
    if (isPivotLow) {
      lastSwingLow = { idx: p, price: pLo, broken: false };
    }

    const cur = bars[i];

    // 2) Mitigate existing OBs & FVGs causally
    for (let m = 0; m < rawObs.length; m += 1) {
      const ob = rawObs[m];
      if (ob.mitigated) continue;
      if (ob.dir === 1 && cur.close < ob.bottom) ob.mitigated = true;
      else if (ob.dir === -1 && cur.close > ob.top) ob.mitigated = true;
    }
    for (let m = 0; m < rawFvgs.length; m += 1) {
      const f = rawFvgs[m];
      if (f.mitigated) continue;
      if (f.dir === 1 && cur.low <= f.bottom) f.mitigated = true;
      else if (f.dir === -1 && cur.high >= f.top) f.mitigated = true;
    }

    // 3) Structure Break (BOS / CHoCH) + Order Block detection
    if (lastSwingHigh && !lastSwingHigh.broken && cur.close > lastSwingHigh.price) {
      lastSwingHigh.broken = true;
      const kind: "BOS" | "CHoCH" = trend === -1 ? "CHoCH" : "BOS";
      trend = 1;
      breaks.push({
        kind,
        dir: 1,
        fromIdx: lastSwingHigh.idx,
        toIdx: i,
        price: lastSwingHigh.price,
      });
      // Find last bearish candle in the pullback before breakout as Bullish OB
      const searchStart = Math.max(0, lastSwingLow ? lastSwingLow.idx - 2 : lastSwingHigh.idx);
      let obIdx = -1;
      for (let j = i - 1; j >= searchStart; j -= 1) {
        if (bars[j].close < bars[j].open) {
          obIdx = j;
          break;
        }
      }
      if (obIdx >= 0) {
        rawObs.push({
          dir: 1,
          startIdx: obIdx,
          top: Math.max(bars[obIdx].open, bars[obIdx].close),
          bottom: bars[obIdx].low,
          mitigated: false,
        });
      }
    }

    if (lastSwingLow && !lastSwingLow.broken && cur.close < lastSwingLow.price) {
      lastSwingLow.broken = true;
      const kind: "BOS" | "CHoCH" = trend === 1 ? "CHoCH" : "BOS";
      trend = -1;
      breaks.push({
        kind,
        dir: -1,
        fromIdx: lastSwingLow.idx,
        toIdx: i,
        price: lastSwingLow.price,
      });
      // Find last bullish candle before breakdown as Bearish OB
      const searchStart = Math.max(0, lastSwingHigh ? lastSwingHigh.idx - 2 : lastSwingLow.idx);
      let obIdx = -1;
      for (let j = i - 1; j >= searchStart; j -= 1) {
        if (bars[j].close > bars[j].open) {
          obIdx = j;
          break;
        }
      }
      if (obIdx >= 0) {
        rawObs.push({
          dir: -1,
          startIdx: obIdx,
          top: bars[obIdx].high,
          bottom: Math.min(bars[obIdx].open, bars[obIdx].close),
          mitigated: false,
        });
      }
    }

    // 4) Fair Value Gap (FVG) detection with ATR noise filter
    if (i >= 2) {
      const a = atr[i] ?? Math.max(cur.high - cur.low, cur.close * 0.004);
      const minGap = a * 0.40;
      const b2 = bars[i - 2];
      if (cur.low > b2.high && cur.low - b2.high >= minGap) {
        rawFvgs.push({
          dir: 1,
          startIdx: i - 1,
          top: cur.low,
          bottom: b2.high,
          mitigated: false,
        });
      } else if (cur.high < b2.low && b2.low - cur.high >= minGap) {
        rawFvgs.push({
          dir: -1,
          startIdx: i - 1,
          top: b2.low,
          bottom: cur.high,
          mitigated: false,
        });
      }
    }
  }

  // Keep chart crisp: latest unmitigated OBs (max 2 bull + 2 bear) & FVGs (max 2 bull + 2 bear)
  const bullObs = rawObs.filter((o) => !o.mitigated && o.dir === 1).slice(-2);
  const bearObs = rawObs.filter((o) => !o.mitigated && o.dir === -1).slice(-2);
  const bullFvgs = rawFvgs.filter((f) => !f.mitigated && f.dir === 1).slice(-2);
  const bearFvgs = rawFvgs.filter((f) => !f.mitigated && f.dir === -1).slice(-2);

  return {
    breaks: breaks.slice(-16),
    orderBlocks: [...bullObs, ...bearObs],
    fvgs: [...bullFvgs, ...bearFvgs],
  };
}

/* ============================================================================
 * 4. TTM Squeeze Momentum (LazyBear Canonical: BB 20/2.0 vs KC 20/1.5)
 * ========================================================================== */

export interface TtmSqueezeResult {
  momentum: Array<number | null>;
  squeezeOn: boolean[]; // true = BB inside KC (red/black dot: coiling!)
  squeezeOff: boolean[]; // true = BB outside KC (green dot: fired!)
}

export function calcTtmSqueeze(
  bars: ChartV2Bar[],
  length = 20,
  bbMult = 2.0,
  kcMult = 1.5
): TtmSqueezeResult {
  const n = bars.length;
  const momentum: Array<number | null> = new Array(n).fill(null);
  const squeezeOn = new Array<boolean>(n).fill(false);
  const squeezeOff = new Array<boolean>(n).fill(false);
  if (n < length) return { momentum, squeezeOn, squeezeOff };

  const closes = bars.map((b) => b.close);
  const smaClose = calcSMA(closes, length);

  const tr = new Array<number>(n);
  for (let i = 0; i < n; i += 1) {
    if (i === 0) tr[i] = bars[i].high - bars[i].low;
    else {
      const pc = bars[i - 1].close;
      tr[i] = Math.max(
        bars[i].high - bars[i].low,
        Math.abs(bars[i].high - pc),
        Math.abs(bars[i].low - pc)
      );
    }
  }
  const kcRangeMa = calcSMA(tr, length);

  // Delta series for OLS Linear Regression
  const delta = new Array<number>(n).fill(NaN);
  for (let i = length - 1; i < n; i += 1) {
    const m = smaClose[i];
    const r = kcRangeMa[i];
    if (m === null || r === null) continue;

    // BB standard deviation & highest/lowest in window
    let sq = 0;
    let hh = -Infinity;
    let ll = Infinity;
    for (let j = i - length + 1; j <= i; j += 1) {
      const d = closes[j] - m;
      sq += d * d;
      if (bars[j].high > hh) hh = bars[j].high;
      if (bars[j].low < ll) ll = bars[j].low;
    }
    const sd = Math.sqrt(sq / length);
    const upperBB = m + bbMult * sd;
    const lowerBB = m - bbMult * sd;
    const upperKC = m + kcMult * r;
    const lowerKC = m - kcMult * r;

    squeezeOn[i] = lowerBB > lowerKC && upperBB < upperKC;
    squeezeOff[i] = lowerBB < lowerKC && upperBB > upperKC;

    const midHL = (hh + ll) * 0.5;
    delta[i] = closes[i] - (midHL + m) * 0.5;
  }

  // Exact OLS Linear Regression value at end of window (x = 0..length-1, eval at x = length-1)
  const sumX = ((length - 1) * length) / 2;
  const sumX2 = ((length - 1) * length * (2 * length - 1)) / 6;
  const denom = length * sumX2 - sumX * sumX;

  for (let i = length * 2 - 2; i < n; i += 1) {
    let sumY = 0;
    let sumXY = 0;
    let valid = true;
    for (let k = 0; k < length; k += 1) {
      const y = delta[i - length + 1 + k];
      if (!Number.isFinite(y)) {
        valid = false;
        break;
      }
      sumY += y;
      sumXY += k * y;
    }
    if (!valid || denom === 0) continue;
    const slope = (length * sumXY - sumX * sumY) / denom;
    const intercept = (sumY - slope * sumX) / length;
    momentum[i] = intercept + slope * (length - 1);
  }

  return { momentum, squeezeOn, squeezeOff };
}

/* ============================================================================
 * 5. WaveTrend / Market Cipher B (VuManChu Open-Source Canonical)
 * ========================================================================== */

export interface WaveTrendCipherResult {
  wt1: Array<number | null>;
  wt2: Array<number | null>;
  vwapDiff: Array<number | null>;
  mfi: Array<number | null>;
  buyDots: Array<{ idx: number; val: number; strong: boolean }>;
  sellDots: Array<{ idx: number; val: number; strong: boolean }>;
}

export function calcWaveTrendCipher(
  bars: ChartV2Bar[],
  channelLen = 9,
  avgLen = 12,
  maLen = 3
): WaveTrendCipherResult {
  const n = bars.length;
  if (n < 10) {
    return {
      wt1: new Array(n).fill(null),
      wt2: new Array(n).fill(null),
      vwapDiff: new Array(n).fill(null),
      mfi: new Array(n).fill(null),
      buyDots: [],
      sellDots: [],
    };
  }

  const hlc3 = bars.map((b) => (b.high + b.low + b.close) / 3);
  const esa = calcEMA(hlc3, channelLen);
  const absDiff = hlc3.map((v, i) => Math.abs(v - (esa[i] ?? v)));
  const de = calcEMA(absDiff, channelLen);

  const ci = hlc3.map((v, i) => {
    const d = de[i] ?? 0;
    const e = esa[i] ?? v;
    return d > 1e-9 ? (v - e) / (0.015 * d) : 0;
  });

  const wt1Raw = calcEMA(ci, avgLen);
  const wt1Nums = wt1Raw.map((v) => v ?? 0);
  const wt2Raw = calcSMA(wt1Nums, maLen);

  // VuManChu pure-price Money Flow wave (works across all sessions without zero-vol issues)
  const rawBodyFlow = bars.map((b) => {
    const rng = Math.max(b.high - b.low, b.close * 1e-4, 1e-9);
    return ((b.close - b.open) / rng) * 150;
  });
  const mfiRaw = calcSMA(rawBodyFlow, Math.min(60, Math.max(14, Math.floor(n / 3))));
  const mfi = mfiRaw.map((v) => (v !== null ? Math.max(-65, Math.min(65, v - 2.5)) : null));

  const vwapDiff: Array<number | null> = new Array(n).fill(null);
  const buyDots: Array<{ idx: number; val: number; strong: boolean }> = [];
  const sellDots: Array<{ idx: number; val: number; strong: boolean }> = [];

  for (let i = 0; i < n; i += 1) {
    const a = wt1Raw[i];
    const b = wt2Raw[i];
    if (a !== null && b !== null) {
      vwapDiff[i] = a - b;
      if (i > 0) {
        const pa = wt1Raw[i - 1];
        const pb = wt2Raw[i - 1];
        if (pa !== null && pb !== null) {
          // Bullish cross in oversold region
          if (pa <= pb && a > b && b <= -35) {
            buyDots.push({ idx: i, val: b, strong: b <= -53 });
          }
          // Bearish cross in overbought region
          if (pa >= pb && a < b && b >= 35) {
            sellDots.push({ idx: i, val: b, strong: b >= 53 });
          }
        }
      }
    }
  }

  return {
    wt1: wt1Raw,
    wt2: wt2Raw,
    vwapDiff,
    mfi,
    buyDots,
    sellDots,
  };
}
