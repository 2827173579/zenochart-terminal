#!/usr/bin/env python3
"""
Optional local US-stock Yahoo Finance proxy for ZenoChart Terminal.
Zero third-party dependencies (Python 3.9+ stdlib only).

Usage:
    python server/yahoo_proxy.py
Then open http://localhost:5178 and type QQQ, NVDA, TSLA, AAPL, IBIT, etc.
"""
from __future__ import annotations

import json
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST = "127.0.0.1"
PORT = 8799

TF_MAP = {
    "1m": ("1m", "5d"),
    "5m": ("5m", "1mo"),
    "15m": ("15m", "1mo"),
    "1h": ("60m", "6mo"),
    "4h": ("60m", "1y"),
    "1d": ("1d", "2y"),
}


def _fetch_yahoo_chart(symbol: str, interval: str, rng: str) -> dict:
    url = (
        f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(symbol)}"
        f"?interval={interval}&range={rng}&includePrePost=true"
    )
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (ZenoChart-Open/1.0)"})
    with urllib.request.urlopen(req, timeout=12) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _agg_1h_to_4h(bars: list[dict]) -> list[dict]:
    out = []
    for i in range(0, len(bars), 4):
        g = bars[i : i + 4]
        if not g:
            continue
        out.append({
            "time": g[0]["time"],
            "open": g[0]["open"],
            "high": max(x["high"] for x in g),
            "low": min(x["low"] for x in g),
            "close": g[-1]["close"],
            "volume": sum(x["volume"] for x in g),
        })
    return out


class YahooProxyHandler(BaseHTTPRequestHandler):
    def _send_json(self, code: int, payload: dict) -> None:
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        qs = urllib.parse.parse_qs(parsed.query)
        sym = (qs.get("symbol") or [""])[0].strip().upper()
        if not sym or len(sym) > 12:
            self._send_json(400, {"error": "Invalid symbol"})
            return

        try:
            if parsed.path == "/api/yahoo/quote":
                doc = _fetch_yahoo_chart(sym, "1m", "1d")
                meta = doc["chart"]["result"][0].get("meta") or {}
                px = meta.get("regularMarketPrice") or meta.get("postMarketPrice") or meta.get("preMarketPrice")
                prev = meta.get("chartPreviousClose") or meta.get("previousClose")
                chg = ((px / prev) - 1.0) * 100.0 if (px and prev and prev > 0) else None
                self._send_json(200, {"symbol": sym, "price": px, "changePct": round(chg, 2) if chg is not None else None})
                return

            if parsed.path == "/api/yahoo/klines":
                tf = (qs.get("tf") or ["15m"])[0].strip().lower()
                iv, rng = TF_MAP.get(tf, ("15m", "1mo"))
                doc = _fetch_yahoo_chart(sym, iv, rng)
                r0 = doc["chart"]["result"][0]
                ts_list = r0.get("timestamp") or []
                q = r0["indicators"]["quote"][0]
                opens, highs, lows, closes, vols = q["open"], q["high"], q["low"], q["close"], q["volume"]
                is_daily = tf == "1d"
                bars = []
                for i, t in enumerate(ts_list):
                    o, h, l, c = opens[i], highs[i], lows[i], closes[i]
                    v = vols[i] if i < len(vols) and vols[i] is not None else 0
                    if o is None or h is None or l is None or c is None or c <= 0:
                        continue
                    dt = datetime.fromtimestamp(int(t), tz=timezone.utc)
                    t_str = dt.strftime("%Y-%m-%d") if is_daily else dt.strftime("%Y-%m-%d %H:%M")
                    bars.append({
                        "time": t_str,
                        "open": round(float(o), 4),
                        "high": round(float(h), 4),
                        "low": round(float(l), 4),
                        "close": round(float(c), 4),
                        "volume": float(v or 0),
                    })
                if tf == "4h":
                    bars = _agg_1h_to_4h(bars)
                self._send_json(200, {"symbol": sym, "tf": tf, "bars": bars[-360:]})
                return

            self._send_json(404, {"error": "Not found"})
        except Exception as exc:
            self._send_json(502, {"error": f"Yahoo fetch error: {exc}"})

    def log_message(self, format: str, *args) -> None:  # noqa: A002
        return


if __name__ == "__main__":
    print(f"[ZenoChart] Local US-Stock Yahoo proxy running on http://{HOST}:{PORT}")
    ThreadingHTTPServer((HOST, PORT), YahooProxyHandler).serve_forever()
