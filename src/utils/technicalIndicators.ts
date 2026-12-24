import type { ChartV2Bar } from "../types/market";

export type SubIndicatorMode =
  | "none"
  | "macd"
  | "rsi"
  | "kdj"
  | "atr"
  | "ttm_squeeze"
  | "wavetrend";

export interface IndicatorSettings {
  ema: boolean;
  emaPeriods: [number, number, number];
  sma: boolean;
  smaPeriods: [number, number];
  boll: boolean;
  bollPeriod: number;
  bollMult: number;
  vwap: boolean;
  vpvr: boolean;
  smc: boolean;
  supertrend: boolean;
  subPane: SubIndicatorMode;
}

export const DEFAULT_INDICATOR_SETTINGS: IndicatorSettings = {
  ema: false,
  emaPeriods: [10, 20, 50],
  sma: false,
  smaPeriods: [20, 60],
  boll: false,
  bollPeriod: 20,
  bollMult: 2,
  vwap: false,
  vpvr: false,
  smc: false,
  supertrend: false,
  subPane: "none",
};

const IND_STORAGE_KEY = "zenochart_indicators_v1";

export function loadIndicatorSettings(): IndicatorSettings {
  try {
    const raw = localStorage.getItem(IND_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_INDICATOR_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<IndicatorSettings>;
    return {
      ...DEFAULT_INDICATOR_SETTINGS,
      ...parsed,
      emaPeriods:
        Array.isArray(parsed.emaPeriods) && parsed.emaPeriods.length === 3
          ? [
              Math.max(2, Math.min(300, Number(parsed.emaPeriods[0]) || 10)),
              Math.max(2, Math.min(300, Number(parsed.emaPeriods[1]) || 20)),
              Math.max(2, Math.min(300, Number(parsed.emaPeriods[2]) || 50)),
            ]
          : DEFAULT_INDICATOR_SETTINGS.emaPeriods,
      smaPeriods:
        Array.isArray(parsed.smaPeriods) && parsed.smaPeriods.length === 2
          ? [
              Math.max(2, Math.min(300, Number(parsed.smaPeriods[0]) || 20)),
              Math.max(2, Math.min(300, Number(parsed.smaPeriods[1]) || 60)),
            ]
          : DEFAULT_INDICATOR_SETTINGS.smaPeriods,
      bollPeriod: Math.max(5, Math.min(100, Number(parsed.bollPeriod) || 20)),
      bollMult: Math.max(1, Math.min(4, Number(parsed.bollMult) || 2)),
      vpvr: Boolean(parsed.vpvr),
      smc: Boolean(parsed.smc),
      supertrend: Boolean(parsed.supertrend),
      subPane:
        parsed.subPane === "macd" ||
        parsed.subPane === "rsi" ||
        parsed.subPane === "kdj" ||
        parsed.subPane === "atr" ||
        parsed.subPane === "ttm_squeeze" ||
        parsed.subPane === "wavetrend"
          ? parsed.subPane
          : "none",
    };
  } catch {
    return { ...DEFAULT_INDICATOR_SETTINGS };
  }
}

export function saveIndicatorSettings(next: IndicatorSettings): void {
  try {
    localStorage.setItem(IND_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function calcEMA(values: number[], period: number): Array<number | null> {
  const n = values.length;
  const out: Array<number | null> = new Array(n).fill(null);
  if (n === 0 || period < 1) return out;
  const k = 2 / (period + 1);
  let ema = values[0];
  out[0] = ema;
  for (let i = 1; i < n; i += 1) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

export function calcSMA(values: number[], period: number): Array<number | null> {
  const n = values.length;
  const out: Array<number | null> = new Array(n).fill(null);
  if (n === 0 || period < 1) return out;
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

export function calcBOLL(
  values: number[],
  period = 20,
  mult = 2
): { upper: Array<number | null>; mid: Array<number | null>; lower: Array<number | null> } {
  const mid = calcSMA(values, period);
  const upper: Array<number | null> = new Array(values.length).fill(null);
  const lower: Array<number | null> = new Array(values.length).fill(null);
  for (let i = period - 1; i < values.length; i += 1) {
    const m = mid[i];
    if (m === null) continue;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j += 1) {
      const d = values[j] - m;
      sq += d * d;
    }
    const sd = Math.sqrt(sq / period);
    upper[i] = m + mult * sd;
    lower[i] = m - mult * sd;
  }
  return { upper, mid, lower };
}

export function calcVWAP(bars: ChartV2Bar[]): Array<number | null> {
  const out: Array<number | null> = new Array(bars.length).fill(null);
  let cumPV = 0;
  let cumV = 0;
  let prevDay = "";
  for (let i = 0; i < bars.length; i += 1) {
    const b = bars[i];
    const dayKey = String(b.time || "").slice(0, 10);
    // 分时图按交易日重置 VWAP；日线图滚动 20 日锚定 VWAP
    if (b.time.length > 10 && dayKey !== prevDay) {
      cumPV = 0;
      cumV = 0;
      prevDay = dayKey;
    }
    const tp = (b.high + b.low + b.close) / 3;
    const v = Math.max(0, b.volume || 0);
    cumPV += tp * v;
    cumV += v;
    out[i] = cumV > 0 ? cumPV / cumV : tp;
  }
  return out;
}

export function calcMACD(
  closes: number[],
  fast = 12,
  slow = 26,
  signal = 9
): { dif: number[]; dea: number[]; hist: number[] } {
  const emaFast = calcEMA(closes, fast);
  const emaSlow = calcEMA(closes, slow);
  const dif = closes.map((_, i) => (emaFast[i] ?? 0) - (emaSlow[i] ?? 0));
  const deaRaw = calcEMA(dif, signal);
  const dea = deaRaw.map((v) => v ?? 0);
  const hist = dif.map((v, i) => (v - dea[i]) * 2);
  return { dif, dea, hist };
}

export function calcRSI(closes: number[], period = 14): Array<number | null> {
  const n = closes.length;
  const out: Array<number | null> = new Array(n).fill(null);
  if (n <= period) return out;
  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i <= period; i += 1) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) avgGain += diff;
    else avgLoss -= diff;
  }
  avgGain /= period;
  avgLoss /= period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  for (let i = period + 1; i < n; i += 1) {
    const diff = closes[i] - closes[i - 1];
    const g = diff > 0 ? diff : 0;
    const l = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + g) / period;
    avgLoss = (avgLoss * (period - 1) + l) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

export function calcKDJ(
  bars: ChartV2Bar[],
  n = 9
): { k: number[]; d: number[]; j: number[] } {
  const kArr: number[] = [];
  const dArr: number[] = [];
  const jArr: number[] = [];
  let prevK = 50;
  let prevD = 50;
  for (let i = 0; i < bars.length; i += 1) {
    const start = Math.max(0, i - n + 1);
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = start; j <= i; j += 1) {
      if (bars[j].high > hi) hi = bars[j].high;
      if (bars[j].low < lo) lo = bars[j].low;
    }
    const rsv = hi > lo ? ((bars[i].close - lo) / (hi - lo)) * 100 : 50;
    const kVal = (2 / 3) * prevK + (1 / 3) * rsv;
    const dVal = (2 / 3) * prevD + (1 / 3) * kVal;
    const jVal = 3 * kVal - 2 * dVal;
    kArr.push(kVal);
    dArr.push(dVal);
    jArr.push(jVal);
    prevK = kVal;
    prevD = dVal;
  }
  return { k: kArr, d: dArr, j: jArr };
}

export function calcATR(bars: ChartV2Bar[], period = 14): Array<number | null> {
  const n = bars.length;
  const trs: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const b = bars[i];
    if (i === 0) {
      trs.push(b.high - b.low);
    } else {
      const pc = bars[i - 1].close;
      trs.push(Math.max(b.high - b.low, Math.abs(b.high - pc), Math.abs(b.low - pc)));
    }
  }
  return calcSMA(trs, period);
}

export function countActiveIndicators(cfg: IndicatorSettings): number {
  let c = 0;
  if (cfg.ema) c += 1;
  if (cfg.sma) c += 1;
  if (cfg.boll) c += 1;
  if (cfg.vwap) c += 1;
  if (cfg.vpvr) c += 1;
  if (cfg.smc) c += 1;
  if (cfg.supertrend) c += 1;
  if (cfg.subPane !== "none") c += 1;
  return c;
}
