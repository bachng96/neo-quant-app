"""
OKX Public Market Data Client
No API key required for all endpoints used here.
Docs: https://www.okx.com/docs-v5/en/
"""

import httpx
from fastapi import HTTPException

OKX_BASE = "https://www.okx.com"
TIMEOUT = 10.0


class OKXClient:
    def __init__(self):
        self._client = httpx.AsyncClient(
            base_url=OKX_BASE,
            timeout=TIMEOUT,
            headers={
                "User-Agent": "NeoQuant/1.0",
                "Accept": "application/json",
            },
        )

    async def _get(self, path: str, params: dict = None) -> dict:
        try:
            r = await self._client.get(path, params=params or {})
            r.raise_for_status()
            body = r.json()
            if body.get("code") != "0":
                raise HTTPException(
                    status_code=502,
                    detail=f"OKX error {body.get('code')}: {body.get('msg')}",
                )
            return body.get("data", [])
        except httpx.TimeoutException:
            raise HTTPException(status_code=504, detail="OKX API timeout")
        except httpx.HTTPStatusError as e:
            raise HTTPException(status_code=e.response.status_code, detail="OKX HTTP error")

    # ── Ticker ──────────────────────────────────────────────────────────────
    async def get_ticker(self, inst_id: str) -> dict:
        data = await self._get("/api/v5/market/ticker", {"instId": inst_id})
        if not data:
            raise HTTPException(status_code=404, detail=f"Symbol {inst_id} not found")
        t = data[0]
        open_24h = float(t.get("open24h", 0))
        last = float(t.get("last", 0))
        change_pct = ((last - open_24h) / open_24h * 100) if open_24h else 0
        return {
            "symbol": inst_id,
            "price": last,
            "change_24h": round(change_pct, 4),
            "change_24h_abs": round(last - open_24h, 8),
            "high_24h": float(t.get("high24h", 0)),
            "low_24h": float(t.get("low24h", 0)),
            "vol_24h": float(t.get("vol24h", 0)),
            "vol_24h_ccy": float(t.get("volCcy24h", 0)),
            "open_24h": open_24h,
            "bid": float(t.get("bidPx", 0)),
            "ask": float(t.get("askPx", 0)),
            "ts": t.get("ts"),
        }

    # ── All tickers ──────────────────────────────────────────────────────────
    async def get_all_tickers(self, inst_type: str = "SWAP") -> list:
        data = await self._get("/api/v5/market/tickers", {"instType": inst_type})
        result = []
        for t in data:
            open_24h = float(t.get("open24h", 0))
            last = float(t.get("last", 0))
            change_pct = ((last - open_24h) / open_24h * 100) if open_24h else 0
            result.append({
                "symbol": t.get("instId"),
                "price": last,
                "change_24h": round(change_pct, 4),
                "high_24h": float(t.get("high24h", 0)),
                "low_24h": float(t.get("low24h", 0)),
                "vol_24h": float(t.get("vol24h", 0)),
            })
        # Sort by volume descending
        result.sort(key=lambda x: x["vol_24h"], reverse=True)
        return result

    # ── Candles (OHLCV) ──────────────────────────────────────────────────────
    async def get_candles(self, inst_id: str, bar: str = "15m", limit: int = 200) -> list:
        """
        OKX bar values: 1m 3m 5m 15m 30m 1H 2H 4H 6H 12H 1D 1W 1M
        Returns list of: [ts, open, high, low, close, vol, volCcy, volCcyQuote, confirm]
        Sorted oldest → newest.
        """
        # OKX returns newest first — we request in batches if needed
        data = await self._get(
            "/api/v5/market/candles",
            {"instId": inst_id, "bar": bar, "limit": min(limit, 300)},
        )
        candles = []
        for c in data:
            candles.append({
                "ts": int(c[0]),
                "open": float(c[1]),
                "high": float(c[2]),
                "low": float(c[3]),
                "close": float(c[4]),
                "vol": float(c[5]),
                "vol_ccy": float(c[6]),
            })
        # OKX returns newest first — reverse to oldest first
        candles.reverse()
        return candles

    # ── Order book ───────────────────────────────────────────────────────────
    async def get_orderbook(self, inst_id: str, sz: int = 20) -> dict:
        data = await self._get("/api/v5/market/books", {"instId": inst_id, "sz": sz})
        if not data:
            raise HTTPException(status_code=404, detail="Order book not found")
        ob = data[0]
        return {
            "symbol": inst_id,
            "asks": [[float(p), float(s)] for p, s, *_ in ob.get("asks", [])],
            "bids": [[float(p), float(s)] for p, s, *_ in ob.get("bids", [])],
            "ts": ob.get("ts"),
        }

    # ── Funding rate ─────────────────────────────────────────────────────────
    async def get_funding_rate(self, inst_id: str) -> dict:
        data = await self._get("/api/v5/public/funding-rate", {"instId": inst_id})
        if not data:
            return {"symbol": inst_id, "funding_rate": 0, "next_funding_rate": 0}
        d = data[0]
        return {
            "symbol": inst_id,
            "funding_rate": float(d.get("fundingRate") or 0),
            "next_funding_rate": float(d.get("nextFundingRate") or 0),
            "funding_time": d.get("fundingTime"),
            "next_funding_time": d.get("nextFundingTime"),
        }

    # ── Open interest ────────────────────────────────────────────────────────
    async def get_open_interest(self, inst_id: str) -> dict:
        data = await self._get("/api/v5/public/open-interest", {"instId": inst_id})
        if not data:
            return {"symbol": inst_id, "oi": 0, "oi_ccy": 0}
        d = data[0]
        return {
            "symbol": inst_id,
            "oi": float(d.get("oi", 0)),
            "oi_ccy": float(d.get("oiCcy", 0)),
            "ts": d.get("ts"),
        }

    # ── Long/short ratio ─────────────────────────────────────────────────────
    async def get_long_short_ratio(self, inst_id: str, period: str = "5m") -> dict:
        # Extract base currency (BTC from BTC-USDT-SWAP)
        ccy = inst_id.split("-")[0]
        data = await self._get(
            "/api/v5/rubik/stat/contracts/long-short-account-ratio",
            {"ccy": ccy, "period": period},
        )
        if not data:
            return {"symbol": inst_id, "long_ratio": 0.5, "short_ratio": 0.5}
        d = data[0]
        ratio = float(d.get("longShortRatio", 1.0))
        long_pct = ratio / (1 + ratio) * 100
        return {
            "symbol": inst_id,
            "long_ratio": round(long_pct, 2),
            "short_ratio": round(100 - long_pct, 2),
            "raw_ratio": ratio,
            "ts": d.get("ts"),
        }
