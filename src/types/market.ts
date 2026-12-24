export type ChartTimeframe = "1m" | "5m" | "15m" | "45m" | "1h" | "4h" | "1d";

export type MultiLayoutMode = "1x1" | "1x2" | "2x1" | "2x2";

export type PriceColorScheme = "green_up" | "red_up";

export type UiLang = "zh" | "en";

export interface ChartV2Bar {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface LiveTickerQuote {
  symbol: string;
  price: number;
  changePct: number | null;
  source: "binance_spot" | "yahoo_local";
  updatedAt: number;
}
