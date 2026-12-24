import type { ChartTimeframe, ChartV2Bar, LiveTickerQuote } from "../types/market";

const BINANCE_VISION_BASE = "https://data-api.binance.vision";

const KNOWN_CRYPTO_BASES = new Set([
  "BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "ADA", "AVAX", "LINK", "DOT",
  "SUI", "APT", "ARB", "OP", "NEAR", "UNI", "AAVE", "LTC", "BCH", "ZEC",
  "XMR", "PEPE", "SHIB", "TON", "TRX", "HBAR", "FIL", "ATOM", "INJ", "TAO",
  "FET", "RENDER", "WIF", "BONK", "SEI", "TIA", "ENA", "ONDO", "PENDLE",
]);

export function normalizeSymbolInput(raw: string): string {
  const clean = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!clean) return "BTC-USD";
  if (clean.endsWith("USDT") && clean.length > 4) {
    return `${clean.slice(0, -4)}-USD`;
  }
  if (clean.endsWith("/USD") || clean.endsWith("/USDT")) {
    return `${clean.split("/")[0]}-USD`;
  }
  if (KNOWN_CRYPTO_BASES.has(clean)) {
    return `${clean}-USD`;
  }
  return clean;
}

export function isCryptoPair(symbol: string): boolean {
  const u = symbol.trim().toUpperCase();
  return u.endsWith("-USD") || u.endsWith("USDT") || KNOWN_CRYPTO_BASES.has(u);
}

export function toBinancePair(symbol: string): string {
  const u = normalizeSymbolInput(symbol);
  if (u.endsWith("-USD")) return `${u.slice(0, -4)}USDT`;
  if (u.endsWith("USDT")) return u;
  return `${u}USDT`;
}

export function formatUtcTimestamp(ms: number, isDaily: boolean): string {
  const d = new Date(ms);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  if (isDaily) return `${yyyy}-${mm}-${dd}`;
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
}

export function aggregate15mTo45m(bars15m: ChartV2Bar[]): ChartV2Bar[] {
  if (!bars15m.length) return [];
  const buckets = new Map<number, ChartV2Bar[]>();
  const slotMs = 45 * 60_000;
  for (const bar of bars15m) {
    const iso = bar.time.includes("T") ? bar.time : bar.time.replace(" ", "T");
    const ms = Date.parse(iso.endsWith("Z") ? iso : `${iso}Z`);
    if (!Number.isFinite(ms)) continue;
    const key = Math.floor(ms / slotMs) * slotMs;
    const list = buckets.get(key);
    if (list) list.push(bar);
    else buckets.set(key, [bar]);
  }
  const keys = Array.from(buckets.keys()).sort((a, b) => a - b);
  return keys.map((k) => {
    const g = buckets.get(k)!;
    let hi = -Infinity;
    let lo = Infinity;
    let vol = 0;
    for (const b of g) {
      if (b.high > hi) hi = b.high;
      if (b.low < lo) lo = b.low;
      vol += b.volume;
    }
    return {
      time: g[0].time,
      open: g[0].open,
      high: Number.isFinite(hi) ? hi : g[0].high,
      low: Number.isFinite(lo) ? lo : g[0].low,
      close: g[g.length - 1].close,
      volume: vol,
    };
  });
}

// Simple shared memory cache + in-flight dedup (so 15m and 45m panes share 1 fetch)
interface CacheEntry<T> {
  ts: number;
  data: T;
}

const BAR_CACHE = new Map<string, CacheEntry<ChartV2Bar[]>>();
const INFLIGHT_BARS = new Map<string, Promise<ChartV2Bar[]>>();

function ttlForTf(tf: ChartTimeframe): number {
  if (tf === "1m") return 8_000;
  if (tf === "5m") return 14_000;
  if (tf === "15m" || tf === "45m") return 25_000;
  if (tf === "1h" || tf === "4h") return 60_000;
  return 180_000;
}

export function clearBarCache(symbol: string, tf: ChartTimeframe): void {
  const norm = normalizeSymbolInput(symbol);
  const fetchTf = tf === "45m" ? "15m" : tf;
  const key = `${norm}:${fetchTf}`;
  BAR_CACHE.delete(key);
  INFLIGHT_BARS.delete(key);
}

async function fetchBinanceKlines(symbol: string, fetchTf: Exclude<ChartTimeframe, "45m">): Promise<ChartV2Bar[]> {
  const pair = toBinancePair(symbol);
  const limit = fetchTf === "15m" ? 450 : 320;
  const url = `${BINANCE_VISION_BASE}/api/v3/klines?symbol=${encodeURIComponent(pair)}&interval=${fetchTf}&limit=${limit}`;
  const resp = await fetch(url, { cache: "no-store" });
  if (!resp.ok) {
    throw new Error(`Binance API HTTP ${resp.status} (${pair})`);
  }
  const rows = (await resp.json()) as unknown[];
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error(`No kline data for ${pair}`);
  }
  const isDaily = fetchTf === "1d";
  const out: ChartV2Bar[] = [];
  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 6) continue;
    const ms = Number(row[0]);
    const open = Number(row[1]);
    const high = Number(row[2]);
    const low = Number(row[3]);
    const close = Number(row[4]);
    const volume = Number(row[5]);
    if (!Number.isFinite(ms) || !Number.isFinite(close) || close <= 0) continue;
    out.push({
      time: formatUtcTimestamp(ms, isDaily),
      open,
      high,
      low,
      close,
      volume: Number.isFinite(volume) ? volume : 0,
    });
  }
  return out;
}

async function fetchYahooLocalKlines(symbol: string, fetchTf: Exclude<ChartTimeframe, "45m">): Promise<ChartV2Bar[]> {
  const url = `/api/yahoo/klines?symbol=${encodeURIComponent(symbol)}&tf=${encodeURIComponent(fetchTf)}`;
  let resp: Response;
  try {
    resp = await fetch(url, { cache: "no-store" });
  } catch {
    throw new Error(
      `US stock "${symbol}" requires local Yahoo proxy. Run: python server/yahoo_proxy.py (or switch to crypto like BTC-USD / ETH-USD / SOL-USD).`
    );
  }
  if (!resp.ok) {
    if (resp.status === 500 || resp.status === 502 || resp.status === 504 || resp.status === 404) {
      throw new Error(
        `US stock "${symbol}" needs the optional local proxy: run "python server/yahoo_proxy.py" in a second terminal (crypto works out of the box!).`
      );
    }
    throw new Error(`Yahoo proxy HTTP ${resp.status} for ${symbol}`);
  }
  const doc = (await resp.json()) as { bars?: ChartV2Bar[]; error?: string };
  if (!doc || !Array.isArray(doc.bars) || doc.bars.length === 0) {
    throw new Error(doc?.error || `No bars returned for ${symbol}`);
  }
  return doc.bars;
}

export async function fetchBars(symbol: string, tf: ChartTimeframe, force = false): Promise<ChartV2Bar[]> {
  const norm = normalizeSymbolInput(symbol);
  const fetchTf: Exclude<ChartTimeframe, "45m"> = tf === "45m" ? "15m" : tf;
  const key = `${norm}:${fetchTf}`;
  const ttl = ttlForTf(tf);

  if (!force) {
    const cached = BAR_CACHE.get(key);
    if (cached && Date.now() - cached.ts < ttl) {
      return tf === "45m" ? aggregate15mTo45m(cached.data) : cached.data;
    }
  } else {
    BAR_CACHE.delete(key);
    INFLIGHT_BARS.delete(key);
  }

  let promise = INFLIGHT_BARS.get(key);
  if (!promise) {
    promise = (isCryptoPair(norm) ? fetchBinanceKlines(norm, fetchTf) : fetchYahooLocalKlines(norm, fetchTf))
      .then((bars) => {
        BAR_CACHE.set(key, { ts: Date.now(), data: bars });
        return bars;
      })
      .finally(() => {
        if (INFLIGHT_BARS.get(key) === promise) {
          INFLIGHT_BARS.delete(key);
        }
      });
    INFLIGHT_BARS.set(key, promise);
  }

  const rawBars = await promise;
  return tf === "45m" ? aggregate15mTo45m(rawBars) : rawBars;
}

export async function fetchLiveTickQuote(symbol: string): Promise<LiveTickerQuote | null> {
  const norm = normalizeSymbolInput(symbol);
  try {
    if (isCryptoPair(norm)) {
      const pair = toBinancePair(norm);
      const resp = await fetch(
        `${BINANCE_VISION_BASE}/api/v3/ticker/24hr?symbol=${encodeURIComponent(pair)}`,
        { cache: "no-store" }
      );
      if (!resp.ok) return null;
      const doc = (await resp.json()) as { lastPrice?: string; priceChangePercent?: string };
      const px = Number(doc.lastPrice);
      const chg = Number(doc.priceChangePercent);
      if (!Number.isFinite(px) || px <= 0) return null;
      return {
        symbol: norm,
        price: px,
        changePct: Number.isFinite(chg) ? chg : null,
        source: "binance_spot",
        updatedAt: Date.now(),
      };
    }

    const resp = await fetch(`/api/yahoo/quote?symbol=${encodeURIComponent(norm)}`, { cache: "no-store" });
    if (!resp.ok) return null;
    const doc = (await resp.json()) as { price?: number; changePct?: number | null };
    if (typeof doc.price !== "number" || !Number.isFinite(doc.price) || doc.price <= 0) return null;
    return {
      symbol: norm,
      price: doc.price,
      changePct: typeof doc.changePct === "number" ? doc.changePct : null,
      source: "yahoo_local",
      updatedAt: Date.now(),
    };
  } catch {
    return null;
  }
}

export function getDecimalsForPrice(price: number | null | undefined): number {
  if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) return 2;
  if (price < 0.01) return 6;
  if (price < 1) return 4;
  if (price < 10) return 3;
  return 2;
}
